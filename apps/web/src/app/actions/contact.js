'use server';

import { headers } from 'next/headers';

const FAIL = 'We could not send your message. Please try again, or email info@ieltsedge.in.';

// Server-side address of the API: an internal one if the deployment has it, else the public one.
const apiUrl = () => process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function submitContact(prevState, formData) {
  const field = (name) => String(formData.get(name) || '').trim();
  const body = {
    name: field('name'),
    company: field('company'),
    email: field('email'),
    phone: field('phone'),
    inquiryType: field('inquiryType'),
    message: field('message'),
    website: field('website'), // hidden trap field; a person leaves it empty
  };

  if (!body.name || !body.company || !body.email || !body.phone || !body.inquiryType || !body.message) {
    return { ok: false, message: 'Please fill in all required fields.' };
  }

  // The API sees this server, not the visitor: pass the visitor along so it can limit per visitor.
  const forwarded = ((await headers()).get('x-forwarded-for') || '').split(',')[0].trim();

  try {
    const response = await fetch(`${apiUrl()}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(forwarded ? { 'x-forwarded-for': forwarded } : {}) },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) {
      return { ok: true, message: 'Thank you! Your request has been received. Our team will get back to you shortly.' };
    }
    if (response.status === 429) return { ok: false, message: 'Too many messages from your connection. Please try again later.' };
    if (response.status === 400) return { ok: false, message: 'Please check your details and try again.' };
    return { ok: false, message: FAIL };
  } catch {
    return { ok: false, message: FAIL };
  }
}
