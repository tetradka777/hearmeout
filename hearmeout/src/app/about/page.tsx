import Image from 'next/image';
import Link from 'next/link';
import { approved } from '@/lib/legalPolicy';
import { closedBetaEnabled } from '@/lib/betaPolicy';
import { aboutAccessStatus, aboutFeatures, aboutQuestions } from '@/lib/aboutContent';
import { publicPageMetadata } from '@/lib/siteMeta';
import styles from './about.module.css';

export const metadata = publicPageMetadata(
  'About HearMeOut — music ratings, reviews and discovery',
  'Learn what HearMeOut is: a music journal for album ratings, reviews, listening memories and sharing music taste with friends.',
  '/about',
);

export default function AboutPage() {
  const availability = closedBetaEnabled?'Closed beta: existing accounts only. New registration and new Spotify connections are paused.':aboutAccessStatus(approved(), process.env.HMO_PROVIDER_CLEARANCE === 'approved');
  return (
    <main className={styles.page} id="about" lang="en">
      <header className={styles.header}>
        <Link prefetch={false} className={styles.brand} href="/" aria-label="HearMeOut home">
          <Image src="/hmo-loop.png" alt="" width={38} height={38} unoptimized priority />
          <span>hearmeout</span>
        </Link>
        <Link prefetch={false} className={styles.topLink} href="/legal">legal information</Link>
      </header>
      <section className={styles.hero} aria-labelledby="about-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>your music journal</p>
          <h1 id="about-title">Keep a record of what you <span>hear.</span></h1>
          <p className={styles.lead}>Rate albums, write reviews, rediscover listening memories and see where your music taste meets your friends’.</p>
          <Link prefetch={false} className={styles.primary} href="/">open hearmeout <span aria-hidden="true">→</span></Link>
          <p className={styles.availability}>{availability}{closedBetaEnabled&&<> <Link href="/legal/beta">Read beta notice.</Link></>}</p>
        </div>
        <div className={styles.heroArt} aria-hidden="true">
          <div className={styles.artGrooves} />
          <div className={styles.artCore}>
            <Image src="/hmo-loop.png" alt="" width={192} height={192} unoptimized />
          </div>
          <span className={styles.artNote}>listen. remember. share.</span>
        </div>
      </section>
      <section className={styles.features} aria-labelledby="features-title">
        <h2 id="features-title">Music, with a little more meaning.</h2>
        <div className={styles.featureGrid}>
          {aboutFeatures.map((feature, index) => (
            <article key={feature.title} className={styles.feature}>
              <span className={styles.number} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              <h3>{feature.title}</h3>
              <p>{feature.body}</p>
            </article>
          ))}
        </div>
      </section>
      <section className={styles.faq} aria-labelledby="questions-title">
        <h2 id="questions-title">Good to know.</h2>
        <div className={styles.questions}>
          {aboutQuestions.map(item => (
            <details className={styles.question} key={item.question}>
              <summary>{item.question}<span className={styles.chevron} aria-hidden="true" /></summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </section>
      <footer className={styles.footer}>
        <Link prefetch={false} className={styles.primary} href="/">open hearmeout <span aria-hidden="true">→</span></Link>
        <nav aria-label="site information">
          <Link prefetch={false} href="/legal">legal information</Link>
          <Link prefetch={false} href="/privacy">privacy</Link>
          <Link prefetch={false} href="/contact">contact</Link>
        </nav>
      </footer>
    </main>
  );
}
