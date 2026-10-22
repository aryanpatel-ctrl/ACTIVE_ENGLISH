import 'reflect-metadata';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { UserRole } from '@ielts/shared';
import { AdminOverviewController } from '../src/admin/admin-overview.controller';
import { AiEvalController } from '../src/ai-eval/ai-eval.controller';
import { AttemptsController } from '../src/attempts/attempts.controller';
import { AuthController } from '../src/auth/auth.controller';
import { ROLES_KEY } from '../src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../src/auth/guards/roles.guard';
import { CmsController } from '../src/cms/cms.controller';
import { FacultyController } from '../src/faculty/faculty.controller';
import { ContactController } from '../src/contact/contact.controller';
import { HealthController } from '../src/health.controller';
import { MockTestsController } from '../src/mock-tests/mock-tests.controller';
import { PapersController } from '../src/papers/papers.controller';
import { StudentController } from '../src/student/student.controller';
import { UsersController } from '../src/users/users.controller';

/**
 * Static RBAC matrix. It reads the decorator metadata of every controller
 * route (no server, no database) and checks that each route is either
 * deliberately public, deliberately "any signed-in user", or locked to a role
 * behind JwtAuthGuard + RolesGuard.
 *
 * Why static: RolesGuard allows a route with no @Roles at all, so a forgotten
 * decorator fails open (this is exactly how the ai-eval hole slipped through).
 * Adding a controller below is mandatory — the "covers every controller" test
 * compares against the files on disk.
 */

type Route = {
  controller: string;
  handler: string;
  method: string;
  path: string;
  guards: string[];
  roles: string[] | undefined;
};

const CONTROLLERS = [
  AdminOverviewController,
  AiEvalController,
  AttemptsController,
  AuthController,
  CmsController,
  FacultyController,
  HealthController,
  ContactController,
  MockTestsController,
  PapersController,
  StudentController,
  UsersController,
];

function guardName(guard: unknown): string {
  return typeof guard === 'function' ? guard.name : String(guard);
}

function collectRoutes(): Route[] {
  const out: Route[] = [];
  for (const controller of CONTROLLERS) {
    const proto = controller.prototype as Record<string, unknown>;
    const classGuards: unknown[] =
      Reflect.getMetadata('__guards__', controller) ?? [];
    const classRoles = Reflect.getMetadata(ROLES_KEY, controller) as
      | string[]
      | undefined;
    const base = Reflect.getMetadata(PATH_METADATA, controller) ?? '';

    for (const name of Object.getOwnPropertyNames(proto)) {
      if (name === 'constructor') continue;
      const handler = proto[name];
      if (typeof handler !== 'function') continue;
      const method = Reflect.getMetadata(METHOD_METADATA, handler);
      if (method === undefined) continue; // not a route
      const path = Reflect.getMetadata(PATH_METADATA, handler) ?? '';
      const methodGuards: unknown[] =
        Reflect.getMetadata('__guards__', handler) ?? [];
      const methodRoles = Reflect.getMetadata(ROLES_KEY, handler) as
        | string[]
        | undefined;

      out.push({
        controller: controller.name,
        handler: name,
        method: RequestMethod[method],
        path:
          `/${[base, path].filter(Boolean).join('/')}`
            .replace(/\/+/g, '/')
            .replace(/(.)\/$/, '$1'),
        guards: [...classGuards, ...methodGuards].map(guardName),
        roles: methodRoles ?? classRoles,
      });
    }
  }
  return out;
}

const ROUTES = collectRoutes();
const label = (r: Route) => `${r.method} ${r.path} (${r.controller}.${r.handler})`;

/** Routes that are intentionally reachable without a session. */
const PUBLIC = new Set([
  'GET /auth/csrf',
  'POST /auth/login',
  'POST /auth/refresh',
  'POST /auth/logout',
  'POST /auth/forgot-password',
  'POST /auth/reset-password',
  'GET /health',
  'GET /health/live',
  'GET /health/ready',
  'POST /contact',
]);

/** Routes that need a session but are open to every role by design. */
const ANY_SIGNED_IN = new Set([
  'GET /auth/me',
  'PATCH /auth/profile',
  'POST /auth/change-password',
  'GET /auth/session-events',
]);

