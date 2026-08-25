import { cn } from '@/lib/cn';
import styles from './ProductPreview.module.css';

const paperItems = [
  'Reading passage set',
  'Listening audio pack',
  'Writing Task 1 + Task 2',
  'Strict answer key',
];

export default function MockBuilderView() {
  return (
    <div className={cn(styles.adminWorkspace, styles.single)}>
      <section className={styles.mockBuilder}>
        <div className={styles.builderColumn}>
          <span className={styles.miniLabel}>Paper builder</span>
          <h3>IELTS Full Mock · Version 04</h3>
          {paperItems.map((item) => (
            <div className={styles.builderRow} key={item}>
              <span>✓</span>
              {item}
            </div>
          ))}
        </div>
        <div className={cn(styles.builderColumn, styles.launch)}>
          <span className={styles.miniLabel}>Launch settings</span>
          <div className={styles.launchRow}>
            <span>Audience</span>
            <strong>All students in scope</strong>
          </div>
          <div className={styles.launchRow}>
            <span>Window</span>
            <strong>Sat 9:00 AM – 12:00 PM</strong>
          </div>
          <div className={styles.launchRow}>
            <span>Timer</span>
            <strong>Official module timing</strong>
          </div>
          <button type="button">Schedule mock test</button>
        </div>
      </section>
    </div>
  );
}
