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

const DATASET_LABELS: Record<'M1' | 'M2' | 'M3' | 'M4', string> = {
  M1: 'Filing Records',
  M2: 'Financial Analysis',
  M3: 'Risk Assessment',
  M4: 'Intelligence Report',
};

export function SystemHealthView({
  apiHealth,
  dataHealth,
  onRefresh,
}: SystemHealthViewProps) {
  return (
    <>
      <div className="kpi-grid">
        <MetricCard
          label="Service Status"
          value={apiHealth.status === 'ok' ? 'Operational' : 'Degraded'}
          subtext={`Platform version ${apiHealth.apiVersion.replace(/-m\d+$/i, '')}`}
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
              label={DATASET_LABELS[milestone]}
              value={ok ? 'Ready' : 'Unavailable'}
              subtext={ok ? 'Records verified and readable' : 'Action required'}
              badge={
                <StatusBadge
                  label={ok ? 'OK' : 'Issue'}
                  tone={ok ? 'positive' : 'negative'}
                />
              }
            />
          );
        })}
      </div>

      <SectionCard
        title="Data Availability & Verification"
        subtitle="Live readability and format checks for all published company datasets."
        right={
          onRefresh ? (
            <button type="button" className="btn" onClick={onRefresh}>
              Re-check status
            </button>
          ) : null
        }
      >
        <div className="table-wrap desktop-only">
          <table>
            <thead>
              <tr>
                <th>Dataset</th>
                <th>Category</th>
                <th>Available</th>
                <th>Readable</th>
                <th>Format Valid</th>
                <th>Last Updated</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {dataHealth.sources.map((src) => (
                <tr key={src.key}>
                  <td style={{ fontWeight: 500 }}>
                    {src.key.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                  </td>
                  <td>
                    <StatusBadge
                      label={DATASET_LABELS[src.milestone] ?? 'Company Data'}
                      tone="info"
                    />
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
                  <td>{src.error ? 'Unavailable' : 'Ready'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mobile-only mobile-card-list">
          {dataHealth.sources.map((src) => (
            <article key={`mob-${src.key}`} className="mobile-data-card">
              <div className="mobile-card-top">
                <strong style={{ fontSize: '0.9rem' }}>
                  {src.key.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                </strong>
                <StatusBadge
                  label={src.schemaValid && src.readable ? 'Ready' : 'Issue'}
                  tone={src.schemaValid && src.readable ? 'positive' : 'negative'}
                />
              </div>
              <div className="mobile-card-grid">
                <div>
                  <span className="k">Category</span>
                  <span>{DATASET_LABELS[src.milestone] ?? 'Company Data'}</span>
                </div>
                <div>
                  <span className="k">Last Updated</span>
                  <span className="mono">{src.lastGeneratedAt ? src.lastGeneratedAt.slice(0, 10) : '—'}</span>
                </div>
              </div>
            </article>
          ))}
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

  if (state.loading) return <LoadingState message="Checking service & data availability..." />;
  if (state.error || !state.data) {
    return (
      <ErrorState
        error={state.error ?? new Error('Unable to check service status right now.')}
        onRetry={state.reload}
      />
    );
  }

  return <SystemHealthView {...state.data} onRefresh={state.reload} />;
}
