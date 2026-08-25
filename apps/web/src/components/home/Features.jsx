import { featureCards } from '@/data/features';
import styles from './Features.module.css';

function FeatureVisual({ type }) {
  switch (type) {
    case 'cbt':
      return (
        <div className={styles.cbtCard}>
          <div className={styles.cbtHeader}>
            <div className={styles.cbtUser}>
              <span>Liam Johnson</span>
              <span className={styles.mutedText}>in</span>
            </div>
            <div className={styles.cbtVerified}>
              <span>✓</span> Verified Email Found
            </div>
          </div>
          <div className={styles.cbtBody}>
            <div className={styles.cbtLeft}>
              <div className={styles.cbtLine} style={{ width: '90%' }} />
              <div className={styles.cbtLine} style={{ width: '70%' }} />
              <div className={styles.cbtLine} style={{ width: '80%' }} />
            </div>
            <div className={styles.cbtRight}>
              <div className={styles.cbtChoice}>
                <span className={styles.choiceDot} />
                <span>FuseAI</span>
              </div>
              <div className={styles.cbtChoice}>
                <span className={styles.invalidDot} />
                <span className={styles.invalidText}>Invalid Email</span>
              </div>
            </div>
          </div>
        </div>
      );
    case 'autosave':
      return (
        <div className={styles.envelopeCard}>
          <div className={styles.envelopeTop}>✉</div>
          <div className={styles.envelopeContent} />
        </div>
      );
    case 'schedule':
      return (
        <div className={styles.rosterCard}>
          <div className={styles.rosterRow}>
            <span>☐ Name</span>
            <span>🏢 Company</span>
          </div>
          <div className={styles.rosterRow}>
            <span>
              ☐ Lucas Thompson <span className={styles.linkedinMark}>in</span>
            </span>
            <span className={styles.rosterBadge}>🌸 GreenTech Solut</span>
          </div>
          <div className={styles.launchBox}>
            <span className={styles.launchLabel}>Create New Agent</span>
            <div className={styles.launchBarTrack}>
              <div className={styles.launchBarFill} />
            </div>
          </div>
        </div>
      );
    case 'marking':
      return (
        <div className={styles.calendarCard}>
          <div className={styles.calendarGrid}>
            {Array.from({ length: 10 }, (_, index) => (
              <div key={index} className={styles.calCell} />
            ))}
            <div className={`${styles.calCell} ${styles.activeCell}`} />
            <div className={`${styles.calCell} ${styles.activeCell}`} />
          </div>
        </div>
      );
    case 'bank':
      return (
        <div className={styles.isoWrapper}>
          <div className={styles.isoCard} />
          <div className={styles.isoSwitch}>
            <span className={styles.isoDot} />
            <span>Human</span>
            <span className={styles.isoMuted}>Machine</span>
          </div>
        </div>
      );
    case 'review':
      return (
        <div className={styles.creditsCard}>
          <div className={styles.creditsTop}>
            <div className={styles.creditsTitle}>
              <span>🔗</span> Credits
            </div>
            <div className={styles.creditsPill}>Hobby</div>
          </div>
          <div>
            <div className={styles.creditsBarTrack}>
              <div className={styles.creditsBarFill} />
            </div>
            <div className={styles.creditsCount}>1000/1000</div>
          </div>
        </div>
      );
    default:
      return null;
  }
}

export default function Features() {
  return (
    <section id="features" className={styles.featuresSection}>
      <div className={styles.container}>
        <div className={styles.titleHeader}>
          <h2 className={styles.mainTitle}>
            The modern way to run IELTS practice.
            <br />
            Less manual work. More exam confidence.
          </h2>
        </div>

        <div className={styles.featureGrid}>
          {featureCards.map((card) => (
            <article key={card.id} className={styles.featureCard}>
              <div className={styles.visualBox}>
                <FeatureVisual type={card.visual} />
              </div>
              <h3 className={styles.cardTitle}>{card.title}</h3>
              <p className={styles.cardBody}>{card.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
