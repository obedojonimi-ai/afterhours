export function ChatListSkeleton({ count = 4 }: Readonly<{ count?: number }>) {
  return (
    <div className="skeleton-list" aria-busy="true" aria-label="Loading conversations">
      {Array.from({ length: count }).map((_, index) => (
        <div className="skeleton-row" key={index}>
          <span className="skeleton-circle" />
          <div className="skeleton-lines">
            <span className="skeleton-line skeleton-line-short" />
            <span className="skeleton-line skeleton-line-long" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MessageListSkeleton({ count = 4 }: Readonly<{ count?: number }>) {
  return (
    <div className="skeleton-messages" aria-busy="true" aria-label="Loading messages">
      {Array.from({ length: count }).map((_, index) => (
        <div className={`skeleton-bubble ${index % 2 === 0 ? "skeleton-bubble-left" : "skeleton-bubble-right"}`} key={index}>
          <span className="skeleton-line skeleton-line-long" />
          <span className="skeleton-line skeleton-line-short" />
        </div>
      ))}
    </div>
  );
}
