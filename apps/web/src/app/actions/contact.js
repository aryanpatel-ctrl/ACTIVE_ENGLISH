'use server';

export async function submitContact(prevState, formData) {
  const name = String(formData.get('name') || '').trim();
  const company = String(formData.get('company') || '').trim();
  const email = String(formData.get('email') || '').trim();
  const phone = String(formData.get('phone') || '').trim();
  const inquiryType = String(formData.get('inquiryType') || '').trim();
  const message = String(formData.get('message') || '').trim();

  if (!name || !company || !email || !phone || !inquiryType || !message) {
    return {
      ok: false,
      message: 'Please fill in all required fields.',
    };
  }

  return {
    ok: true,
    message: 'Thank you! Your request has been submitted successfully. Our team will get back to you shortly.',
  };
}
