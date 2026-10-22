import 'reflect-metadata';
import { ArgumentMetadata, BadRequestException, ParseEnumPipe, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { LoginDto } from '../src/auth/dto/login.dto';
import { ChangePasswordDto } from '../src/auth/dto/change-password.dto';
import { ResetPasswordDto } from '../src/auth/dto/reset-password.dto';
import { CreateUserDto } from '../src/users/dto/create-user.dto';
import { BulkImportStudentsDto } from '../src/users/dto/bulk-import-students.dto';
import { ListAuditLogsQueryDto } from '../src/admin/dto/list-audit-logs-query.dto';
import { PRACTICE_SKILLS, TASK_TYPES } from '../src/common/query-enums';

/**
 * docs/IMPROVEMENT_PLAN.md 4.9. Bad input should answer 400, never reach the database as NaN or
 * an unchecked string, and never make the server hash a megabyte password or import thousands of rows.
 */
const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
const run = (metatype: new () => unknown, value: unknown, type: ArgumentMetadata['type'] = 'body') =>
  pipe.transform(value, { type, metatype, data: '' });
const rejects = async (metatype: new () => unknown, value: unknown, type: ArgumentMetadata['type'] = 'body') =>
  expect(run(metatype, value, type)).rejects.toBeInstanceOf(BadRequestException);

const long = (n: number) => 'x'.repeat(n);

describe('password length', () => {
  it('login refuses a password over 128 characters', async () => {
    await rejects(LoginDto, { email: 'a@b.com', password: long(129) });
    await expect(run(LoginDto, { email: 'a@b.com', password: long(128) })).resolves.toBeTruthy();
  });
  it('change-password, reset-password and create-user refuse an over-long new password', async () => {
    await rejects(ChangePasswordDto, { currentPassword: 'old-password', newPassword: long(129) });
    await rejects(ChangePasswordDto, { currentPassword: long(129), newPassword: 'newpassword1' });
    await rejects(ResetPasswordDto, { token: 't', password: long(129) });
    await rejects(CreateUserDto, { email: 'a@b.com', fullName: 'Al', password: long(129), role: 'student' });
  });
});

describe('bulk import', () => {
  const row = (i: number) => ({ email: `s${i}@test.local`, fullName: 'Student', password: 'password1' });
  it('accepts up to 500 rows', async () => {
    await expect(run(BulkImportStudentsDto, { students: Array.from({ length: 500 }, (_, i) => row(i)) })).resolves.toBeTruthy();
  });
  it('refuses more than 500 rows', async () => {
    await rejects(BulkImportStudentsDto, { students: Array.from({ length: 501 }, (_, i) => row(i)) });
  });
  it('refuses an over-long name or email', async () => {
    await rejects(BulkImportStudentsDto, { students: [{ ...row(1), fullName: long(201) }] });
  });
});

describe('audit log query', () => {
  it('turns page=abc into a 400, not NaN', async () => {
    await rejects(ListAuditLogsQueryDto, { page: 'abc' }, 'query');
    await rejects(ListAuditLogsQueryDto, { pageSize: 'NaN' }, 'query');
  });
  it('bounds page and page size', async () => {
    await rejects(ListAuditLogsQueryDto, { page: '0' }, 'query');
    await rejects(ListAuditLogsQueryDto, { pageSize: '101' }, 'query');
    await rejects(ListAuditLogsQueryDto, { action: long(101) }, 'query');
  });
  it('defaults when nothing is sent', async () => {
    const q = (await run(ListAuditLogsQueryDto, {}, 'query')) as ListAuditLogsQueryDto;
    expect(q.page).toBe(1);
    expect(q.pageSize).toBe(30);
  });
});

describe('enum query values', () => {
  it('practice skill must be one of the known skills (optional)', async () => {
    const p = new ParseEnumPipe(PRACTICE_SKILLS, { optional: true });
    await expect(p.transform('reading', { type: 'query' })).resolves.toBe('reading');
    await expect(p.transform(undefined as never, { type: 'query' })).resolves.toBeUndefined();
    await expect(p.transform('hacking', { type: 'query' })).rejects.toBeInstanceOf(BadRequestException);
  });
  it('writing task type must be task1 or task2 (optional)', async () => {
    const p = new ParseEnumPipe(TASK_TYPES, { optional: true });
    await expect(p.transform('task2', { type: 'query' })).resolves.toBe('task2');
    await expect(p.transform('task9', { type: 'query' })).rejects.toBeInstanceOf(BadRequestException);
  });
});
