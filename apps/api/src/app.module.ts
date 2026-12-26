import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { LoggingInterceptor } from './common/logging.interceptor';
import { RequestIdMiddleware } from './common/request-id.middleware';
import { UserThrottlerGuard } from './common/user-throttler.guard';
import { validateEnv } from './config/env.validation';
import { CsrfGuard } from './auth/guards/csrf.guard';
import { HealthController } from './health.controller';
import { SentryShutdown } from './observability/sentry-shutdown';
import { PapersModule } from './papers/papers.module';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { AdminModule } from './admin/admin.module';
import { MockTestsModule } from './mock-tests/mock-tests.module';
import { StudentModule } from './student/student.module';
import { RedisModule } from './redis/redis.module';
import { AttemptsModule } from './attempts/attempts.module';
import { FacultyModule } from './faculty/faculty.module';
import { CmsModule } from './cms/cms.module';
import { MailModule } from './mail/mail.module';
import { ContactModule } from './contact/contact.module';
import { AiEvalModule } from './ai-eval/ai-eval.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      // Prefer file values over inherited shell Neon URLs during local dev.
      ignoreEnvVars: false,
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60_000,
        limit: 120,
      },
    ]),
    PrismaModule,
    RedisModule,
    MailModule,
    ContactModule,
    AuthModule,
    UsersModule,
    PapersModule,
    AdminModule,
    MockTestsModule,
    StudentModule,
    AttemptsModule,
    FacultyModule,
    CmsModule,
    AiEvalModule,
  ],
  controllers: [HealthController],
  providers: [
    SentryShutdown,
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
    {
      provide: APP_GUARD,
      useClass: UserThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: CsrfGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // path-to-regexp v8 (Express 5) needs a named wildcard; a bare '*' still
    // works but logs a LegacyRouteConverter deprecation on every boot.
    consumer.apply(RequestIdMiddleware).forRoutes('{*path}');
  }
}
