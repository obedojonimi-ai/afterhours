"use client";

export default function WorkspaceError({ reset }: Readonly<{ error: Error & { digest?: string }; reset: () => void }>) {
  return (
    <section className="simple-state" role="alert">
      <span className="eyebrow">SOMETHING WENT OFF TRACK</span>
      <h2>That didn’t load.</h2>
      <p>Your account and content are unchanged. You can try loading this page again.</p>
      <button className="button button-primary" type="button" onClick={reset}>Try again</button>
    </section>
  );
}
