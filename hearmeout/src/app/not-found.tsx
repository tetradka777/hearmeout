import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="rd missing120">
      <div>
        <span>404</span>
        <h1>page not found</h1>
        <p>check the link or return to HearMeOut.</p>
        <Link className="btn" href="/">back to home</Link>
      </div>
    </main>
  );
}
