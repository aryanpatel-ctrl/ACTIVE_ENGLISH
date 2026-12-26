export const siteConfig = {
  name: 'IeltsEdge',
  productName: 'IeltsEdge',
  tagline: 'AI-Powered IELTS CBT Practice & Mock Tests',
  description:
    'Practice IELTS Reading, Listening and Writing on a realistic computer-delivered exam interface, with instant AI-scored essays, timed mock tests, and band-score tracking.',
  url: 'https://ieltsedge.in',
  email: 'info@ieltsedge.in',
  phone: '+91 97257 52663',
  logo: '/logo-black.webp',
  social: {
    facebook: 'https://facebook.com',
    instagram: 'https://instagram.com',
    linkedin: 'https://linkedin.com',
    youtube: 'https://youtube.com',
  },
};

export const defaultMetadata = {
  title: {
    default: `${siteConfig.productName} — ${siteConfig.tagline}`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  metadataBase: new URL(siteConfig.url),
  openGraph: {
    title: `${siteConfig.productName} — ${siteConfig.tagline}`,
    description: siteConfig.description,
    url: siteConfig.url,
    siteName: siteConfig.name,
    locale: 'en_IN',
    type: 'website',
  },
};
