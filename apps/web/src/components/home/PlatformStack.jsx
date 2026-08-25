import { platformColumns } from '@/data/platform';
import styles from './PlatformStack.module.css';

export default function PlatformStack() {
  return (
    <section id="platform" className={styles.platformSection}>
      <div className={styles.container}>
        <div className={styles.sectionHeader}>
          <span className={styles.kicker}>CBT NATIVE PLATFORM</span>
          <h2 className={styles.sectionTitle}>
            Upgrade your legacy IELTS practice stack with one CBT-native platform.
          </h2>
        </div>

        <div className={styles.stackGrid}>
          {platformColumns.map((col) => (
            <div key={col.title} className={styles.stackColumn}>
              <h3 className={styles.colTitle}>{col.title}</h3>
              <div className={styles.rowsList}>
                {col.rows.map((row) => (
                  <div key={row} className={styles.stackRow}>
                    <span className={styles.checkIcon}>✓</span>
                    <span className={styles.rowText}>{row}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className={styles.engineCompareCard}>
          <div className={styles.legacyBox}>
            <span className={styles.boxLabel}>Legacy Stack</span>
            <s className={styles.boxCrossed}>PDFs · spreadsheets · scattered audio</s>
          </div>
          <div className={styles.arrowDivider}>➔</div>
          <div className={styles.newBox}>
            <span className={styles.newBadge}>IELTS OS</span>
            <strong className={styles.newTitle}>Unified CBT Practice Engine</strong>
          </div>
        </div>
      </div>
    </section>
  );
}
