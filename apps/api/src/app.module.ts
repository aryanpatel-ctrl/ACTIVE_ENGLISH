import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { CsrfGuard } from './auth/guards/csrf.guard';
import { HealthController } from './health.controller';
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
import { AiEvalModule } from './ai-eval/ai-eval.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      // Prefer file values over inherited shell Neon URLs during local dev.
      ignoreEnvVars: false,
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
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: CsrfGuard,
    },
  ],
})
export class AppModule {}
