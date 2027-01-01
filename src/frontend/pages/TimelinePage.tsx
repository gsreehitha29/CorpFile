import { useState } from 'react';
import { DataQualityWarning } from '../components/DataQualityWarning.tsx';
import { ExpandableDetails } from '../components/ExpandableDetails.tsx';
import { EmptyState, ErrorState, LoadingState } from '../components/StatePanels.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useApiResource } from '../hooks/useApiResource.ts';
import { apiClient } from '../services/apiClient.ts';
import type { DashboardRoute, NormalizedFilingRecord } from '../types/frontend.types.ts';
import {
  formatDisplayDate,
  formatInrAmount,
  sanitizeBusinessText,
} from '../utils/businessCopy.ts';
import { formatLakhs, type BadgeTone } from '../utils/formatters.ts';

export type TimelineCategory =
  | 'all'
  | 'directors'
  | 'shareholders'
  | 'loans'
  | 'financial'
  | 'other';

export interface TimelineEvent {
  id: string;
  filingId: string;
  category: Exclude<TimelineCategory, 'all'>;
  categoryLabel: string;
  tone: BadgeTone;
  filedDate: string | null;
  financialYear: string | null;
  title: string;
  description: string;
  hasChronologyWarning: boolean;
  hasQualityWarning: boolean;
  warningText: string | null;
  rawRecord: Record<string, unknown>;
}

const TIMELINE_FILTERS: readonly { id: TimelineCategory; label: string }[] = [
  { id: 'all', label: 'All events' },
  { id: 'directors', label: 'Directors' },
  { id: 'shareholders', label: 'Shareholders' },
  { id: 'loans', label: 'Loans' },
  { id: 'financial', label: 'Financial filings' },
  { id: 'other', label: 'Other corporate events' },
];

/**
 * Derive strictly source-backed historical events from canonical corporate filings.
 * Never infers appointment dates, transaction dates, or missing director/shareholder records.
 */
