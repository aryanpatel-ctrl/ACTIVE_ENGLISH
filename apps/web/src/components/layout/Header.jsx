import Link from 'next/link';
import { navActions, navLinks } from '@/config/navigation';
import SiteLogo from '@/components/ui/SiteLogo';
import styles from './Header.module.css';

const actionClass = {
  login: styles.login,
  ghost: styles.ghost,
  solid: styles.solid,
};

export default function Header() {
  return (
    <header>
      <nav className={styles.nav} aria-label="Primary navigation">
        <Link className={styles.brand} href="/" aria-label="Active English home">
          <SiteLogo height={36} priority />
        </Link>
        <div className={styles.navLinks}>
          {navLinks.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </div>
        <div className={styles.navActions}>
          {navActions.map((action) => (
            <Link key={action.label} className={actionClass[action.variant]} href={action.href}>
              {action.label}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
