'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { portalPathForRole } from '@ielts/shared';
import { loginRequest, storeAuth } from '@/lib/auth-client';
import styles from './LoginForm.module.css';

const DEMO_ACCOUNTS = [
  {
    id: 'student',
    label: 'Student',
    email: 'student@activeenglish.in',
    password: 'Student123!',
  },
  {
    id: 'admin',
    label: 'Admin',
    email: 'admin@activeenglish.in',
    password: 'Admin123!',
  },
  {
    id: 'faculty',
    label: 'Faculty',
    email: 'faculty@activeenglish.in',
    password: 'Faculty123!',
  },
];

export default function LoginForm() {
  const router = useRouter();
  const [demoRole, setDemoRole] = useState('student');
  const [email, setEmail] = useState(DEMO_ACCOUNTS[0].email);
  const [password, setPassword] = useState(DEMO_ACCOUNTS[0].password);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const selectDemoRole = (account) => {
    setDemoRole(account.id);
    setEmail(account.email);
    setPassword(account.password);
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setPending(true);
    setError('');

    try {
      const result = await loginRequest(email, password);
      storeAuth(result);
      if (!rememberMe) {
        // still store for this session; full cookie/session hardening comes later
      }
      router.replace(portalPathForRole(result.user.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className={styles.formWrapper}>
      <div className={styles.card}>
        <div className={styles.header}>
          <h1 className={styles.title}>Sign In</h1>
          <p className={styles.subtitle}>Welcome back! Log in with your credentials.</p>
        </div>

        <div className={styles.rolePicker} role="group" aria-label="Demo role">
          {DEMO_ACCOUNTS.map((account) => {
            const selected = demoRole === account.id;
            return (
              <button
                key={account.id}
                type="button"
                className={`${styles.roleOption} ${selected ? styles.roleOptionActive : ''}`}
                onClick={() => selectDemoRole(account)}
                aria-pressed={selected}
              >
                <span className={styles.roleCheck} aria-hidden="true">
                  {selected ? '✓' : ''}
                </span>
                <span className={styles.roleLabel}>{account.label}</span>
              </button>
            );
          })}
        </div>

        <div className={styles.demoAlert}>
          <span className={styles.alertIcon}>ⓘ</span>
          <span>
            Temporary demo picker fills credentials for the selected role. Current:{' '}
            <strong>{email}</strong> / <strong>{password}</strong>
          </span>
        </div>

        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.inputGroup}>
            <label className={styles.label} htmlFor="email">
              Email
            </label>
            <div className={styles.inputContainer}>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={styles.input}
                placeholder="name@example.com"
                required
                autoComplete="email"
              />
            </div>
          </div>

          <div className={styles.inputGroup}>
            <label className={styles.label} htmlFor="password">
              Password
            </label>
            <div className={styles.inputContainer}>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={styles.input}
                placeholder="••••••••"
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                className={styles.eyeBtn}
                onClick={() => setShowPassword((current) => !current)}
                aria-label="Toggle password visibility"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <div className={styles.optionsRow}>
            <label className={styles.rememberLabel}>
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(event) => setRememberMe(event.target.checked)}
                className={styles.checkbox}
              />
              <span>Remember me</span>
            </label>
          </div>

          {error ? (
            <p role="alert" style={{ margin: 0, color: '#b91c1c', fontSize: 13, fontWeight: 600 }}>
              {error}
            </p>
          ) : null}

          <button type="submit" className={styles.submitBtn} disabled={pending}>
            {pending ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div className={styles.signupPrompt}>
          Back to{' '}
          <Link href="/" className={styles.signupLink}>
            home
          </Link>
        </div>
      </div>
    </div>
  );
}
