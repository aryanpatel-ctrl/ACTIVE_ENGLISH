import styles from './About.module.css';

export default function About() {
  return (
    <section className={styles.about}>
      <div className={styles.container}>
        <div className={styles.content}>
          <h3 className={styles.subtitle}>ABOUT US</h3>
          <h2 className={styles.title}>Best English Language Test Preparation Since 2013</h2>
          <p className={styles.desc}>
            Welcome to Active English, an institute established with a vision to provide quality education and training
            for English language proficiency tests. Since 2013, Taral Sir&apos;s IELTS has guided thousands of students
            to achieve their dreams of studying or settling abroad.
          </p>
          <p className={styles.desc}>
            Our personalized approach, state-of-the-art facilities, and comprehensive curriculum ensure that every
            student receives the attention and resources they need to excel.
          </p>
          <ul className={styles.list}>
            <li>
              <span>✓</span> Expert Faculty with Years of Experience
            </li>
            <li>
              <span>✓</span> Proven Track Record of Success
            </li>
            <li>
              <span>✓</span> Comprehensive Study Material
            </li>
            <li>
              <span>✓</span> Flexible Batch Timings
            </li>
          </ul>
          <button className={styles.btn} type="button">
            Read More <span>&rarr;</span>
          </button>
        </div>
        <div className={styles.imageWrapper}>
          <div className={styles.decorativeImage} />
        </div>
      </div>
    </section>
  );
}
