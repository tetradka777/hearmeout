import Link from 'next/link';
import { notFound } from 'next/navigation';
import { legalDocuments } from '@/lib/legalDocuments';
import { approved, edition, release } from '@/lib/legalPolicy';
import { closedBetaEnabled, betaEdition, betaNotice } from '@/lib/betaPolicy';

export const metadata={ title:'Legal & privacy · HearMeOut' };
export default async function Legal({params}:{params:Promise<{slug?:string[]}>}) {
  const {slug=[]}=await params;
  const beta=closedBetaEnabled&&slug.length===1&&slug[0]==='beta';
  if(slug.length>1 || (slug.length && !beta && !Object.hasOwn(legalDocuments,slug[0]))) notFound();
  const doc=beta?{title:'closed beta notice',sections:betaNotice.map((line,i)=>[`Information ${i+1}`,line] as [string,string])}:legalDocuments[slug[0]];
  return <main lang="en" className="rd functional81 legal81"><article className="standalone80 trust80">
    <nav aria-label="legal"><a href={doc?'/legal':'/'}>{doc?'all documents':'hearmeout'}</a></nav>
    <h1>{doc?.title??'legal & privacy'}</h1>
    <p className="edition81">Edition {beta?betaEdition:edition} · {beta?'Closed beta · existing accounts only':approved()?'Effective '+release.effective:'Draft for review · not in effect'}</p>
    {beta?<p>Independent HearMeOut project · <Link href="/contact">contact and privacy requests</Link>.</p>:approved()?<p>{release.operator} · <a href={release.contact==='/contact'?'/contact':'mailto:'+release.contact}>{release.contact==='/contact'?'contact form':release.contact}</a><br/>{release.eligibility}</p>:<p>The operator, contact details, eligible markets, age rules and effective date have not been approved. These documents do not create an agreement.</p>}
    <p><Link href="/contact">Contact and privacy requests</Link> (no personal email is required).</p>
    {closedBetaEnabled&&!beta&&<p><Link href="/legal/beta">Read the current closed beta notice</Link>. These open-launch documents remain drafts.</p>}
    {doc?<><nav className="documentList81" aria-label="contents">{doc.sections.map(([title],i)=><a key={title} href={'#section-'+i}>{title}</a>)}</nav>
      {doc.sections.map(([title,text],i)=><section key={title}><h2 id={'section-'+i}>{title}</h2><p>{text}</p></section>)}
      <Link href="/legal">all documents</Link></>:<nav className="documentList81" aria-label="documents">{Object.entries(legalDocuments).map(([id,d])=><a key={id} href={'/legal/'+id}>{d.title}</a>)}</nav>}
  </article></main>;
}
