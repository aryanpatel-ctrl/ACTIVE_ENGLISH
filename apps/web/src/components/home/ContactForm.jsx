'use client';

import { useActionState, useState } from 'react';
import { submitContact } from '@/app/actions/contact';
import { inquiryTypes } from '@/data/contact';
import styles from './Contact.module.css';

const initialState = {
  ok: false,
  message: '',
};

export default function ContactForm() {
  const [inquiryType, setInquiryType] = useState('Student');
  const [state, formAction, pending] = useActionState(submitContact, initialState);

  if (state?.ok) {
    return <div className={styles.successMessage}>✓ {state.message}</div>;
  }

  return (
    <form action={formAction} className={styles.form}>
      <div className={styles.formGrid}>
        <div className={styles.fieldGroup}>
          <label htmlFor="name">YOUR NAME</label>
          <input id="name" name="name" type="text" placeholder="John Doe" required />
        </div>
        <div className={styles.fieldGroup}>
          <label htmlFor="company">COMPANY / INSTITUTE</label>
          <input id="company" name="company" type="text" placeholder="Acme Corp" required />
        </div>
        <div className={styles.fieldGroup}>
          <label htmlFor="email">EMAIL ADDRESS</label>
          <input id="email" name="email" type="email" placeholder="john@example.com" required />
        </div>
        <div className={styles.fieldGroup}>
          <label htmlFor="phone">PHONE NUMBER</label>
          <input id="phone" name="phone" type="tel" placeholder="+91 98765 43210" required />
        </div>
      </div>

      <div className={styles.inquirySection}>
        <label className={styles.inquiryLabel}>INQUIRY TYPE</label>
        <div className={styles.radioGroup}>
          {inquiryTypes.map((type) => (
            <label
              key={type}
              className={`${styles.radioOption} ${inquiryType === type ? styles.radioSelected : ''}`}
            >
              <input
                type="radio"
                name="inquiryType"
                value={type}
                checked={inquiryType === type}
                onChange={() => setInquiryType(type)}
              />
              <span className={styles.customRadio}>{inquiryType === type ? '✓' : ''}</span>
              <span>{type}</span>
            </label>
          ))}
        </div>
      </div>

      <div className={styles.fieldGroup}>
        <label htmlFor="message">MESSAGE</label>
        <textarea
          id="message"
          name="message"
          rows="4"
          placeholder="Tell us more about your requirements..."
          required
        />
      </div>

      {state?.message && !state.ok ? (
        <p className={styles.errorMessage} role="alert">
          {state.message}
        </p>
      ) : null}

      <div className={styles.formFooter}>
        <button type="submit" className={styles.submitBtn} disabled={pending}>
          {pending ? 'SUBMITTING...' : 'SUBMIT REQUEST'}
        </button>
      </div>
    </form>
  );
}
