import styles from './Hero.module.css';

export default function Hero() {
  return (
    <section id="top" className={`${styles.hero} container`}>
      <div className={styles.backed}>
        <span>Built for</span>
        <span className={styles.backedMark} aria-hidden="true">
          ◆
        </span>
        <span>computer-delivered IELTS</span>
      </div>
      <h1 className={styles.heroTitle}>
        <span className={styles.heroLine}>IELTS CBT for</span>
        <span className={styles.heroLine}>modern institutes</span>
      </h1>
      <p className={styles.heroCopy}>
        The first practice platform where institutes run realistic computer-delivered mock tests
        with live server-timed attempts, strict marking and teacher review workflows.
      </p>
      <div className={styles.heroActions}>
        <a className={`${styles.button} ${styles.light}`} href="#product">
          Deploy practice tests <span aria-hidden="true">↗</span>
        </a>
        <a className={`${styles.button} ${styles.dark}`} href="#contact">
          Request Demo
        </a>
      </div>
    </section>
  );
}
