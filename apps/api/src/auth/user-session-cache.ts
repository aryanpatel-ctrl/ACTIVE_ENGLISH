import { Injectable } from '@nestjs/common';
import { TtlCache } from '../common/ttl-cache';
import { PrismaService } from '../prisma/prisma.service';

export type SessionUser = { id: string; email: string; role: string; status: string } | null;

/**
 * The user row behind a signed access token, kept for a few seconds so an authenticated request does
 * not cost a database read. Deactivating a user still takes effect at once: the force-logout path
 * (also across API instances, through Redis) calls `forget`. If that channel is down the entry still
 * expires after AUTH_USER_CACHE_SECONDS (default 15, at most 30 recommended; 0 turns the cache off).
 */
@Injectable()
export class UserSessionCache {
  private readonly cache = new TtlCache<SessionUser>(
    (() => {
      const raw = process.env.AUTH_USER_CACHE_SECONDS;
      const seconds = raw === undefined || raw === '' ? 15 : Number(raw);
      return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 15_000;
    })(),
    5_000,
  );

  constructor(private readonly prisma: PrismaService) {}

  get(userId: string): Promise<SessionUser> {
    return this.cache.get(userId, async () => {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, role: true, status: true },
      });
      return user ? { id: user.id, email: user.email, role: user.role, status: user.status } : null;
    });
  }

  forget(userId: string) {
    this.cache.delete(userId);
  }
}