export function buildCompanyTimeline(records: readonly NormalizedFilingRecord[]): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  for (const rec of records) {
    const filingId = rec.originalFilingId ?? 'Unknown';
    const form = rec.filingCategory ?? 'Filing';
    const filedDate = rec.normalizedFiledDate ?? rec.originalFiledDate ?? null;
    const raw = rec.traceability.originalRecord as Record<string, unknown>;

    if (rec.recordType === 'financial') {
      const isSuperseded = rec.revision.status === 'superseded_by_revision';
      const isRevised = rec.revision.status === 'revised_primary';
      const hasUnitIssue = rec.issueIds.some((id) => id === 'CF-011');
      const rev = formatLakhs(rec.normalizedFinancials.revenue.normalizedValue);
      const prof = formatLakhs(rec.normalizedFinancials.profit.normalizedValue);

      events.push({
        id: `tl-${filingId}-${rec.traceability.rawRecordIndex}`,
        filingId,
        category: 'financial',
        categoryLabel: 'Financial filing',
        tone: hasUnitIssue ? 'warning' : isSuperseded ? 'missing' : isRevised ? 'positive' : 'info',
        filedDate,
        financialYear: rec.financialYear,
        title: isRevised
          ? `Revised Annual Accounts (FY ${rec.financialYear ?? 'N/A'})`
          : isSuperseded
            ? `Original Annual Accounts — Superseded (FY ${rec.financialYear ?? 'N/A'})`
            : `Annual Accounts Filed (FY ${rec.financialYear ?? 'N/A'})`,
        description: `Reported revenue ${rev} and net profit ${prof}${
          rec.originalFinancialUnit ? ` (original unit: ${rec.originalFinancialUnit})` : ''
        }.`,
        hasChronologyWarning: false,
        hasQualityWarning: hasUnitIssue,
        warningText: hasUnitIssue
          ? 'This filing contains a reporting-unit inconsistency awaiting verification. Original reported values are shown without modification.'
          : isSuperseded
            ? 'Superseded by a later revised filing for the same financial year; retained for historical transparency.'
            : null,
        rawRecord: raw,
      });
      continue;
    }

    const ev = rec.eventDetails;
    const formLower = form.toLowerCase();

    if (formLower === 'incorporation') {
      const directors = Array.isArray(ev.directors) ? ev.directors.join(', ') : null;
      events.push({
        id: `tl-${filingId}-${rec.traceability.rawRecordIndex}`,
        filingId,
        category: 'other',
        categoryLabel: 'Incorporation',
        tone: 'positive',
        filedDate,
        financialYear: rec.financialYear,
        title: 'Company Incorporation Filing',
        description: `${directors ? `Initial directors listed: ${directors}. ` : ''}${
          ev.capital_inr !== undefined && ev.capital_inr !== null
            ? `Initial capital: ${formatInrAmount(ev.capital_inr)}.`
            : ''
        }`.trim(),
        hasChronologyWarning: false,
        hasQualityWarning: false,
        warningText: null,
        rawRecord: raw,
      });
      continue;
    }

    if (formLower === 'director joined' || formLower === 'director left') {
      const joined = formLower === 'director joined';
      events.push({
        id: `tl-${filingId}-${rec.traceability.rawRecordIndex}`,
        filingId,
        category: 'directors',
        categoryLabel: 'Directors',
        tone: joined ? 'positive' : 'warning',
        filedDate,
        financialYear: rec.financialYear,
        title: joined
          ? `Director Appointment Filing — ${ev.name ?? 'Name not specified'}`
          : `Director Resignation Filing — ${ev.name ?? 'Name not specified'}`,
        description: `Filing records ${ev.name ?? 'a director'} ${joined ? 'joining' : 'leaving'} the board. Date shown is the filing date, which may differ from the effective appointment or resignation date.`,
        hasChronologyWarning: false,
        hasQualityWarning: false,
        warningText: null,
        rawRecord: raw,
      });
      continue;
    }

    if (formLower === 'annual return') {
      events.push({
        id: `tl-${filingId}-${rec.traceability.rawRecordIndex}`,
        filingId,
        category: 'shareholders',
        categoryLabel: 'Shareholders',
        tone: 'info',
        filedDate,
        financialYear: rec.financialYear,
        title: `Annual Return Filed (FY ${rec.financialYear ?? 'N/A'})`,
        description:
          ev.shareholders !== undefined && ev.shareholders !== null
            ? `Reports ${ev.shareholders} shareholder(s) for FY ${rec.financialYear ?? 'N/A'}.`
            : 'Information not available in current filings.',
        hasChronologyWarning: false,
        hasQualityWarning: false,
        warningText: null,
        rawRecord: raw,
      });
      continue;
    }

    if (formLower === 'share allotment') {
      events.push({
        id: `tl-${filingId}-${rec.traceability.rawRecordIndex}`,
        filingId,
        category: 'shareholders',
        categoryLabel: 'Shareholders',
        tone: 'positive',
        filedDate,
        financialYear: rec.financialYear,
        title: 'Share Allotment Filing',
        description: `${
          ev.shares !== undefined && ev.shares !== null
            ? `${ev.shares.toLocaleString('en-IN')} shares allotted`
            : 'Shares allotted'
        }${
          ev.raised_inr !== undefined && ev.raised_inr !== null
            ? `, raising ${formatInrAmount(ev.raised_inr)}.`
            : '.'
        }`,
        hasChronologyWarning: false,
        hasQualityWarning: false,
        warningText: null,
        rawRecord: raw,
      });
      continue;
    }

    if (formLower === 'loan registered' || formLower === 'loan repaid') {
      const hasChronology = rec.issueIds.includes('CF-012');
      const isRepaid = formLower === 'loan repaid';
      events.push({
        id: `tl-${filingId}-${rec.traceability.rawRecordIndex}`,
        filingId,
        category: 'loans',
        categoryLabel: 'Loans',
        tone: hasChronology ? 'warning' : 'info',
        filedDate,
        financialYear: rec.financialYear,
        title: isRepaid ? 'Loan Repayment Filing' : 'Loan Registration Filing',
        description: `${ev.lender ? `Lender: ${ev.lender}. ` : ''}${
          ev.amount_inr !== undefined && ev.amount_inr !== null
            ? `Amount: ${formatInrAmount(ev.amount_inr)}.`
            : ''
        }`.trim(),
        hasChronologyWarning: hasChronology,
        hasQualityWarning: false,
        warningText: hasChronology
          ? 'Chronology requires verification: the loan repayment filing date (S1190, 30 Jun 2019) precedes the loan registration filing date (S1102, 20 Jan 2020). Filing dates may differ from actual transaction dates; this is a data-quality notice, not an allegation of misconduct.'
          : null,
        rawRecord: raw,
      });
      continue;
    }

    events.push({
      id: `tl-${filingId}-${rec.traceability.rawRecordIndex}`,
      filingId,
      category: 'other',
      categoryLabel: 'Corporate event',
      tone: 'neutral',
      filedDate,
      financialYear: rec.financialYear,
      title: sanitizeBusinessText(form),
      description: rec.note
        ? sanitizeBusinessText(rec.note)
        : 'Recorded from source filing.',
      hasChronologyWarning: false,
      hasQualityWarning: rec.issueIds.length > 0,
      warningText: null,
      rawRecord: raw,
    });
  }

  // Deterministic chronological order by filed date (missing dates placed last)
  return events.sort((a, b) => {
    const da = a.filedDate ?? '9999-99-99';
    const db = b.filedDate ?? '9999-99-99';
    if (da !== db) return da < db ? -1 : 1;
    return a.filingId.localeCompare(b.filingId);
  });
}

