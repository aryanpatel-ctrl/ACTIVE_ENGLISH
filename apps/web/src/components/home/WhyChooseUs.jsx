import styles from './WhyChooseUs.module.css';

const reasons = [
  { icon: '🎓', title: 'Expert Faculty', desc: 'Learn from experienced and certified trainers' },
  { icon: '📖', title: 'Comprehensive Material', desc: 'Access to latest study materials and practice tests' },
  { icon: '💻', title: 'Smart Classrooms', desc: 'State-of-the-art infrastructure for effective learning' },
  { icon: '🕐', title: 'Flexible Timings', desc: 'Morning, evening, and weekend batches available' },
  { icon: '📊', title: 'Regular Mock Tests', desc: 'Weekly practice tests with detailed performance analysis' },
  { icon: '🏆', title: 'Proven Results', desc: 'Thousands of students achieving their target scores' },
];

export default function WhyChooseUs() {
  return (
    <section className={styles.whyUs}>
      <div className={styles.container}>
        <div className={styles.header}>
          <h3 className={styles.subtitle}>WHY CHOOSE US</h3>
          <h2 className={styles.title}>Why Active English Is Your Best Choice</h2>
        </div>

        <div className={styles.grid}>
          {reasons.map((feature) => (
            <div key={feature.title} className={styles.card}>
              <div className={styles.icon}>{feature.icon}</div>
              <h3 className={styles.cardTitle}>{feature.title}</h3>
              <p className={styles.cardDesc}>{feature.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
