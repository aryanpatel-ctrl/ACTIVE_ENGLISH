import Link from 'next/link';
import styles from '@/components/system/SystemPage.module.css';

export default function NotFoundPage() {
  return (
    <div className={styles.wrap}>
      <p className={styles.kicker}>404</p>
      <h1 className={styles.title}>Page not found</h1>
      <p className={styles.copy}>The page you are looking for does not exist or has been moved.</p>
      <div className={styles.actions}>
        <Link className={styles.solid} href="/">
          Back to home
        </Link>
        <Link className={styles.ghost} href="/login">
          Sign in
        </Link>
      </div>
    </div>
  );
}
