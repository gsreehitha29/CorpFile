import { useState } from 'react';
import { PaginationControls } from '../components/PaginationControls.tsx';
import { EmptyState, ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/apiClient.ts';
import type {
  NormalizedFilingRecord,
  PaginatedResult,
} from '../types/frontend.types.ts';
import { formatLabel, formatLakhs } from '../utils/formatters.ts';

interface FilingsViewProps {
  data: PaginatedResult<NormalizedFilingRecord>;
  selectedFiling?: NormalizedFilingRecord | null;
  onSelectFiling?: (filingId: string) => void;
  onPageChange?: (page: number) => void;
}

export function FilingsTableView({
  data,
  selectedFiling,
  onSelectFiling,
  onPageChange,
}: FilingsViewProps) {
  if (data.items.length === 0) {
    return (
      <EmptyState
        title="No matching filings"
        description="No canonical filing records match your active search or filter criteria."
      />
    );
  }

  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Filing ID</th>
              <th>Category</th>
              <th>Type</th>
              <th>FY</th>
              <th>Filed Date (ISO)</th>
              <th>Revision / Status</th>
              <th>Values</th>
              <th>Issues</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((rec) => {
              const isSuperseded =
                rec.recordType === 'financial' &&
                rec.revision.status === 'superseded_by_revision';
              const isRevisedPrimary =
                rec.recordType === 'financial' &&
                rec.revision.status === 'revised_primary';
              return (
                <tr
                  key={`${rec.originalFilingId}-${rec.traceability.rawRecordIndex}`}
                  className={rec.issueIds.length > 0 ? 'row-flagged' : ''}
                >
                  <td>
                    {onSelectFiling && rec.originalFilingId ? (
                      <button
                        className="chip-btn"
                        onClick={() => onSelectFiling(rec.originalFilingId!)}
                      >
                        {rec.originalFilingId}
                      </button>
                    ) : (
                      <span className="mono">{rec.originalFilingId ?? 'N/A'}</span>
                    )}
                  </td>
                  <td>{rec.filingCategory ?? 'Unknown'}</td>
                  <td>
                    <StatusBadge
                      label={rec.recordType === 'financial' ? 'Financial' : 'Non-financial'}
                      tone={rec.recordType === 'financial' ? 'info' : 'neutral'}
                    />
                  </td>
                  <td className="mono">{rec.financialYear ?? '—'}</td>
                  <td className="mono">
                    {rec.normalizedFiledDate ?? rec.originalFiledDate ?? '—'}
                  </td>
                  <td>
                    {rec.recordType === 'financial' ? (
                      <StatusBadge
                        label={
                          isSuperseded
                            ? 'Superseded'
                            : isRevisedPrimary
                              ? 'Revised Primary'
                              : formatLabel(rec.revision.status)
                        }
                        tone={
                          isSuperseded
                            ? 'missing'
                            : isRevisedPrimary
                              ? 'positive'
                              : 'neutral'
                        }
                      />
                    ) : (
                      <StatusBadge label="Canonical" tone="neutral" />
                    )}
                  </td>
                  <td style={{ fontSize: '0.82rem' }}>
                    {rec.recordType === 'financial' ? (
                      <span>
                        Rev: {formatLakhs(rec.normalizedFinancials.revenue.normalizedValue)} · Prof:{' '}
                        {formatLakhs(rec.normalizedFinancials.profit.normalizedValue)}
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                          Orig: {String(rec.originalFinancialValues.revenue)} /{' '}
                          {String(rec.originalFinancialValues.profit)} {rec.originalFinancialUnit}
                        </div>
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>Event record</span>
                    )}
                  </td>
                  <td>
                    <div className="pill-row">
                      {rec.issueIds.length > 0
                        ? rec.issueIds.map((id) => (
                            <StatusBadge key={id} label={id} tone="warning" />
                          ))
                        : '—'}
                    </div>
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

      {selectedFiling ? (
        <div className="detail-panel">
          <strong>Filing Detail — {selectedFiling.originalFilingId}</strong>
          <div className="detail-grid">
            <div className="detail-kv">
              <div className="k">Category</div>
              <div>{selectedFiling.filingCategory}</div>
            </div>
            <div className="detail-kv">
              <div className="k">Original Date</div>
              <div className="mono">{selectedFiling.originalFiledDate ?? 'N/A'}</div>
            </div>
            <div className="detail-kv">
              <div className="k">Normalized ISO Date</div>
              <div className="mono">{selectedFiling.normalizedFiledDate ?? 'N/A'}</div>
            </div>
            <div className="detail-kv">
              <div className="k">Raw Source Index</div>
              <div className="mono">
                {selectedFiling.traceability.rawRecordIndex} (merged:{' '}
                {selectedFiling.traceability.mergedSourceIndices.join(', ')})
              </div>
            </div>
          </div>
          {selectedFiling.recordType === 'financial' ? (
            <p style={{ margin: '0.6rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              <strong>Revision note:</strong> {selectedFiling.revision.selectionReason}
            </p>
          ) : null}
          <pre
            className="mono"
            style={{
              marginTop: '0.75rem',
              padding: '0.75rem',
              background: '#ffffff',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-sm)',
              overflowX: 'auto',
              fontSize: '0.78rem',
            }}
          >
            {JSON.stringify(selectedFiling.traceability.originalRecord, null, 2)}
          </pre>
        </div>
      ) : null}
    </>
  );
}

export function FilingsPage() {
  const [searchId, setSearchId] = useState('');
  const [financialYear, setFinancialYear] = useState('');
  const [filingType, setFilingType] = useState('');
  const [recordType, setRecordType] = useState('');
  const [revisionStatus, setRevisionStatus] = useState('');
  const [isPrimary, setIsPrimary] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const activeSearchId = searchId.trim();

  const state = useApiResource(async () => {
    if (activeSearchId !== '') {
      const single = await apiClient.getFilingById(activeSearchId);
      return {
        items: [single],
        pagination: {
          totalMatchingRecords: 1,
          currentPage: 1,
          pageSize: 1,
          totalPages: 1,
        },
      };
    }
    return apiClient.getFilings({
      financialYear: financialYear || undefined,
      filingType: filingType || undefined,
      recordType: (recordType as 'financial' | 'non_financial') || undefined,
      revisionStatus: revisionStatus || undefined,
      isPrimary: isPrimary === '' ? undefined : isPrimary === 'true',
      page,
      limit: 10,
    });
  }, [activeSearchId, financialYear, filingType, recordType, revisionStatus, isPrimary, page]);

  const detailState = useApiResource(
    () => (selectedId ? apiClient.getFilingById(selectedId) : Promise.resolve(null)),
    [selectedId],
  );

  const resetFilters = () => {
    setSearchId('');
    setFinancialYear('');
    setFilingType('');
    setRecordType('');
    setRevisionStatus('');
    setIsPrimary('');
    setPage(1);
  };

  return (
    <section className="card">
      <div className="filters-bar">
        <div className="filter-field">
          <label htmlFor="f-search">Search Filing ID</label>
          <input
            id="f-search"
            type="text"
            placeholder="e.g. S1171, S1166"
            value={searchId}
            onChange={(e) => {
              setSearchId(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="filter-field">
          <label htmlFor="f-fy">Financial Year</label>
          <select
            id="f-fy"
            value={financialYear}
            onChange={(e) => {
              setFinancialYear(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            {['2016-17', '2017-18', '2018-19', '2019-20', '2021-22', '2022-23', '2023-24', '2024-25'].map(
              (fy) => (
                <option key={fy} value={fy}>
                  {fy}
                </option>
              ),
            )}
          </select>
        </div>
        <div className="filter-field">
          <label htmlFor="f-type">Filing Type</label>
          <select
            id="f-type"
            value={filingType}
            onChange={(e) => {
              setFilingType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            {[
              'Accounts',
              'Annual return',
              'Incorporation',
              'Share allotment',
              'Loan registered',
              'Loan repaid',
              'Director left',
              'Director joined',
            ].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="filter-field">
          <label htmlFor="f-rec">Record Type</label>
          <select
            id="f-rec"
            value={recordType}
            onChange={(e) => {
              setRecordType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            <option value="financial">Financial</option>
            <option value="non_financial">Non-financial</option>
          </select>
        </div>
        <div className="filter-field">
          <label htmlFor="f-rev">Revision Status</label>
          <select
            id="f-rev"
            value={revisionStatus}
            onChange={(e) => {
              setRevisionStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            <option value="single">Single</option>
            <option value="revised_primary">Revised Primary</option>
            <option value="superseded_by_revision">Superseded</option>
          </select>
        </div>
        <div className="filter-field">
          <label htmlFor="f-pri">Primary Only</label>
          <select
            id="f-pri"
            value={isPrimary}
            onChange={(e) => {
              setIsPrimary(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            <option value="true">Primary only</option>
            <option value="false">Non-primary / Superseded</option>
          </select>
        </div>
        <button className="btn" onClick={resetFilters}>
          Clear filters
        </button>
      </div>

      {state.loading ? (
        <LoadingState message="Loading filings..." />
      ) : state.error ? (
        <ErrorState error={state.error} onRetry={state.reload} />
      ) : state.data ? (
        <FilingsTableView
          data={state.data}
          selectedFiling={detailState.data}
          onSelectFiling={(id) => setSelectedId(id)}
          onPageChange={setPage}
        />
      ) : null}
    </section>
  );
}
