import Link from 'next/link';
import ContactInbox from './ContactInbox';
import styles from '../contact.module.css';
export const metadata={title:'Contact inbox · HearMeOut',robots:{index:false,follow:false}};
export default function Page(){return <main lang="en" className={styles.page}><nav><Link href="/">hearmeout</Link><Link href="/contact">contact</Link></nav><header><span className={styles.eyebrow}>operator only</span><h1>Contact inbox</h1><p>Review and answer private requests. Sign in again if your session is no longer recent.</p></header><ContactInbox/></main>}
