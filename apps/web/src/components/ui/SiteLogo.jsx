import Image from 'next/image';
import { siteConfig } from '@/config/site';
import styles from './SiteLogo.module.css';

export default function SiteLogo({ height = 36, priority = false }) {
  return (
    <Image
      src={siteConfig.logo}
      alt={`${siteConfig.name} logo`}
      width={215}
      height={70}
      className={styles.logo}
      style={{ height, width: 'auto' }}
      priority={priority}
    />
  );
}
