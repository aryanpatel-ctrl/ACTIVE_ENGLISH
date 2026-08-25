import Link from 'next/link';
import { siteConfig } from '@/config/site';
import {
  footerCountries,
  footerExplore,
  footerLocations,
  footerPosts,
  footerSocial,
} from '@/data/footer';
import styles from './Footer.module.css';

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        <div className={styles.grid}>
          <div className={styles.col}>
            <div className={styles.logo}>{siteConfig.name}</div>
            <p className={styles.description}>
              Leading IELTS coaching institute since 2013. Top-notch coaching and remarkable success stories.
            </p>
            <div className={styles.socialIcons}>
              {footerSocial.map((item) => (
                <a
                  key={item.short}
                  href={item.href}
                  className={styles.socialLink}
                  aria-label={item.label}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {item.short}
                </a>
              ))}
            </div>
          </div>

          <div className={styles.col}>
            <h3 className={styles.heading}>Explore</h3>
            <ul className={styles.list}>
              {footerExplore.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className={styles.link}>
                    &gt;&gt; {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.col}>
            <h3 className={styles.heading}>Country We Serve</h3>
            <ul className={styles.list}>
              {footerCountries.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className={styles.link}>
                    &gt;&gt; {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.col}>
            <h3 className={styles.heading}>Locations</h3>
            <ul className={styles.list}>
              {footerLocations.map((item) => (
                <li key={item} className={styles.locationItem}>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.col}>
            <h3 className={styles.heading}>Trending Post</h3>
            <ul className={styles.list}>
              {footerPosts.map((post) => (
                <li key={post.href}>
                  <Link href={post.href} className={styles.postLink}>
                    {post.title}
                    <span className={styles.postDate}>{post.date}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className={styles.bottomBar}>
        <div className={styles.container}>
          <p className={styles.copyright}>
            Copyright &copy; {year} {siteConfig.name}, All rights reserved
          </p>
        </div>
      </div>
    </footer>
  );
}
