import { cn } from '@/lib/cn';
import styles from './ProductPreview.module.css';

const chartHeights = [38, 45, 42, 55, 58, 67, 72];
const skillMeters = [
  ['Reading', '82%'],
  ['Listening', '78%'],
  ['Writing', '69%'],
];

export default function AnalyticsView() {
  return (
    <div className={cn(styles.adminWorkspace, styles.single)}>
      <section className={styles.analyticsGrid}>
        <article className={cn(styles.analyticsCard, styles.wide)}>
          <span className={styles.miniLabel}>Band trend</span>
          <h3>Average band improved from 6.6 to 7.1</h3>
          <div className={styles.lineChart} aria-hidden="true">
            {chartHeights.map((height, index) => (
              <b key={index} style={{ height: `${height}%` }} />
            ))}
          </div>
        </article>
        <article className={styles.analyticsCard}>
          <span className={styles.miniLabel}>Skill accuracy</span>
          {skillMeters.map(([label, value]) => (
            <div className={styles.analyticsMeter} key={label}>
              <span>{label}</span>
              <div>
                <b style={{ width: value }} />
              </div>
              <em>{value}</em>
            </div>
          ))}
        </article>
        <article className={styles.analyticsCard}>
          <span className={styles.miniLabel}>Operational load</span>
          <strong className={styles.analyticsBig}>18</strong>
          <p>Writing submissions due before tomorrow’s review window.</p>
        </article>
      </section>
    </div>
  );
}
