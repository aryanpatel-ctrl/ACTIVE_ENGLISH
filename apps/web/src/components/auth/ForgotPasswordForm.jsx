'use client';

import { useState } from 'react';
import Link from 'next/link';
import { forgotPasswordRequest } from '@/lib/auth-client';
import { toast } from 'sonner';
import styles from './LoginForm.module.css';

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setPending(true);
    try {
      await forgotPasswordRequest(email);
      setSent(true);
      toast.success('If that account exists, a reset link is on its way.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send reset email');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className={styles.formWrapper}>
      <div className={styles.card}>
        <div className={styles.header}>
          <h1 className={styles.title}>Reset password</h1>
          <p className={styles.subtitle}>
            Enter your institute email. We will send a reset link if the account exists.
          </p>
        </div>
        {sent ? (
          <p className={styles.subtitle}>Check your inbox, then return to sign in.</p>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.inputGroup}>
              <label className={styles.label} htmlFor="email">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={styles.input}
                required
                autoComplete="email"
              />
            </div>
            <button type="submit" className={styles.submitBtn} disabled={pending}>
              {pending ? 'Sending…' : 'Send reset link'}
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
