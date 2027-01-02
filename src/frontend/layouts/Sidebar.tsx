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
    title: 'Overview',
    subtitle: 'How the company is doing, and what to check before you rely on it.',
  },
  {
    id: 'financial',
    label: 'Financial Performance',
    title: 'Financial Performance',
    subtitle: 'Revenue, profit and margin for each year with filed accounts.',
  },
  {
    id: 'risk',
    label: 'Risk Assessment',
    title: 'Risk Assessment',
    subtitle: "How we rated six areas, based on the company's filings.",
  },
  {
    id: 'timeline',
    label: 'Company Timeline',
    title: 'Company Timeline',
    subtitle: 'Every filing in date order. Dates are when it was filed, not when it happened.',
  },
  {
    id: 'filings',
    label: 'Filings Explorer',
    title: 'Filings Explorer',
    subtitle: 'Search by filing ID, director, lender or type of filing.',
  },
  {
    id: 'evidence',
    label: 'Evidence Explorer',
    title: 'Evidence Explorer',
    subtitle: 'The filing behind every figure, and which figures we calculated.',
  },
  {
    id: 'report',
    label: 'Company Intelligence Report',
    title: 'Company Intelligence Report',
    subtitle: 'The full report in ten sections, also available as a PDF.',
  },
];

interface SidebarProps {
  activeRoute: DashboardRoute | null;
  onNavigate: (route: DashboardRoute) => void;
  companyName?: string;
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ activeRoute, onNavigate, companyName, open, onClose }: SidebarProps) {
  return (
    <>
      <div
        className={`sidebar-backdrop ${open ? 'open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="CorpFile navigation">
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
          <div className="sidebar-footer-title">{companyName ?? 'Loading company...'}</div>
          <div>Sample company with made-up figures. Shown as filed.</div>
        </div>
      </aside>
    </>
  );
}
