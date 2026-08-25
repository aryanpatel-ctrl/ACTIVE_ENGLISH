import Image from 'next/image';
import { testimonials } from '@/data/testimonials';
import styles from './Testimonials.module.css';

export default function Testimonials() {
  const infiniteReviews = [...testimonials, ...testimonials, ...testimonials];

  return (
    <section id="proof" className={styles.reviewSection}>
      <div className={styles.container}>
        <div className={styles.sectionHeader}>
          <span className={styles.kicker}>PROOF & RESULTS</span>
          <h2 className={styles.sectionTitle}>
            Join institutes upgrading their IELTS practice operations with IELTS OS
          </h2>
        </div>
      </div>

      <div className={styles.marqueeContainer}>
        <div className={styles.fadeOverlayLeft} />
        <div className={styles.fadeOverlayRight} />

        <div className={styles.marqueeTrack}>
          {infiniteReviews.map((item, idx) => (
            <div key={`${item.name}-${idx}`} className={styles.reviewCard}>
              <div className={styles.starsRow}>{'★'.repeat(item.stars)}</div>
              <p className={styles.quoteText}>&ldquo;{item.quote}&rdquo;</p>
              <div className={styles.cardFooter}>
                <div className={styles.authorInfo}>
                  <strong className={styles.authorName}>{item.name}</strong>
                  <span className={styles.authorRole}>{item.role}</span>
                </div>
                <Image
                  src={item.avatar}
                  alt={item.name}
                  width={48}
                  height={48}
                  className={styles.authorAvatar}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
