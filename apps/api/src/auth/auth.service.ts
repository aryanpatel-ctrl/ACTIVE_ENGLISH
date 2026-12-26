import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'crypto';
import type { Response, Request } from 'express';
import type { AuthUser, LoginResponse } from '@ielts/shared';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import {
  ACCESS_COOKIE,
  CSRF_COOKIE,
  REFRESH_COOKIE,
  accessCookieOptions,
  clearCookieOptions,
  csrfCookieOptions,
  refreshCookieOptions,
} from './auth-cookies';

// A real argon2 hash of a throwaway value, made once, used to spend the same time as a real check.
let dummyHashPromise: Promise<string> | null = null;
const dummyHash = () => (dummyHashPromise ??= argon2.hash('not-a-real-password'));

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  async login(dto: LoginDto, res: Response): Promise<LoginResponse> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    // Always do one password-hash check, even for an unknown or deactivated account, so the
    // response time does not reveal which accounts exist.
    const active = !!user && user.status === 'active';
    const valid = await argon2.verify(active ? user.passwordHash : await dummyHash(), dto.password);
    if (!user || !active || !valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.issueTokens(user.id, user.email, user.role);
    const csrfToken = this.setAuthCookies(res, tokens);
    return { user: this.toAuthUser(user), csrfToken };
  }

  async refresh(
    refreshToken: string | undefined,
    req: Request,
    res: Response,
  ): Promise<LoginResponse> {
    const raw = refreshToken || req.cookies?.[REFRESH_COOKIE];
    if (!raw) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const tokenHash = this.hashToken(raw);
    const stored = await this.prisma.refreshToken.findFirst({
      where: {
        tokenHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });

    if (!stored || stored.user.status !== 'active') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Rotate atomically: only the request that flips revokedAt from null wins, so two requests
    // carrying the same token cannot both mint a new session.
    const rotated = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (rotated.count !== 1) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const tokens = await this.issueTokens(
      stored.user.id,
      stored.user.email,
      stored.user.role,
    );
    const csrfToken = this.setAuthCookies(res, tokens);
    return { user: this.toAuthUser(stored.user), csrfToken };
  }

  async logout(refreshToken: string | undefined, req: Request, res: Response) {
    const raw = refreshToken || req.cookies?.[REFRESH_COOKIE];
    if (raw) {
      const tokenHash = this.hashToken(raw);
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    this.clearAuthCookies(res);
    return { ok: true };
  }

  async me(userId: string, req: Request, res: Response) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== 'active') {
      throw new ForbiddenException('User not found or inactive');
    }
    const csrfToken = this.ensureCsrfCookie(req, res);
    return { ...this.toAuthUser(user), csrfToken };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<AuthUser> {
    const fullName = dto.fullName?.trim();
    if (!fullName) {
      throw new BadRequestException('fullName is required');
    }
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { fullName },
    });
    return this.toAuthUser(user);
  }

  async changePassword(userId: string, dto: ChangePasswordDto, res: Response) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new ForbiddenException('User not found');
    }
    const valid = await argon2.verify(user.passwordHash, dto.currentPassword);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await argon2.hash(dto.newPassword) },
    });
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueTokens(user.id, user.email, user.role);
    const csrfToken = this.setAuthCookies(res, tokens);
    return { ok: true, csrfToken };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && user.status === 'active') {
      const raw = randomBytes(32).toString('hex');
      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: this.hashToken(raw),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      const appUrl =
        this.config.get<string>('WEB_APP_URL') ?? 'http://localhost:3000';
      const resetUrl = `${appUrl.replace(/\/$/, '')}/reset-password?token=${raw}`;
      await this.mail.send({
        to: user.email,
        subject: 'Reset your IeltsEdge password',
        text: `Reset your password using this link (valid for 1 hour):\n${resetUrl}`,
        html: `<p>Reset your password using this link (valid for 1 hour):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
      });
    }
    return { ok: true };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashToken(dto.token);
    const stored = await this.prisma.passwordResetToken.findFirst({
      where: {
        tokenHash,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!stored) {
      throw new BadRequestException('Reset link is invalid or has expired');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: stored.userId },
        data: { passwordHash: await argon2.hash(dto.password) },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: stored.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { ok: true };
  }

  setAuthCookies(
    res: Response,
    tokens: { accessToken: string; refreshToken: string },
  ) {
    const csrfToken = randomBytes(32).toString('hex');
    res.cookie(ACCESS_COOKIE, tokens.accessToken, accessCookieOptions());
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, refreshCookieOptions());
    res.cookie(CSRF_COOKIE, csrfToken, csrfCookieOptions());
    return csrfToken;
  }

  ensureCsrfCookie(req: Request, res: Response) {
    const existing = req.cookies?.[CSRF_COOKIE];
    if (existing) return existing;
    const csrfToken = randomBytes(32).toString('hex');
    res.cookie(CSRF_COOKIE, csrfToken, csrfCookieOptions());
    return csrfToken;
  }

  clearAuthCookies(res: Response) {
    const base = clearCookieOptions();
    res.cookie(ACCESS_COOKIE, '', { ...base, httpOnly: true });
    res.cookie(REFRESH_COOKIE, '', { ...base, httpOnly: true });
    res.cookie(CSRF_COOKIE, '', { ...base, httpOnly: false });
  }

  private async issueTokens(userId: string, email: string, role: string) {
    const accessToken = await this.jwt.signAsync(
      { sub: userId, email, role },
      {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: 60 * 15,
      },
    );

    const refreshToken = randomBytes(48).toString('hex');
    const refreshDays = this.parseDurationDays(
      this.config.get<string>('JWT_REFRESH_EXPIRES_IN') ?? '7d',
    );

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000),
      },
    });

    return { accessToken, refreshToken };
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private parseDurationDays(value: string) {
    const match = /^(\d+)([dhms])$/.exec(value);
    if (!match) return 7;
    const amount = Number(match[1]);
    const unit = match[2];
    if (unit === 'd') return amount;
    if (unit === 'h') return amount / 24;
    if (unit === 'm') return amount / (24 * 60);
    return amount / (24 * 60 * 60);
  }

  private toAuthUser(user: {
    id: string;
    email: string;
    fullName: string;
    role: string;
    status: string;
  }): AuthUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role as AuthUser['role'],
      status: user.status as AuthUser['status'],
    };
  }
}
