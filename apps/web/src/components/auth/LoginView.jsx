import LoginForm from './LoginForm';
import LoginPreview from './LoginPreview';
import styles from './LoginForm.module.css';

export default function LoginView() {
  return (
    <div className={styles.loginPage}>
      <div className={styles.layoutGrid}>
        <LoginForm />
        <LoginPreview />
      </div>
    </div>
  );
}
