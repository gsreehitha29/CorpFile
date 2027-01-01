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
    subtitle: 'Headline financial position, risk assessment, and reporting reliability at a glance.',
  },
  {
    id: 'financial',
    label: 'Financial Performance',
    title: 'Financial Performance',
    subtitle: 'Historical revenue, net profit, margins, and year-on-year comparison reliability.',
  },
  {
    id: 'risk',
    label: 'Risk Assessment',
    title: 'Financial Risk Assessment',
    subtitle: 'Qualitative risk ratings, overall composite score, and observable warning indicators.',
  },
  {
    id: 'timeline',
    label: 'Company Timeline',
    title: 'Company Timeline',
    subtitle: 'Historical milestones extracted directly from corporate filings, with source references.',
  },
  {
    id: 'filings',
    label: 'Filings Explorer',
    title: 'Filings Explorer',
    subtitle: 'Search filings by filing ID, director name, lender, or event type.',
  },
  {
    id: 'evidence',
    label: 'Evidence Explorer',
    title: 'Evidence Explorer',
    subtitle: 'Trace figures back to reported filings and clearly see calculated metrics.',
  },
  {
    id: 'report',
    label: 'Company Intelligence Report',
    title: 'Company Intelligence Report',
    subtitle: 'Executive summary with expandable explanations and downloadable PDF report.',
  },
  {
    id: 'health',
    label: 'System Health',
    title: 'Data & Service Status',
    subtitle: 'Availability and readiness check for company filing records and reports.',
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
          <div className="nav-section-label">Company Intelligence</div>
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
          <div>Source-backed corporate filing history · Figures presented as reported</div>
        </div>
      </aside>
    </>
  );
}
