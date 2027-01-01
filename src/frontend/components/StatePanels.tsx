import { CorpFileApiError } from '../services/apiClient.ts';

export function LoadingState({ message = 'Loading company information...' }: { message?: string }) {
  return (
    <div className="card state-box" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <div>{message}</div>
    </div>
  );
}

function getFriendlyErrorMessage(error: Error): string {
  if (error instanceof CorpFileApiError) {
    if (error.statusCode === 404) {
      return 'No matching records found. Try another name or filing ID.';
    }
    if (error.statusCode === 503 || error.code === 'NETWORK_UNAVAILABLE') {
      return 'The service is temporarily unavailable. Please try again in a moment.';
    }
    if (error.statusCode === 400) {
      if (error.message && /search must be/i.test(error.message)) {
        return error.message;
      }
      return 'Please check your search or filter input and try again.';
    }
  }
  return 'Unable to load this information right now. Please try again.';
}

export function ErrorState({
  error,
  onRetry,
  title = 'Unable to load information',
}: {
  error: Error;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <div className="card callout callout-error" role="alert">
      <strong>{title}</strong>
      <p style={{ margin: '0.4rem 0 0' }}>{getFriendlyErrorMessage(error)}</p>
      {onRetry ? (
        <button className="btn" style={{ marginTop: '0.75rem' }} onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({
  title = 'No matching records found',
  description = 'Try clearing or adjusting your active search or filter criteria.',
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