/**
 * KNOWN GAPS — routes that are signed-in-only but should be role restricted.
 * Empty: any new gap must be fixed, not added here.
 */
const KNOWN_GAPS = new Set<string>();

/** Controllers deliberately open to faculty and admin only. */
const STAFF_ONLY_CONTROLLERS = new Set(['AiEvalController']);

const key = (r: Route) => `${r.method} ${r.path}`;

function controllerFilesOnDisk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return controllerFilesOnDisk(full);
    return name.endsWith('.controller.ts') ? [name] : [];
  });
}

describe('RBAC matrix', () => {
  it('lists every controller file in src/ (add new controllers to CONTROLLERS)', () => {
    const files = controllerFilesOnDisk(join(__dirname, '../src'));
    expect(CONTROLLERS.length).toBe(files.length);
  });

  it('discovers routes for every controller', () => {
    expect(ROUTES.length).toBeGreaterThan(50);
    for (const controller of CONTROLLERS) {
      expect(
        ROUTES.some((r) => r.controller === controller.name),
        `${controller.name} exposes no routes`,
      ).toBe(true);
    }
  });

  it('public routes are exactly the documented allowlist', () => {
    const open = ROUTES.filter((r) => !r.guards.includes(JwtAuthGuard.name));
    const keys = open.map(key).sort();
    expect(keys).toEqual([...PUBLIC].sort());
  });

  it('signed-in-any-role routes are exactly the documented allowlist', () => {
    const anyRole = ROUTES.filter(
      (r) =>
        r.guards.includes(JwtAuthGuard.name) &&
        !r.guards.includes(RolesGuard.name),
    );
    expect(anyRole.map(key).sort()).toEqual([...ANY_SIGNED_IN].sort());
  });

  it('every other route has JwtAuthGuard + RolesGuard + at least one role', () => {
    const gaps = ROUTES.filter((r) => {
      if (PUBLIC.has(key(r)) || ANY_SIGNED_IN.has(key(r))) return false;
      const guarded =
        r.guards.includes(JwtAuthGuard.name) &&
        r.guards.includes(RolesGuard.name);
      return !(guarded && r.roles && r.roles.length > 0);
    });
    // Compare to the known list so both NEW holes and FIXED holes are flagged.
    expect(gaps.map(key).sort()).toEqual([...KNOWN_GAPS].sort());
  });

  it('every route only references known roles', () => {
    const valid = new Set<string>(Object.values(UserRole));
    for (const r of ROUTES) {
      for (const role of r.roles ?? []) {
        expect(valid.has(role), `${label(r)} uses unknown role ${role}`).toBe(true);
      }
    }
  });

  describe('role boundaries', () => {
    const rolesFor = (controller: string) =>
      new Set(
        ROUTES.filter((r) => r.controller === controller).flatMap(
          (r) => r.roles ?? [],
        ),
      );

    it('student exam endpoints are student-only', () => {
      expect([...rolesFor('AttemptsController')]).toEqual([UserRole.STUDENT]);
      expect([...rolesFor('StudentController')]).toEqual([UserRole.STUDENT]);
    });

    it('faculty endpoints are faculty-only', () => {
      expect([...rolesFor('FacultyController')]).toEqual([UserRole.FACULTY]);
    });

    it('content, user, paper, mock and admin endpoints are admin-only', () => {
      for (const c of [
        'CmsController',
        'UsersController',
        'PapersController',
        'MockTestsController',
        'AdminOverviewController',
      ]) {
        expect([...rolesFor(c)], c).toEqual([UserRole.ADMIN]);
      }
    });

    it('routes list one role, except the documented staff-only ones', () => {
      for (const r of ROUTES) {
        if (!r.roles || r.roles.length === 0) continue;
        if (STAFF_ONLY_CONTROLLERS.has(r.controller)) {
          expect([...r.roles].sort(), label(r)).toEqual([UserRole.ADMIN, UserRole.FACULTY].sort());
          continue;
        }
        expect(r.roles.length, `${label(r)} lists several roles`).toBe(1);
      }
    });
  });
});
