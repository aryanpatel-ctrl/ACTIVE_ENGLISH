'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { portalPathForRole } from '@ielts/shared';
import { loginRequest, storeAuth } from '@/lib/auth-client';
import styles from './LoginForm.module.css';

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('admin@activeenglish.in');
  const [password, setPassword] = useState('Admin123!');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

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

        <div className={styles.demoAlert}>
          <span className={styles.alertIcon}>ⓘ</span>
          <span>
            Demo: <strong>admin@activeenglish.in</strong> / <strong>Admin123!</strong> · also
            faculty@ / Faculty123! · student@ / Student123!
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
