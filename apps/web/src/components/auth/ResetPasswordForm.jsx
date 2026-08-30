'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { resetPasswordRequest } from '@/lib/auth-client';
import { toast } from 'sonner';
import styles from './LoginForm.module.css';

export default function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setPending(true);
    try {
      await resetPasswordRequest(token, password);
      toast.success('Password updated. Sign in with your new password.');
      router.replace('/login');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reset password');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className={styles.formWrapper}>
      <div className={styles.card}>
        <div className={styles.header}>
          <h1 className={styles.title}>Choose a new password</h1>
          <p className={styles.subtitle}>Use at least 8 characters.</p>
        </div>
        {!token ? (
          <p className={styles.subtitle}>This reset link is missing a token.</p>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.inputGroup}>
              <label className={styles.label} htmlFor="password">
                New password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={styles.input}
                minLength={8}
                required
                autoComplete="new-password"
              />
            </div>
            <button type="submit" className={styles.submitBtn} disabled={pending}>
              {pending ? 'Saving…' : 'Update password'}
            </button>
          </form>
        )}
        <div className={styles.signupPrompt}>
          <Link href="/login" className={styles.signupLink}>
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
