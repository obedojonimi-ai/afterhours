export default function Loading() {
  return (
    <section aria-label="Loading page content" aria-busy="true">
      <div className="skeleton skeleton-line short" />
      <div className="skeleton skeleton-line medium" style={{ height: 36, marginTop: 18 }} />
      <div className="skeleton skeleton-line long" style={{ marginTop: 12 }} />
      <div className="skeleton" style={{ height: 286, marginTop: 38, borderRadius: 27 }} />
    </section>
  );
}
