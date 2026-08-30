import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';
import styles from '@/components/auth/LoginForm.module.css';

export const metadata = {
  title: 'Forgot password',
};

export default function ForgotPasswordPage() {
  return (
    <div className={styles.loginPage}>
      <ForgotPasswordForm />
    </div>
  );
}
