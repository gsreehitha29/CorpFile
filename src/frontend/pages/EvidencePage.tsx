import { useState } from 'react';
import { DataQualityWarning } from '../components/DataQualityWarning.tsx';
import { ExpandableDetails } from '../components/ExpandableDetails.tsx';
import { PaginationControls } from '../components/PaginationControls.tsx';
import { EmptyState, ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/apiClient.ts';
import type {
  FilingEvidenceReference,
  PaginatedResult,
} from '../types/frontend.types.ts';
import {
  formatLabel,
  getEvidenceRoleTone,
  getOriginTone,
} from '../utils/formatters.ts';

interface EvidenceTableViewProps {
  data: PaginatedResult<FilingEvidenceReference>;
  selectedEvidence?: FilingEvidenceReference | null;
  onSelectEvidence?: (evidenceId: string) => void;
  onPageChange?: (page: number) => void;
}

export function EvidenceTableView({
  data,
  selectedEvidence,
  onSelectEvidence,
  onPageChange,
}: EvidenceTableViewProps) {
  if (data.items.length === 0) {
    return (
      <EmptyState
        title="No matching evidence references"
        description="No M4 evidence references match your current filter selection."
      />
    );
  }

  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Evidence ID</th>
              <th>Filing ID</th>
              <th>FY</th>
              <th>Metric / Field</th>
              <th>Reported Value (Source)</th>
              <th>Derived Value (M2)</th>
              <th>Role</th>
              <th>Origin</th>
              <th>Primary</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((ref) => {
              const isFlagged = ref.evidenceRole === 'quality_flagged';
              const isMissing = ref.valueOrigin === 'missing';
              return (
                <tr
                  key={ref.evidenceId}
                  className={isFlagged ? 'row-flagged' : isMissing ? 'row-missing' : ''}
                >
                  <td>
                    {onSelectEvidence ? (
                      <button
                        className="chip-btn"
                        onClick={() => onSelectEvidence(ref.evidenceId)}
                      >
                        {ref.evidenceId}
                      </button>
                    ) : (
                      <span className="mono">{ref.evidenceId}</span>
                    )}
                  </td>
                  <td className="mono nowrap">{ref.filingId ?? 'Missing'}</td>
                  <td className="mono nowrap">{ref.financialYear ?? '—'}</td>
                  <td className="mono">{ref.metricOrFieldName}</td>
                  <td className="mono">
                    {ref.valueOrigin === 'source_reported' && ref.reportedValue !== null
                      ? `${String(ref.reportedValue)} ${ref.unit ?? ''}`
                      : '—'}
                  </td>
                  <td className="mono">
                    {ref.valueOrigin === 'derived_from_m2' && ref.derivedValue !== null
                      ? `${Number(ref.derivedValue).toFixed(2)} ${ref.unit ?? ''}`
                      : '—'}
                  </td>
                  <td>
                    <StatusBadge
                      label={ref.evidenceRole}
                      tone={getEvidenceRoleTone(ref.evidenceRole)}
                    />
                  </td>
                  <td>
                    <StatusBadge
                      label={formatLabel(ref.valueOrigin)}
                      tone={getOriginTone(ref.valueOrigin)}
                    />
                  </td>
                  <td>
                    <StatusBadge
                      label={ref.isPrimaryRecord ? 'Primary' : 'Non-primary'}
                      tone={ref.isPrimaryRecord ? 'positive' : 'neutral'}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {onPageChange ? (
        <PaginationControls
          totalMatchingRecords={data.pagination.totalMatchingRecords}
          currentPage={data.pagination.currentPage}
          pageSize={data.pagination.pageSize}
          totalPages={data.pagination.totalPages}
          onPageChange={onPageChange}
        />
      ) : null}

      {selectedEvidence ? (
        <div className="detail-panel">
          <strong>Evidence Reference — {selectedEvidence.evidenceId}</strong>
          <ExpandableDetails
            label="View full source reference & explanation"
            defaultExpanded
          >
            <div className="detail-grid" style={{ marginTop: 0 }}>
              <div className="detail-kv">
                <div className="k">Source Reference</div>
                <div className="mono">{selectedEvidence.sourceRecordReference}</div>
              </div>
              <div className="detail-kv">
                <div className="k">Citation Precision</div>
                <div>{formatLabel(selectedEvidence.citationPrecision)}</div>
              </div>
              <div className="detail-kv">
                <div className="k">Normalized Value (Lakhs)</div>
                <div className="mono">
                  {selectedEvidence.normalizedValueLakhs ?? 'N/A'}
                </div>
              </div>
              <div className="detail-kv">
                <div className="k">Related Observations</div>
                <div className="mono">
                  {selectedEvidence.relatedObservationIds.join(', ') || 'None'}
                </div>
              </div>
            </div>
            {selectedEvidence.note ? (
              <p style={{ margin: '0.7rem 0 0', color: 'var(--text-secondary)' }}>
                {selectedEvidence.note}
              </p>
            ) : null}
          </ExpandableDetails>
        </div>
      ) : null}
    </>
  );
}

export function EvidencePage() {
  const [filingId, setFilingId] = useState('');
  const [financialYear, setFinancialYear] = useState('');
  const [metric, setMetric] = useState('');
  const [evidenceRole, setEvidenceRole] = useState('');
  const [valueOrigin, setValueOrigin] = useState('');
  const [isPrimaryRecord, setIsPrimaryRecord] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const state = useApiResource(
    () =>
      apiClient.getEvidence({
        filingId: filingId.trim() || undefined,
        financialYear: financialYear || undefined,
        metric: metric || undefined,
        evidenceRole:
          (evidenceRole as 'supporting' | 'contradicting' | 'quality_flagged' | 'contextual') ||
          undefined,
        valueOrigin:
          (valueOrigin as 'source_reported' | 'derived_from_m2' | 'missing') || undefined,
        isPrimaryRecord:
          isPrimaryRecord === '' ? undefined : isPrimaryRecord === 'true',
        page,
        limit: 12,
      }),
    [filingId, financialYear, metric, evidenceRole, valueOrigin, isPrimaryRecord, page],
  );

  const detailState = useApiResource(
    () => (selectedId ? apiClient.getEvidenceById(selectedId) : Promise.resolve(null)),
    [selectedId],
  );

  const reset = () => {
    setFilingId('');
    setFinancialYear('');
    setMetric('');
    setEvidenceRole('');
    setValueOrigin('');
    setIsPrimaryRecord('');
    setPage(1);
  };

  return (
    <>
      <DataQualityWarning title="Evidence Semantics" tone="info">
        <strong>Source Reported</strong> values originate directly from normalized filing records.{' '}
        <strong>Derived From M2</strong> metrics (net profit margin) are calculated by M2 and are
        never presented as source-reported values. <strong>Quality Flagged</strong> entries (such as{' '}
        <span className="mono">S1239</span> / <span className="mono">CF-011</span>) remain primary
        records pending source verification.
      </DataQualityWarning>

      <section className="card">
        <div className="filters-bar">
          <div className="filter-field">
            <label htmlFor="e-fid">Filing ID</label>
            <input
              id="e-fid"
              type="text"
              placeholder="e.g. S1239"
              value={filingId}
              onChange={(e) => {
                setFilingId(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="filter-field">
            <label htmlFor="e-fy">Financial Year</label>
            <select
              id="e-fy"
              value={financialYear}
              onChange={(e) => {
                setFinancialYear(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              {[
                '2016-17',
                '2017-18',
                '2018-19',
                '2019-20',
                '2020-21',
                '2021-22',
                '2022-23',
                '2023-24',
                '2024-25',
              ].map((fy) => (
                <option key={fy} value={fy}>
                  {fy}
                </option>
              ))}
            </select>
          </div>
          <div className="filter-field">
            <label htmlFor="e-metric">Metric</label>
            <select
              id="e-metric"
              value={metric}
              onChange={(e) => {
                setMetric(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              <option value="revenue">revenue</option>
              <option value="profit">profit</option>
              <option value="netProfitMarginPercent">netProfitMarginPercent</option>
              <option value="financial_year">financial_year</option>
              <option value="revision_status">revision_status</option>
              <option value="filed">filed</option>
            </select>
          </div>
          <div className="filter-field">
            <label htmlFor="e-role">Evidence Role</label>
            <select
              id="e-role"
              value={evidenceRole}
              onChange={(e) => {
                setEvidenceRole(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              <option value="supporting">supporting</option>
              <option value="quality_flagged">quality_flagged</option>
              <option value="contradicting">contradicting</option>
              <option value="contextual">contextual</option>
            </select>
          </div>
          <div className="filter-field">
            <label htmlFor="e-origin">Value Origin</label>
            <select
              id="e-origin"
              value={valueOrigin}
              onChange={(e) => {
                setValueOrigin(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              <option value="source_reported">source_reported</option>
              <option value="derived_from_m2">derived_from_m2</option>
              <option value="missing">missing</option>
            </select>
          </div>
          <div className="filter-field">
            <label htmlFor="e-pri">Primary Status</label>
            <select
              id="e-pri"
              value={isPrimaryRecord}
              onChange={(e) => {
                setIsPrimaryRecord(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              <option value="true">Primary</option>
              <option value="false">Non-primary / Contextual</option>
            </select>
          </div>
          <button className="btn" onClick={reset}>
            Clear filters
          </button>
        </div>

        {state.loading ? (
          <LoadingState message="Loading evidence references..." />
        ) : state.error ? (
          <ErrorState error={state.error} onRetry={state.reload} />
        ) : state.data ? (
          <EvidenceTableView
            data={state.data}
            selectedEvidence={detailState.data}
            onSelectEvidence={(id) => setSelectedId(id)}
            onPageChange={setPage}
          />
        ) : null}
      </section>
    </>
  );
}
