import { useState } from 'react';
import { ExpandableDetails } from '../components/ExpandableDetails.tsx';
import { FilterPanel } from '../components/FilterPanel.tsx';
import { PaginationControls } from '../components/PaginationControls.tsx';
import { EmptyState, ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/client.ts';
import type { FilingEvidenceReference, PaginatedResult } from '../types/frontend.types.ts';
import {
  formatEvidenceRoleLabel,
  formatMetricNameLabel,
  formatValueOriginLabel,
  sanitizeBusinessText,
} from '../utils/businessCopy.ts';
import { formatLabel, getEvidenceRoleTone, getOriginTone } from '../utils/formatters.ts';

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
        description="No supporting evidence records match your current filter selection."
      />
    );
  }

  return (
    <>
      {/* Desktop Table */}
      <div className="table-wrap desktop-only">
        <table>
          <thead>
            <tr>
              <th>Evidence ID</th>
              <th>Filing ID</th>
              <th>FY</th>
              <th>Metric</th>
              <th>Reported Value</th>
              <th>Calculated Value</th>
              <th>Status</th>
              <th>Source Type</th>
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
                        type="button"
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
                  <td>{formatMetricNameLabel(ref.metricOrFieldName)}</td>
                  <td className="mono">
                    {ref.valueOrigin === 'source_reported' && ref.reportedValue !== null
                      ? `${typeof ref.reportedValue === 'number' ? ref.reportedValue.toLocaleString('en-IN') : ref.reportedValue} ${ref.unit ?? ''}`
                      : '—'}
                  </td>
                  <td className="mono">
                    {ref.valueOrigin === 'derived_from_m2' && ref.derivedValue !== null
                      ? `${Number(ref.derivedValue).toFixed(2)} ${ref.unit ?? ''}`
                      : '—'}
                  </td>
                  <td>
                    <StatusBadge
                      label={formatEvidenceRoleLabel(ref.evidenceRole)}
                      tone={getEvidenceRoleTone(ref.evidenceRole)}
                    />
                  </td>
                  <td>
                    <StatusBadge
                      label={formatValueOriginLabel(ref.valueOrigin)}
                      tone={getOriginTone(ref.valueOrigin)}
                    />
                  </td>
                  <td>
                    <StatusBadge
                      label={ref.isPrimaryRecord ? 'Primary' : 'Superseded / context'}
                      tone={ref.isPrimaryRecord ? 'positive' : 'neutral'}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="mobile-only mobile-card-list">
        {data.items.map((ref) => {
          const isFlagged = ref.evidenceRole === 'quality_flagged';
          const isMissing = ref.valueOrigin === 'missing';
          const displayValue =
            ref.valueOrigin === 'source_reported' && ref.reportedValue !== null
              ? `${typeof ref.reportedValue === 'number' ? ref.reportedValue.toLocaleString('en-IN') : ref.reportedValue} ${ref.unit ?? ''}`
              : ref.valueOrigin === 'derived_from_m2' && ref.derivedValue !== null
                ? `${Number(ref.derivedValue).toFixed(2)} ${ref.unit ?? ''}`
                : 'Not available';
          return (
            <article
              key={`mob-${ref.evidenceId}`}
              className={`mobile-data-card ${isFlagged ? 'row-flagged' : isMissing ? 'row-missing' : ''}`}
            >
              <div className="mobile-card-top">
                <div className="pill-row">
                  {onSelectEvidence ? (
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => onSelectEvidence(ref.evidenceId)}
                    >
                      {ref.evidenceId}
                    </button>
                  ) : (
                    <span className="mono">{ref.evidenceId}</span>
                  )}
                  <strong style={{ fontSize: '0.88rem' }}>
                    {formatMetricNameLabel(ref.metricOrFieldName)}
                  </strong>
                </div>
                <StatusBadge
                  label={formatEvidenceRoleLabel(ref.evidenceRole)}
                  tone={getEvidenceRoleTone(ref.evidenceRole)}
                />
              </div>

              <div className="mobile-card-grid">
                <div>
                  <span className="k">Filing ID</span>
                  <span className="mono">{ref.filingId ?? 'Missing'}</span>
                </div>
                <div>
                  <span className="k">Financial Year</span>
                  <span className="mono">{ref.financialYear ?? '—'}</span>
                </div>
                <div>
                  <span className="k">Value</span>
                  <strong className="mono">{displayValue}</strong>
                </div>
                <div>
                  <span className="k">Source Type</span>
                  <span>{formatValueOriginLabel(ref.valueOrigin)}</span>
                </div>
              </div>
            </article>
          );
        })}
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
          <strong>Evidence Detail — {selectedEvidence.evidenceId}</strong>
          <ExpandableDetails label="View full source reference & explanation" defaultExpanded>
            <div className="detail-grid" style={{ marginTop: 0 }}>
              <div className="detail-kv">
                <div className="k">Source Reference</div>
                <div className="mono">
                  {sanitizeBusinessText(selectedEvidence.sourceRecordReference)}
                </div>
              </div>
              <div className="detail-kv">
                <div className="k">Citation Level</div>
                <div>{formatLabel(selectedEvidence.citationPrecision)}</div>
              </div>
              <div className="detail-kv">
                <div className="k">Normalized Value (Lakhs)</div>
                <div className="mono">
                  {selectedEvidence.normalizedValueLakhs ?? 'Not available'}
                </div>
              </div>
              <div className="detail-kv">
                <div className="k">Source Type</div>
                <div>{formatValueOriginLabel(selectedEvidence.valueOrigin)}</div>
              </div>
            </div>
            {selectedEvidence.note ? (
              <p style={{ margin: '0.7rem 0 0', color: 'var(--text-secondary)' }}>
                {sanitizeBusinessText(selectedEvidence.note)}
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
        isPrimaryRecord: isPrimaryRecord === '' ? undefined : isPrimaryRecord === 'true',
        page,
        limit: 12,
      }),
    [filingId, financialYear, metric, evidenceRole, valueOrigin, isPrimaryRecord, page],
  );

  const detailState = useApiResource(
    () => (selectedId ? apiClient.getEvidenceById(selectedId) : Promise.resolve(null)),
    [selectedId],
  );

  const activeFilters = [financialYear, metric, evidenceRole, valueOrigin, isPrimaryRecord].filter(
    Boolean,
  ).length;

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
      <p className="page-note">
        <strong>Reported</strong> figures come straight from a filing. <strong>Calculated</strong>{' '}
        figures, such as profit margin, are worked out from them.
      </p>

      <section className="card">
        <div className="filters-bar">
          <div className="filter-field">
            <label htmlFor="e-fid">Filing ID</label>
            <input
              id="e-fid"
              type="text"
              placeholder="Full ID, such as S1239"
              maxLength={20}
              value={filingId}
              onChange={(e) => {
                // IDs are letters and digits, so drop anything the API would reject.
                setFilingId(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''));
                setPage(1);
              }}
            />
          </div>
          <FilterPanel activeCount={activeFilters}>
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
                <option value="revenue">Revenue</option>
                <option value="profit">Net profit</option>
                <option value="netProfitMarginPercent">Net profit margin</option>
                <option value="financial_year">Reporting year</option>
                <option value="revision_status">Filing revision status</option>
                <option value="filed">Filing date</option>
              </select>
            </div>
            <div className="filter-field">
              <label htmlFor="e-role">Verification Status</label>
              <select
                id="e-role"
                value={evidenceRole}
                onChange={(e) => {
                  setEvidenceRole(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All</option>
                <option value="supporting">Supporting record</option>
                <option value="quality_flagged">Requires data verification</option>
                <option value="contradicting">Conflicting record</option>
                <option value="contextual">Background context</option>
              </select>
            </div>
            <div className="filter-field">
              <label htmlFor="e-origin">Source Type</label>
              <select
                id="e-origin"
                value={valueOrigin}
                onChange={(e) => {
                  setValueOrigin(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All</option>
                <option value="source_reported">Reported in filing</option>
                <option value="derived_from_m2">Calculated from reported figures</option>
                <option value="missing">Not available</option>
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
                <option value="false">Superseded / context</option>
              </select>
            </div>
            <button type="button" className="btn" onClick={reset}>
              Clear filters
            </button>
          </FilterPanel>
        </div>

        {state.loading ? (
          <LoadingState message="Loading supporting evidence..." />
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
