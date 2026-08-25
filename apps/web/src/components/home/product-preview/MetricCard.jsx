import styles from './ProductPreview.module.css';

export default function MetricCard({ label, value, delta }) {
  return (
    <article className={styles.adminMetric}>
      <span>{label}</span>
      <strong>{value}</strong>
      <em>{delta}</em>
    </article>
  );
}
