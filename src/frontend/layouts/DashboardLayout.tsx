import { useState, type ReactNode } from 'react';
import type { DashboardRoute } from '../types/frontend.types.ts';

interface NavItem {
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
    subtitle: 'Headline financial position, health, risk classification, and reliability summary.',
  },
  {
    id: 'financial',
    label: 'Financial Performance',
    title: 'Financial Performance Analysis',
    subtitle: 'Historical revenue, net profit, margins, YoY growth, and data-quality flags.',
  },
  {
    id: 'risk',
    label: 'Risk Assessment',
    title: 'Financial Risk Assessment',
    subtitle: 'Six M3 risk categories, composite heuristic score, and warning indicators.',
  },
  {
    id: 'filings',
    label: 'Filings',
    title: 'Filing Explorer',
    subtitle: 'Searchable canonical filings preserving revision history and original dates.',
  },
  {
    id: 'evidence',
    label: 'Evidence',
    title: 'Evidence Explorer',
    subtitle: 'Filing-level traceability distinguishing source-reported vs M2-derived values.',
  },
  {
    id: 'report',
    label: 'Intelligence Report',
    title: 'Company Intelligence Report',
    subtitle: 'Complete explainable M4 report organized across all 10 structured sections.',
  },
  {
    id: 'health',
    label: 'System Health',
    title: 'System & Data Health',
    subtitle: 'Live M5 API connectivity and validation status for M1–M4 source datasets.',
  },
];

interface DashboardLayoutProps {
  activeRoute: DashboardRoute;
  onNavigate: (route: DashboardRoute) => void;
  companyName?: string;
  children: ReactNode;
}

export function DashboardLayout({
  activeRoute,
  onNavigate,
  companyName,
  children,
}: DashboardLayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const current = DASHBOARD_NAV.find((n) => n.id === activeRoute) ?? DASHBOARD_NAV[0];

  const handleSelect = (id: DashboardRoute) => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${drawerOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="brand">
          <div className="brand-title">
            <span className="brand-dot" aria-hidden="true" />
            CorpFile
          </div>
          <div className="brand-tagline">Beyond Filings. Into Insights.</div>
        </div>

        <nav className="nav-list">
          {DASHBOARD_NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-btn ${activeRoute === item.id ? 'active' : ''}`}
              onClick={() => handleSelect(item.id)}
              aria-current={activeRoute === item.id ? 'page' : undefined}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div style={{ color: '#e2e8f0', fontWeight: 600, marginBottom: '0.2rem' }}>
            {companyName ?? 'CorpFile Dataset'}
          </div>
          <div>Synthetic company · Read-only M5 API · Zero frontend recalculation</div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div>
            <h1 className="topbar-title">{current.title}</h1>
            <p className="topbar-subtitle">{current.subtitle}</p>
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setDrawerOpen((o) => !o)}
          >
            {drawerOpen ? 'Close' : 'Menu'}
          </button>
        </header>

        <main className="content">{children}</main>
      </div>
    </div>
  );
}
