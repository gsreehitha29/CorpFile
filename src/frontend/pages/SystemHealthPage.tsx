import { MetricCard } from '../components/MetricCard.tsx';
import { SectionCard } from '../components/SectionCard.tsx';
import { ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/apiClient.ts';
import type {
  ApiHealthPayload,
  DataHealthPayload,
} from '../types/frontend.types.ts';

interface SystemHealthViewProps {
  apiHealth: ApiHealthPayload;
  dataHealth: DataHealthPayload;
  onRefresh?: () => void;
}

export function SystemHealthView({
  apiHealth,
  dataHealth,
  onRefresh,
}: SystemHealthViewProps) {
  return (
    <>
      <div className="kpi-grid">
        <MetricCard
          label="M5 API Status"
          value={apiHealth.status.toUpperCase()}
          subtext={`Version ${apiHealth.apiVersion}`}
          badge={
            <StatusBadge
              label={apiHealth.status === 'ok' ? 'Online' : 'Degraded'}
              tone={apiHealth.status === 'ok' ? 'positive' : 'negative'}
            />
          }
          accent
        />
        {(['M1', 'M2', 'M3', 'M4'] as const).map((milestone) => {
          const ok = dataHealth.milestones[milestone];
          return (
            <MetricCard
              key={milestone}
              label={`${milestone} Data Outputs`}
              value={ok ? 'Healthy' : 'Unavailable'}
              subtext={ok ? 'Readable & schema valid' : 'Action required'}
              badge={
                <StatusBadge
                  label={ok ? 'OK' : 'Error'}
                  tone={ok ? 'positive' : 'negative'}
                />
              }
            />
          );
        })}
      </div>

      <SectionCard
        title="Source Dataset Validation Matrix"
        subtitle="Live readability and schema validation reported by GET /api/v1/health/data."
        right={
          onRefresh ? (
            <button className="btn" onClick={onRefresh}>
              Re-check health
            </button>
          ) : null
        }
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Source Key</th>
                <th>Milestone</th>
                <th>Available</th>
                <th>Readable</th>
                <th>Schema Valid</th>
                <th>Last Generated</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {dataHealth.sources.map((src) => (
                <tr key={src.key}>
                  <td className="mono">{src.key}</td>
                  <td>
                    <StatusBadge label={src.milestone} tone="info" />
                  </td>
                  <td>
                    <StatusBadge
                      label={src.available ? 'Yes' : 'No'}
                      tone={src.available ? 'positive' : 'negative'}
                    />
                  </td>
                  <td>
                    <StatusBadge
                      label={src.readable ? 'Yes' : 'No'}
                      tone={src.readable ? 'positive' : 'negative'}
                    />
                  </td>
                  <td>
                    <StatusBadge
                      label={src.schemaValid ? 'Valid' : 'Invalid'}
                      tone={src.schemaValid ? 'positive' : 'negative'}
                    />
                  </td>
                  <td className="mono">{src.lastGeneratedAt ?? '—'}</td>
                  <td>{src.error ?? 'Ready'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </>
  );
}

export function SystemHealthPage() {
  const state = useApiResource(async () => {
    const [apiHealth, dataHealth] = await Promise.all([
      apiClient.getHealth(),
      apiClient.getDataHealth(),
    ]);
    return { apiHealth, dataHealth };
  }, []);

  if (state.loading) return <LoadingState message="Checking API & data source health..." />;
  if (state.error || !state.data) {
    return (
      <ErrorState
        error={state.error ?? new Error('Unable to contact the M5 API server.')}
        onRetry={state.reload}
      />
    );
  }

  return <SystemHealthView {...state.data} onRefresh={state.reload} />;
}
