import { offices } from '@/data/contact';
import { footerSocial } from '@/data/footer';
import ContactForm from './ContactForm';
import styles from './Contact.module.css';

export default function Contact() {
  return (
    <section id="contact" className={styles.contactSection}>
      <div className={styles.container}>
        <div className={styles.topHeader}>
          <div className={styles.subtitleRow}>
            <span className={styles.dash}>—</span>
            <span className={styles.subtitle}>CONTACT</span>
          </div>
          <h2 className={styles.mainTitle}>Let&apos;s get in touch.</h2>
          <p className={styles.description}>
            Reach out to our team to discuss student enrollment, coaching classes, or institute partnership options.
          </p>
        </div>

        <div className={styles.contactCard}>
          <div className={styles.leftColumn}>
            <h3 className={styles.columnHeading}>Direct Contacts</h3>
            <p className={styles.columnSubtext}>
              Select the nearest office to get in touch directly, or fill out the form.
            </p>

            {offices.map((office, index) => (
              <div key={office.name}>
                {index > 0 ? <div className={styles.divider} /> : null}
                <div className={styles.officeBlock}>
                  <div className={styles.officeHeader}>
                    <span className={styles.squareBullet}>■</span>
                    <strong>{office.name}</strong>
                  </div>
                  <div className={styles.officeDetails}>
                    <p>📍 {office.address}</p>
                    <p>✉️ {office.email}</p>
                    <p>📞 {office.phone}</p>
                  </div>
                </div>
              </div>
            ))}

            <div className={styles.divider} />

            <div className={styles.socialRow}>
              <span>SOCIAL</span>
              <div className={styles.socialIcons}>
                {footerSocial.map((item) => (
                  <a key={item.short} href={item.href} target="_blank" rel="noopener noreferrer">
                    {item.short}
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className={styles.rightColumn}>
            <ContactForm />
          </div>
        </div>
      </div>
    </section>
  );
}
