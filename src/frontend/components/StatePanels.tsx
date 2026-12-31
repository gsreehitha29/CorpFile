import { CorpFileApiError } from '../services/apiClient.ts';

export function LoadingState({ message = 'Loading company intelligence...' }: { message?: string }) {
  return (
    <div className="card state-box" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <div>{message}</div>
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
}: {
  error: Error;
  onRetry?: () => void;
}) {
  const isApiErr = error instanceof CorpFileApiError;
  return (
    <div className="card callout callout-error" role="alert">
      <strong>
        {isApiErr ? `API Error (${error.code})` : 'Data Loading Error'}
      </strong>
      <p style={{ margin: '0.4rem 0 0' }}>{error.message}</p>
      {onRetry ? (
        <button className="btn" style={{ marginTop: '0.75rem' }} onClick={onRetry}>
          Retry request
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({
  title = 'No matching records',
  description = 'Try clearing or adjusting your active filter criteria.',
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="state-box">
      <strong style={{ color: 'var(--text)' }}>{title}</strong>
      <span>{description}</span>
    </div>
  );
}
