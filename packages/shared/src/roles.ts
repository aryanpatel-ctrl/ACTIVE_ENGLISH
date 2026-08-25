export const UserRole = {
  ADMIN: 'admin',
  FACULTY: 'faculty',
  STUDENT: 'student',
} as const;

export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const USER_ROLES = [
  UserRole.ADMIN,
  UserRole.FACULTY,
  UserRole.STUDENT,
] as const;

export function isUserRole(value: string): value is UserRole {
  return (USER_ROLES as readonly string[]).includes(value);
}

export function portalPathForRole(role: UserRole): string {
  switch (role) {
    case UserRole.ADMIN:
      return '/admin';
    case UserRole.FACULTY:
      return '/faculty';
    case UserRole.STUDENT:
      return '/student';
    default:
      return '/login';
  }
}
