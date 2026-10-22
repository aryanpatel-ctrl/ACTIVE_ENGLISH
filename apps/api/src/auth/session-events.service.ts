import {
  Injectable,
  Logger,
  MessageEvent,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import { RedisService } from '../redis/redis.service';
import { UserSessionCache } from './user-session-cache';

const CHANNEL = 'auth:force_logout';

@Injectable()
export class SessionEventsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SessionEventsService.name);
  private readonly subjects = new Map<string, Set<Subject<MessageEvent>>>();

  constructor(
    private readonly redis: RedisService,
    private readonly users: UserSessionCache,
  ) {}

  onModuleInit() {
    this.redis.subscribe(CHANNEL, (payload) => {
      const userId = this.parseUserId(payload);
      if (userId) {
        this.users.forget(userId); // this instance's cached copy of the user
        this.emitLocal(userId, 'force_logout');
      }
    });
    this.logger.log(`Subscribed to Redis channel ${CHANNEL}`);
  }

  onModuleDestroy() {
    for (const set of this.subjects.values()) {
      for (const subject of set) subject.complete();
    }
    this.subjects.clear();
  }

  /**
   * Long-lived SSE stream for one authenticated user.
   * Emits `force_logout` when an admin deactivates them (any API instance).
   */
  streamForUser(userId: string): Observable<MessageEvent> {
    const subject = new Subject<MessageEvent>();
    let set = this.subjects.get(userId);
    if (!set) {
      set = new Set();
      this.subjects.set(userId, set);
    }
    set.add(subject);

    return new Observable<MessageEvent>((observer) => {
      const sub = subject.subscribe(observer);
      // Both of these start on subscribe, not at creation: a Subject has no replay, so a hello sent
      // earlier is never seen, and a timer started earlier leaks if nobody subscribes.
      subject.next({ data: { type: 'connected' } } as MessageEvent);
      const heartbeat = setInterval(() => {
        subject.next({ data: { type: 'ping' } } as MessageEvent);
      }, 25_000);
      return () => {
        clearInterval(heartbeat);
        sub.unsubscribe();
        set!.delete(subject);
        if (set!.size === 0) this.subjects.delete(userId);
        subject.complete();
      };
    });
  }

  /** Revoke push: notify this process + all API instances via Redis. */
  async forceLogout(userId: string) {
    this.users.forget(userId);
    this.emitLocal(userId, 'force_logout');
    await this.redis.publish(CHANNEL, JSON.stringify({ userId }));
  }

  private emitLocal(userId: string, type: string) {
    const set = this.subjects.get(userId);
    if (!set?.size) return;
    const event = { data: { type } } as MessageEvent;
    for (const subject of set) {
      subject.next(event);
    }
  }

  private parseUserId(payload: string): string | null {
    try {
      const parsed = JSON.parse(payload) as { userId?: string };
      return parsed.userId || null;
    } catch {
      return payload?.trim() || null;
    }
  }
}
