import Link from "next/link";

export default function NotFound() {
  return (
    <main className="simple-state">
      <span className="eyebrow">404 · LOST IN THE FEED</span>
      <h1>That page isn’t here.</h1>
      <p>Try heading back to your home space.</p>
      <Link className="button button-primary" href="/home">Go home</Link>
    </main>
  );
}
