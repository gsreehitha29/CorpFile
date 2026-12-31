import { useCallback, useEffect, useState } from 'react';
import { CorpFileApiError } from '../services/apiClient.ts';

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: CorpFileApiError | Error | null;
  reload: () => void;
}

/** Lightweight data-fetching hook with cancellation safety and manual reload support. */
export function useApiResource<T>(
  loader: () => Promise<T>,
  deps: readonly unknown[] = [],
): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<CorpFileApiError | Error | null>(null);
  const [tick, setTick] = useState(0);

  const reload = useCallback(() => {
    setTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    loader()
      .then((result) => {
        if (!active) return;
        setData(result);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setData(null);
        setError(
          err instanceof Error
            ? err
            : new Error('An unexpected error occurred while loading data.'),
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  return { data, loading, error, reload };
}
