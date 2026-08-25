import { cn } from '@/lib/cn';
import styles from './ProductPreview.module.css';

export default function AddStudentView() {
  return (
    <div className={cn(styles.adminWorkspace, styles.single)}>
      <section className={styles.studentFormCard}>
        <div>
          <span className={styles.miniLabel}>New student</span>
          <h3>Create a secure student profile</h3>
          <p>Add a learner and instantly prepare CBT access.</p>
        </div>
        <div className={styles.studentFormGrid}>
          <label>
            Full name
            <input value="Meera Joshi" readOnly />
          </label>
          <label>
            Email
            <input value="meera.joshi@student.local" readOnly />
          </label>
          <label>
            Target band
            <select value="7.5" disabled>
              <option>7.5</option>
            </select>
          </label>
        </div>
        <div className={styles.adminImportCard}>
          <span>CSV Import</span>
          <strong>248 students detected</strong>
          <p>Validate duplicates and send credentials in one step.</p>
          <button type="button">Review import</button>
        </div>
      </section>
    </div>
  );
}
