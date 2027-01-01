import { NavIcon } from '../components/Icons.tsx';
import type { DashboardRoute } from '../types/frontend.types.ts';

export interface NavItem {
  id: DashboardRoute;
  label: string;
  title: string;
  subtitle: string;
}

export const DASHBOARD_NAV: readonly NavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    title: 'Company Intelligence Overview',
    subtitle: 'Immediate view of financial health, composite risk score, and headline KPIs.',
  },
  {
    id: 'financial',
    label: 'Financial Performance',
    title: 'Financial Performance',
    subtitle: 'Historical revenue, net profit, margins, YoY growth, and data-quality flags.',
  },
  {
    id: 'risk',
    label: 'Risk Assessment',
    title: 'Risk Assessment',
    subtitle: 'Six M3 risk categories, composite heuristic score, and warning indicators.',
  },
  {
    id: 'filings',
    label: 'Filings Explorer',
    title: 'Filings Explorer',
    subtitle: 'Searchable canonical filings preserving revision history and original dates.',
  },
  {
    id: 'evidence',
    label: 'Evidence Explorer',
    title: 'Evidence Explorer',
    subtitle: 'Filing-level traceability distinguishing source-reported vs M2-derived values.',
  },
  {
    id: 'report',
    label: 'Company Intelligence Report',
    title: 'Company Intelligence Report',
    subtitle: 'Concise findings first, with complete original M4 explanations expandable per section.',
  },
  {
    id: 'health',
    label: 'System Health',
    title: 'System & Data Health',
    subtitle: 'Live M5 API connectivity and validation status for M1–M4 source datasets.',
  },
];

interface SidebarProps {
  activeRoute: DashboardRoute;
  onNavigate: (route: DashboardRoute) => void;
  companyName?: string;
  open: boolean;
  onClose: () => void;
}

export function Sidebar({
  activeRoute,
  onNavigate,
  companyName,
  open,
  onClose,
}: SidebarProps) {
  return (
    <>
      <div
        className={`sidebar-backdrop ${open ? 'open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`sidebar ${open ? 'open' : ''}`}
        aria-label="CorpFile navigation"
      >
        <div className="brand">
          <div className="brand-title">
            <span className="brand-mark" aria-hidden="true">
              CF
            </span>
            <span>CorpFile</span>
          </div>
          <div className="brand-tagline">Beyond Filings. Into Insights.</div>
        </div>

        <div>
          <div className="nav-section-label">Intelligence Modules</div>
          <nav className="nav-list">
            {DASHBOARD_NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nav-btn ${activeRoute === item.id ? 'active' : ''}`}
                onClick={() => {
                  onNavigate(item.id);
                  onClose();
                }}
                aria-current={activeRoute === item.id ? 'page' : undefined}
              >
                <NavIcon route={item.id} size={17} />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div className="sidebar-footer-title">
            {companyName ?? 'Loading company...'}
          </div>
          <div>Read-only M5 API · Deterministic M1–M4 outputs · Zero frontend recalculation</div>
        </div>
      </aside>
    </>
  );
}
