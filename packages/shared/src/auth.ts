import type { UserRole } from './roles';

export type AuthUser = {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: 'active' | 'inactive';
};

export type LoginRequest = {
  email: string;
  password: string;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
};

export type LoginResponse = {
  user: AuthUser;
  csrfToken: string;
  tokens?: AuthTokens;
};

export type ApiErrorBody = {
  statusCode: number;
  message: string | string[];
  error?: string;
};
