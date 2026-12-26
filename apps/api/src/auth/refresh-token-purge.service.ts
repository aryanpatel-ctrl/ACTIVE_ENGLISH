import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { runsBackgroundWork } from '../common/process-role';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 86_400_000;
const REVOKED_KEEP_DAYS = 30;

/**
 * Refresh tokens were never deleted, so the table only grew. Removes tokens that expired, and
 * tokens revoked more than 30 days ago (kept that long so a replayed old token can still be told
 * apart from an unknown one in an investigation). Runs once a day; REFRESH_TOKEN_PURGE=off disables it.
 */
@Injectable()
export class RefreshTokenPurgeService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RefreshTokenPurgeService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap() {
    if (process.env.REFRESH_TOKEN_PURGE === 'off' || !runsBackgroundWork()) return;
    this.timer = setInterval(() => void this.purge().catch(() => undefined), DAY_MS);
    this.timer.unref();
    setTimeout(() => void this.purge().catch(() => undefined), 60_000).unref();
  }

  async purge(): Promise<number> {
    const now = Date.now();
    const { count } = await this.prisma.refreshToken.deleteMany({
      where: {
        OR: [
          { expiresAt: { lt: new Date(now) } },
          { revokedAt: { lt: new Date(now - REVOKED_KEEP_DAYS * DAY_MS) } },
        ],
      },
    });
    if (count > 0) this.logger.log(`Purged ${count} old refresh token(s).`);
    return count;
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
