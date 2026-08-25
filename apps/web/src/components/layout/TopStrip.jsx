import styles from './TopStrip.module.css';

export default function TopStrip() {
  return (
    <div className={styles.topStrip}>
      <span>New</span>
      <p>IELTS CBT practice platform for institutes, teachers and students.</p>
      <a href="#contact">Talk to the team →</a>
    </div>
  );
}
