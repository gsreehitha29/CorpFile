export function NotFoundPage({ path }: { path: string }) {
  const shown = path.length > 60 ? `${path.slice(0, 60)}…` : path;
  return (
    <div className="card state-box">
      <strong>We couldn't find that page</strong>
      <span className="break-anywhere">
        There is nothing at “{shown}”. The link may be old or mistyped.
      </span>
      <a className="btn btn-primary" href="#/overview">
        Go to the overview
      </a>
    </div>
  );
}
