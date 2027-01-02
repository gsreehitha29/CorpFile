import { useEffect, useState, type ReactNode } from 'react';
import type { DashboardRoute } from '../types/frontend.types.ts';
import { DASHBOARD_NAV, Sidebar } from './Sidebar.tsx';
import { TopHeader } from './TopHeader.tsx';

interface ApplicationLayoutProps {
  activeRoute: DashboardRoute | null;
  onNavigate: (route: DashboardRoute) => void;
  companyName?: string;
  children: ReactNode;
}

export function ApplicationLayout({
  activeRoute,
  onNavigate,
  companyName,
  children,
}: ApplicationLayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const current = DASHBOARD_NAV.find((n) => n.id === activeRoute);
  const title = current?.title ?? (activeRoute === 'health' ? 'Service status' : 'Page not found');

  useEffect(() => {
    document.title = companyName ? `${title} · ${companyName}` : `${title} · CorpFile`;
  }, [title, companyName]);

  return (
    <div className="app-shell">
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={onNavigate}
        companyName={companyName}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      />

      <div className="main-area">
        <TopHeader companyName={companyName} onToggleMenu={() => setDrawerOpen((prev) => !prev)} />

        <main className="content">
          <div className="page-heading">
            <div>
              <h1 className="page-title">{title}</h1>
              {current ? <p className="page-subtitle">{current.subtitle}</p> : null}
            </div>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
