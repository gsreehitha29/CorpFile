import { useEffect, useState } from 'react';
import { ExpandableDetails } from '../components/ExpandableDetails.tsx';
import { PaginationControls } from '../components/PaginationControls.tsx';
import { EmptyState, ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/apiClient.ts';
import type {
  NormalizedFilingRecord,
  PaginatedResult,
} from '../types/frontend.types.ts';
import {
  formatDisplayDate,
  formatFilingStatusLabel,
  formatInrAmount,
  sanitizeBusinessText,
} from '../utils/businessCopy.ts';
import { formatLakhs } from '../utils/formatters.ts';

interface FilingsViewProps {
  data: PaginatedResult<NormalizedFilingRecord>;
  isSearching?: boolean;
  hasActiveFilters?: boolean;
  selectedFiling?: NormalizedFilingRecord | null;
  onSelectFiling?: (filingId: string) => void;
  onPageChange?: (page: number) => void;
}

function getReviewBadgeLabel(rec: NormalizedFilingRecord): string | null {
  if (rec.issueIds.length === 0) return null;
  if (rec.recordType === 'financial' && rec.revision.status === 'superseded_by_revision') {
    return 'Superseded';
  }
  const cat = (rec.filingCategory ?? '').toLowerCase();
  if (cat.includes('loan')) return 'Check filing dates';
  if (rec.issueIds.some((id) => id === 'CF-011')) return 'Needs verification';
  return 'Data review note';
}

function getRecordStatusInfo(rec: NormalizedFilingRecord): {
  label: string;
  tone: 'positive' | 'missing' | 'neutral';
} {
  if (rec.recordType === 'financial') {
    if (rec.revision.status === 'superseded_by_revision') {
      return { label: 'Superseded', tone: 'missing' };
    }
    if (rec.revision.status === 'revised_primary') {
      return { label: 'Revised filing', tone: 'positive' };
    }
    return { label: formatFilingStatusLabel(rec.revision.status), tone: 'neutral' };
  }
  return { label: 'Filed', tone: 'neutral' };
}

function renderEventSummary(rec: NormalizedFilingRecord): string | null {
  if (rec.recordType === 'financial') return null;
  const details = rec.eventDetails;
  if (details.directors && details.directors.length > 0) {
    const cap =
      details.capital_inr !== undefined && details.capital_inr !== null
        ? ` · Capital: ${formatInrAmount(details.capital_inr)}`
        : '';
    return `Directors: ${details.directors.join(', ')}${cap}`;
  }
  if (details.name) {
    return `Director: ${details.name}`;
  }
  if (details.lender) {
    const amt =
      details.amount_inr !== undefined && details.amount_inr !== null
        ? ` (${formatInrAmount(details.amount_inr)})`
        : '';
    return `${details.lender}${amt}`;
  }
  if (details.shares !== undefined && details.shares !== null) {
    const raised =
      details.raised_inr !== undefined && details.raised_inr !== null
        ? ` · ${formatInrAmount(details.raised_inr)}`
        : '';
    return `${details.shares.toLocaleString('en-IN')} shares${raised}`;
  }
  if (details.shareholders !== undefined && details.shareholders !== null) {
    return `${details.shareholders} shareholder${details.shareholders === 1 ? '' : 's'}`;
  }
  return rec.note ? sanitizeBusinessText(rec.note) : null;
}

export function FilingsTableView({
  data,
  isSearching = false,
  hasActiveFilters = false,
  selectedFiling,
  onSelectFiling,
  onPageChange,
}: FilingsViewProps) {
  if (data.items.length === 0) {
    return (
      <EmptyState
        title={isSearching ? 'No matching records found.' : 'No matching filings'}
        description={
          isSearching
            ? 'No matching records found. Try another name or filing ID.'
            : hasActiveFilters
              ? 'No filing records match your selected filters.'
              : 'This information is not currently available in the company records.'
        }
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
              <th>Filing ID</th>
              <th>Filing Type</th>
              <th>FY</th>
              <th>Filing Date</th>
              <th>Status</th>
              <th>Financial / Event Summary</th>
              <th>Review Note</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((rec) => {
              const status = getRecordStatusInfo(rec);
              const reviewLabel = getReviewBadgeLabel(rec);
              const eventSummary = renderEventSummary(rec);
              return (
                <tr
                  key={`${rec.originalFilingId}-${rec.traceability.rawRecordIndex}`}
                  className={rec.issueIds.length > 0 ? 'row-flagged' : ''}
                >
                  <td className="nowrap">
                    {onSelectFiling && rec.originalFilingId ? (
                      <button
                        type="button"
                        className="chip-btn"
                        onClick={() => onSelectFiling(rec.originalFilingId!)}
                      >
                        {rec.originalFilingId}
                      </button>
                    ) : (
                      <span className="mono">{rec.originalFilingId ?? 'Not available'}</span>
                    )}
                  </td>
                  <td>
                    <div>{rec.filingCategory ?? 'Unknown'}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {rec.recordType === 'financial' ? 'Financial filing' : 'Corporate event'}
                    </div>
                  </td>
                  <td className="mono nowrap">{rec.financialYear ?? '—'}</td>
                  <td className="nowrap">
                    {rec.normalizedFiledDate
                      ? formatDisplayDate(rec.normalizedFiledDate)
                      : 'Not available'}
                  </td>
                  <td>
                    <StatusBadge label={status.label} tone={status.tone} />
                  </td>
                  <td style={{ fontSize: '0.82rem' }}>
                    {rec.recordType === 'financial' ? (
                      <span>
                        Rev: <strong>{formatLakhs(rec.normalizedFinancials.revenue.normalizedValue)}</strong>
                        {' · '}Net profit:{' '}
                        <strong>{formatLakhs(rec.normalizedFinancials.profit.normalizedValue)}</strong>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.73rem' }}>
                          Reported: {String(rec.originalFinancialValues.revenue)} /{' '}
                          {String(rec.originalFinancialValues.profit)} {rec.originalFinancialUnit}
                        </div>
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {eventSummary ?? 'Corporate filing record'}
                      </span>
                    )}
                  </td>
                  <td>
                    {reviewLabel ? (
                      <StatusBadge label={reviewLabel} tone="warning" />
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="mobile-only mobile-card-list">
        {data.items.map((rec) => {
          const status = getRecordStatusInfo(rec);
          const reviewLabel = getReviewBadgeLabel(rec);
          const eventSummary = renderEventSummary(rec);
          return (
            <article
              key={`mob-${rec.originalFilingId}-${rec.traceability.rawRecordIndex}`}
              className={`mobile-data-card ${rec.issueIds.length > 0 ? 'row-flagged' : ''}`}
            >
              <div className="mobile-card-top">
                <div className="pill-row">
                  {onSelectFiling && rec.originalFilingId ? (
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => onSelectFiling(rec.originalFilingId!)}
                    >
                      {rec.originalFilingId}
                    </button>
                  ) : (
                    <span className="mono">{rec.originalFilingId ?? 'Not available'}</span>
                  )}
                  <strong style={{ fontSize: '0.9rem' }}>
                    {rec.filingCategory ?? 'Filing'}
                  </strong>
                </div>
                <StatusBadge label={status.label} tone={status.tone} />
              </div>

              <div className="mobile-card-grid">
                <div>
                  <span className="k">Financial Year</span>
                  <span className="mono">{rec.financialYear ?? '—'}</span>
                </div>
                <div>
                  <span className="k">Filing Date</span>
                  <span>
                    {rec.normalizedFiledDate
                      ? formatDisplayDate(rec.normalizedFiledDate)
                      : 'Not available'}
                  </span>
                </div>
                {rec.recordType === 'financial' ? (
                  <>
                    <div>
                      <span className="k">Revenue</span>
                      <strong>
                        {formatLakhs(rec.normalizedFinancials.revenue.normalizedValue)}
                      </strong>
                    </div>
                    <div>
                      <span className="k">Net Profit</span>
                      <strong>
                        {formatLakhs(rec.normalizedFinancials.profit.normalizedValue)}
                      </strong>
                    </div>
                  </>
                ) : eventSummary ? (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <span className="k">Details</span>
                    <span>{eventSummary}</span>
                  </div>
                ) : null}
              </div>

              {reviewLabel ? (
                <div style={{ marginTop: '0.5rem' }}>
                  <StatusBadge label={reviewLabel} tone="warning" />
                </div>
              ) : null}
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

      {selectedFiling ? (
        <div className="detail-panel">
          <div className="pill-row" style={{ justifyContent: 'space-between' }}>
            <strong>Filing Detail — {selectedFiling.originalFilingId}</strong>
            <StatusBadge
              label={getRecordStatusInfo(selectedFiling).label}
              tone={getRecordStatusInfo(selectedFiling).tone}
            />
          </div>
          <div className="detail-grid">
            <div className="detail-kv">
              <div className="k">Filing Type</div>
              <div>{selectedFiling.filingCategory ?? 'Not available'}</div>
            </div>
            <div className="detail-kv">
              <div className="k">Financial Year</div>
              <div className="mono">{selectedFiling.financialYear ?? '—'}</div>
            </div>
            <div className="detail-kv">
              <div className="k">Filing Date</div>
              <div>
                {selectedFiling.normalizedFiledDate
                  ? formatDisplayDate(selectedFiling.normalizedFiledDate)
                  : 'Event date not available'}
              </div>
            </div>
            <div className="detail-kv">
              <div className="k">Date as Filed</div>
              <div className="mono">{selectedFiling.originalFiledDate ?? 'Not available'}</div>
            </div>
          </div>

          {selectedFiling.recordType === 'financial' ? (
            <p style={{ margin: '0.65rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              <strong>Filing note:</strong>{' '}
              {sanitizeBusinessText(selectedFiling.revision.selectionReason)}
            </p>
          ) : renderEventSummary(selectedFiling) ? (
            <p style={{ margin: '0.65rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              <strong>Details:</strong> {renderEventSummary(selectedFiling)}
            </p>
          ) : null}

          <ExpandableDetails label="View complete filed record">
            <pre className="code-block mono">
              {JSON.stringify(selectedFiling.traceability.originalRecord, null, 2)}
            </pre>
          </ExpandableDetails>
        </div>
      ) : null}
    </>
  );
}

const MAX_SEARCH_LENGTH = 100;

export function FilingsPage() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchValidationError, setSearchValidationError] = useState<string | null>(null);
  const [financialYear, setFinancialYear] = useState('');
  const [filingType, setFilingType] = useState('');
  const [recordType, setRecordType] = useState('');
  const [revisionStatus, setRevisionStatus] = useState('');
  const [isPrimary, setIsPrimary] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed.length > MAX_SEARCH_LENGTH) {
      setSearchValidationError(`Search must be ${MAX_SEARCH_LENGTH} characters or fewer.`);
      return;
    }
    setSearchValidationError(null);
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const hasActiveFilters =
    financialYear !== '' ||
    filingType !== '' ||
    recordType !== '' ||
    revisionStatus !== '' ||
    isPrimary !== '';

  const state = useApiResource(
    () =>
      apiClient.getFilings({
        q: debouncedQuery || undefined,
        financialYear: financialYear || undefined,
        filingType: filingType || undefined,
        recordType: (recordType as 'financial' | 'non_financial') || undefined,
        revisionStatus: revisionStatus || undefined,
        isPrimary: isPrimary === '' ? undefined : isPrimary === 'true',
        page,
        limit: 10,
      }),
    [debouncedQuery, financialYear, filingType, recordType, revisionStatus, isPrimary, page],
  );

  const detailState = useApiResource(
    () => (selectedId ? apiClient.getFilingById(selectedId) : Promise.resolve(null)),
    [selectedId],
  );

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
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
        <div className="filter-field filter-field-search">
          <label htmlFor="f-search">Search Filing ID, Director, or Lender</label>
          <div className="search-input-wrap">
            <input
              id="f-search"
              type="search"
              maxLength={MAX_SEARCH_LENGTH}
              placeholder="e.g. s1081, S108, Meera, Farah, Sample Bank"
              value={searchInput}
              onChange={(e) => {
                const next = e.target.value;
                if (next.length > MAX_SEARCH_LENGTH) {
                  setSearchValidationError(
                    `Search must be ${MAX_SEARCH_LENGTH} characters or fewer.`,
                  );
                  setSearchInput(next.slice(0, MAX_SEARCH_LENGTH));
                } else {
                  setSearchValidationError(null);
                  setSearchInput(next);
                }
                setPage(1);
              }}
              aria-label="Search company filings"
              aria-describedby="f-search-hint"
            />
            {searchInput ? (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedQuery('');
                  setSearchValidationError(null);
                  setPage(1);
                }}
                aria-label="Clear search"
              >
                Clear
              </button>
            ) : null}
          </div>
          <span
            id="f-search-hint"
            className={`search-hint ${searchValidationError || searchInput.length >= 90 ? 'search-hint-warn' : ''}`}
          >
            {searchValidationError ??
              `Up to ${MAX_SEARCH_LENGTH} characters${searchInput.length > 0 ? ` (${searchInput.length}/${MAX_SEARCH_LENGTH})` : ''}`}
          </span>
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
            <option value="non_financial">Corporate event</option>
          </select>
        </div>
        <div className="filter-field">
          <label htmlFor="f-rev">Filing Status</label>
          <select
            id="f-rev"
            value={revisionStatus}
            onChange={(e) => {
              setRevisionStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            <option value="single">Filed</option>
            <option value="revised_primary">Revised filing</option>
            <option value="superseded_by_revision">Superseded</option>
          </select>
        </div>
        <div className="filter-field">
          <label htmlFor="f-pri">Primary Filings</label>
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
            <option value="false">Superseded / non-primary</option>
          </select>
        </div>
        <button type="button" className="btn" onClick={resetFilters}>
          Clear filters
        </button>
      </div>

      {state.loading ? (
        <LoadingState
          message={
            debouncedQuery ? 'Searching company records...' : 'Loading company filings...'
          }
        />
      ) : state.error ? (
        <ErrorState
          error={
            debouncedQuery
              ? new Error('Search is temporarily unavailable. Please try again.')
              : state.error
          }
          onRetry={state.reload}
        />
      ) : state.data ? (
        <FilingsTableView
          data={state.data}
          isSearching={debouncedQuery !== ''}
          hasActiveFilters={hasActiveFilters}
          selectedFiling={detailState.data}
          onSelectFiling={(id) => setSelectedId(id)}
          onPageChange={setPage}
        />
      ) : null}
    </section>
  );
}
