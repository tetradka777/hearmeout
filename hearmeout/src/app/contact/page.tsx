import Link from 'next/link';
import { activeContactOpen } from '@/lib/betaMembers';
import ContactForm from './ContactForm';
import styles from './contact.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'Contact · HearMeOut',robots:{index:false,follow:false}};
export default async function ContactPage(){
 return <main className={styles.page} lang="en"><nav><Link href="/">hearmeout</Link><Link href="/legal">legal & privacy</Link></nav><header><span className={styles.eyebrow}>your voice matters</span><h1>Contact HearMeOut</h1><p>Send a private request and retrieve a response with your receipt code. You do not need to publish or provide an email.</p></header><ContactForm enabled={await activeContactOpen()}/></main>
}
