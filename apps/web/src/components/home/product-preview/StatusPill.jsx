import { cn } from '@/lib/cn';
import styles from './ProductPreview.module.css';

const statusClass = {
  Ready: styles.isReady,
  Review: styles.isReview,
  Active: styles.isActiveStatus,
  Flagged: styles.isFlagged,
};

export default function StatusPill({ status }) {
  return <span className={cn(styles.adminStatus, statusClass[status])}>{status}</span>;
}
