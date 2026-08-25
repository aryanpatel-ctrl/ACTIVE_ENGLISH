import Link from 'next/link';
import SiteLogo from '@/components/ui/SiteLogo';
import styles from './LoginForm.module.css';

export default function LoginPreview() {
  return (
    <div className={styles.previewPanel}>
      <div className={styles.brandHeader}>
        <Link href="/">
          <SiteLogo height={38} />
        </Link>
      </div>

      <div>
        <h2 className={styles.heroHeading}>Secure Dashboard Access</h2>
        <p className={styles.heroSubtext}>
          A robust authentication gateway ensuring secure, efficient user access to the Active English IELTS OS
          interface.
        </p>
      </div>

      <div className={styles.mockupContainer}>
        <div className={styles.themeCard}>
          <div className={styles.cardTitle}>Theme</div>
          <div className={styles.themeOptions}>
            <div className={`${styles.themeItem} ${styles.activeTheme}`}>
              <div className={styles.themeDarkSwatch}>
                <div className={styles.themeAccentBar} />
              </div>
              <span className={styles.checkBadge}>✓</span>
            </div>
            <div className={styles.themeItem}>
              <div className={styles.themeLightSwatch}>
                <div className={styles.themeMutedBar} />
              </div>
            </div>
          </div>
          <div className={styles.toggleRow}>
            <span>Transparent sidebar</span>
            <div className={styles.toggleSwitch} />
          </div>
        </div>

        <div className={styles.integrationsCard}>
          <div className={styles.cardTitle}>Integrations</div>
          <div className={styles.integrationsList}>
            <div className={styles.integrationItem}>
              <div className={styles.itemLeft}>
                <div className={`${styles.appIcon} ${styles.appIconBrand}`}>AE</div>
                <div>
                  <div className={styles.appName}>Active English Portal</div>
                  <div className={styles.appDesc}>Student & Teacher OS</div>
                </div>
              </div>
              <span className={styles.statusConnected}>Connected</span>
            </div>

            <div className={styles.integrationItem}>
              <div className={styles.itemLeft}>
                <div className={`${styles.appIcon} ${styles.appIconGoogle}`}>G</div>
                <div>
                  <div className={styles.appName}>Google web.dev</div>
                  <div className={styles.appDesc}>Integrate for web dev</div>
                </div>
              </div>
              <span className={styles.statusMuted}>Active</span>
            </div>

            <div className={styles.integrationItem}>
              <div className={styles.itemLeft}>
                <div className={`${styles.appIcon} ${styles.appIconJira}`}>J</div>
                <div>
                  <div className={styles.appName}>Jira Software</div>
                  <div className={styles.appDesc}>Project management</div>
                </div>
              </div>
              <span className={styles.statusMuted}>Active</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
