export const siteConfig = {
  name: 'Active English',
  productName: 'IELTS CBT OS',
  tagline: 'Computer-Delivered IELTS Practice Platform',
  description:
    'Professional landing page for an online IELTS CBT practice platform with realistic exam modules, institute workflows and strict marking.',
  url: 'https://activeenglish.in',
  email: 'info@activeenglish.in',
  phone: '+91 97257 52663',
  logo: '/logo-black.png',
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
