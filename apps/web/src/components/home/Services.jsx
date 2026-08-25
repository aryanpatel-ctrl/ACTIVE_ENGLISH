import styles from './Services.module.css';

const services = [
  {
    icon: '🖥️',
    title: 'Authentic CBT Interface',
    body: 'Reading, Listening and Writing modules use the split-screen patterns students see on exam day.',
  },
  {
    icon: '💾',
    title: 'Live Autosave',
    body: 'Every answer saves to the server as students work, so progress is never left only in the browser.',
  },
  {
    icon: '📅',
    title: 'Scheduled Mock Launches',
    body: 'Schedule mock tests with clear windows, notifications and student status tracking.',
  },
  {
    icon: '🎯',
    title: 'Strict Answer Marking',
    body: 'Reading and Listening are scored with exact accepted-answer rules, not fuzzy guessing.',
  },
  {
    icon: '📚',
    title: 'Reusable Question Bank',
    body: 'Build passages, audio assets, question groups and paper versions without duplicating content.',
  },
  {
    icon: '✍️',
    title: 'Teacher Review Workflow',
    body: 'Writing submissions move into a clean review queue with criteria, feedback and band history.',
  },
];

export default function Services() {
  return (
    <section id="services" className={styles.servicesSection}>
      <div className={styles.container}>
        <div className={styles.sectionHeader}>
          <span className={styles.kicker}>PLATFORM FEATURES</span>
          <h2 className={styles.sectionTitle}>
            The modern way to run IELTS practice.
            <br />
            <span>Less manual work. More exam confidence.</span>
          </h2>
        </div>

        <div className={styles.servicesGrid}>
          {services.map((feature) => (
            <article key={feature.title} className={styles.serviceCard}>
              <div className={styles.iconWrap}>{feature.icon}</div>
              <h3 className={styles.cardTitle}>{feature.title}</h3>
              <p className={styles.cardBody}>{feature.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