interface TimelineViewProps {
  records: readonly NormalizedFilingRecord[];
  onInspectFiling?: (filingId: string) => void;
}

export function TimelineView({ records, onInspectFiling }: TimelineViewProps) {
  const [filter, setFilter] = useState<TimelineCategory>('all');
  const allEvents = buildCompanyTimeline(records);
  const filtered =
    filter === 'all' ? allEvents : allEvents.filter((ev) => ev.category === filter);
  const hasChronologyAlert = allEvents.some((ev) => ev.hasChronologyWarning);

  return (
    <>
      <DataQualityWarning title="About Filing Dates & History" tone="info">
        Every event below comes directly from an available corporate filing. Dates shown are{' '}
        <strong>filing dates</strong>, which may differ from actual board, allotment, or
        transaction dates.
      </DataQualityWarning>

      {hasChronologyAlert ? (
        <DataQualityWarning title="Loan Chronology Requires Verification" tone="warning">
          Loan repayment filing <span className="mono">S1190</span> (30 Jun 2019) carries an
          earlier filing date than loan registration filing <span className="mono">S1102</span> (20
          Jan 2020) for the same lender and amount. Filing dates do not necessarily reflect actual
          transaction dates; this is noted for source-document review, not as proof of misconduct.
        </DataQualityWarning>
      ) : null}

      <section className="card">
        <div className="pill-row" style={{ marginBottom: '1.15rem' }} role="tablist" aria-label="Timeline category filters">
          {TIMELINE_FILTERS.map((tab) => {
            const count =
              tab.id === 'all'
                ? allEvents.length
                : allEvents.filter((e) => e.category === tab.id).length;
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`btn ${active ? 'btn-primary' : ''}`}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="Information not available in current filings"
            description="No source-backed records are available for this event category yet."
          />
        ) : (
          <ol className="timeline-list" aria-label="Company filing timeline">
            {filtered.map((ev) => (
              <li
                key={ev.id}
                className={`timeline-item ${ev.hasChronologyWarning || ev.hasQualityWarning ? 'timeline-item-warn' : ''}`}
              >
                <div className={`timeline-dot tone-${ev.tone}`} aria-hidden="true" />
                <div className="timeline-card">
                  <div className="timeline-meta">
                    <span className="mono timeline-date">
                      {ev.filedDate ? formatDisplayDate(ev.filedDate) : 'Event date not available'}
                    </span>
                    {ev.financialYear ? (
                      <span className="badge badge-neutral mono">FY {ev.financialYear}</span>
                    ) : null}
                    <StatusBadge label={ev.categoryLabel} tone={ev.tone} />
                    {onInspectFiling ? (
                      <button
                        type="button"
                        className="chip-btn"
                        onClick={() => onInspectFiling(ev.filingId)}
                      >
                        Source: {ev.filingId}
                      </button>
                    ) : (
                      <span className="badge badge-neutral mono">Source: {ev.filingId}</span>
                    )}
                  </div>

                  <h3 className="timeline-title">{ev.title}</h3>
                  <p className="timeline-desc">{ev.description}</p>

                  {ev.warningText ? (
                    <div className="timeline-warning">
                      <strong>Verification note:</strong> {ev.warningText}
                    </div>
                  ) : null}

                  <ExpandableDetails label="View source record details">
                    <pre className="code-block mono" style={{ marginTop: 0 }}>
                      {JSON.stringify(ev.rawRecord, null, 2)}
                    </pre>
                  </ExpandableDetails>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}

export function TimelinePage({ onNavigate }: { onNavigate?: (route: DashboardRoute) => void }) {
  const state = useApiResource(() => apiClient.getFilings({ limit: 100 }), []);

  if (state.loading) return <LoadingState message="Loading company timeline..." />;
  if (state.error || !state.data) {
    return (
      <ErrorState
        error={state.error ?? new Error('Unable to load company timeline.')}
        onRetry={state.reload}
      />
    );
  }

  return (
    <TimelineView
      records={state.data.items}
      onInspectFiling={onNavigate ? () => onNavigate('filings') : undefined}
    />
  );
}
