'use client';

import { useEffect, useState } from 'react';
import styles from './Stats.module.css';

const statsData = [
  { value: 10, label: 'Years of Excellence', suffix: '+' },
  { value: 15000, label: 'Students Trained', suffix: '+' },
  { value: 6, label: 'Branches', suffix: '+' },
  { value: 98, label: 'Success Rate', suffix: '%' },
];

export default function Stats() {
  const [counts, setCounts] = useState([0, 0, 0, 0]);

  useEffect(() => {
    const duration = 2000;
    const steps = 50;
    const interval = duration / steps;

    const timers = statsData.map((stat, index) => {
      let currentStep = 0;
      return setInterval(() => {
        if (currentStep < steps) {
          setCounts((prev) => {
            const next = [...prev];
            next[index] = Math.round((stat.value / steps) * (currentStep + 1));
            return next;
          });
          currentStep += 1;
        } else {
          clearInterval(timers[index]);
        }
      }, interval);
    });

    return () => timers.forEach((timer) => clearInterval(timer));
  }, []);

  return (
    <section className={styles.stats}>
      <div className={styles.container}>
        {statsData.map((stat, index) => (
          <div key={stat.label} className={styles.statItem}>
            <div className={styles.value}>
              {counts[index]}
              <span className={styles.suffix}>{stat.suffix}</span>
            </div>
            <div className={styles.label}>{stat.label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
