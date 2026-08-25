import { students } from '@/data/admin-preview';
import { cn } from '@/lib/cn';
import { getInitials } from '@/lib/initials';
import MetricCard from './MetricCard';
import StatusPill from './StatusPill';
import styles from './ProductPreview.module.css';

export default function StudentsView({ selected, onSelect }) {
  return (
    <>
      <div className={styles.adminPanelMain}>
        <div className={styles.adminTools}>
          <div className={styles.adminSegment}>
            <button type="button" className={styles.isActive}>
              Students
            </button>
          </div>
          <label className={styles.adminSearch}>
            <span aria-hidden="true">⌕</span>
            <input value="Search students or skill" readOnly aria-label="Search students" />
          </label>
          <button type="button" className={styles.adminSmallBtn}>
            Export
          </button>
          <button type="button" className={styles.adminDarkBtn}>
            Add Student
          </button>
        </div>

        <div className={styles.adminMetricsGrid}>
          <MetricCard label="Active students" value="1,284" delta="+86 this month" />
          <MetricCard label="Average band" value="7.1" delta="+0.4 over 30 days" />
          <MetricCard label="Mocks launched" value="42" delta="12 scheduled" />
          <MetricCard label="Writing reviews" value="76" delta="18 due today" />
        </div>

        <div className={styles.studentTable} role="table" aria-label="Student performance table">
          <div className={cn(styles.studentRow, styles.studentHead)} role="row">
            <span>Student</span>
            <span>Latest test</span>
            <span>Band</span>
            <span>Reading</span>
            <span>Listening</span>
            <span>Writing</span>
            <span>Status</span>
          </div>
          {students.map((student) => (
            <button
              type="button"
              className={cn(styles.studentRow, selected.name === student.name && styles.isSelected)}
              key={student.email}
              onClick={() => onSelect(student)}
              role="row"
            >
              <span className={styles.studentName}>
                <b>{student.name}</b>
                <small>{student.email}</small>
              </span>
              <span>{student.test}</span>
              <span>
                <strong>{student.band}</strong>
              </span>
              <span>{student.reading}/40</span>
              <span>{student.listening}/40</span>
              <span>{student.writing}</span>
              <span>
                <StatusPill status={student.status} />
              </span>
            </button>
          ))}
        </div>
      </div>

      <aside className={styles.studentDetailCard} aria-label={`${selected.name} detailed progress`}>
        <div className={styles.studentAvatar}>{getInitials(selected.name)}</div>
        <h3>{selected.name}</h3>
        <p>Attendance {selected.attendance}</p>
        <div className={styles.studentBand}>
          <span>Predicted band</span>
          <strong>{selected.band}</strong>
        </div>
        <div className={styles.bandBars}>
          {[
            ['Reading', selected.reading, '38'],
            ['Listening', selected.listening, '35'],
            ['Writing', selected.writing === 'Pending' ? 27 : Number(selected.writing) * 5, '32'],
          ].map(([label, score, target]) => (
            <div className={styles.bandBar} key={label}>
              <span>{label}</span>
              <div>
                <b style={{ width: `${Math.min(Number(score) * 2.2, 92)}%` }} />
              </div>
              <em>{target}</em>
            </div>
          ))}
        </div>
        <div className={styles.teacherNote}>
          <span>Teacher note</span>
          <p>{selected.note}</p>
        </div>
      </aside>
    </>
  );
}
