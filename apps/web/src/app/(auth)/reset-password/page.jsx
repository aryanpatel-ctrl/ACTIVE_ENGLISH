import { Suspense } from 'react';
import ResetPasswordForm from '@/components/auth/ResetPasswordForm';
import styles from '@/components/auth/LoginForm.module.css';

export const metadata = {
  title: 'Reset password',
};

export default function ResetPasswordPage() {
  return (
    <div className={styles.loginPage}>
      <Suspense fallback={<p>Loading…</p>}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
