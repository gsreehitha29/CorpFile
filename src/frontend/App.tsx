import { useEffect, useState } from 'react';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { ApplicationLayout } from './layouts/ApplicationLayout.tsx';
import { EvidencePage } from './pages/EvidencePage.tsx';
import { FilingsPage } from './pages/FilingsPage.tsx';
import { FinancialPerformancePage } from './pages/FinancialPerformancePage.tsx';
import { OverviewPage } from './pages/OverviewPage.tsx';
import { ReportPage } from './pages/ReportPage.tsx';
import { RiskAssessmentPage } from './pages/RiskAssessmentPage.tsx';
import { SystemHealthPage } from './pages/SystemHealthPage.tsx';
import { apiClient } from './services/apiClient.ts';
import type { DashboardRoute } from './types/frontend.types.ts';

const VALID_ROUTES = new Set<DashboardRoute>([
  'overview',
  'financial',
  'risk',
  'filings',
  'evidence',
  'report',
  'health',
]);

function readRouteFromHash(): DashboardRoute {
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as DashboardRoute;
  return VALID_ROUTES.has(raw) ? raw : 'overview';
}

export function App() {
  const [route, setRoute] = useState<DashboardRoute>(() => readRouteFromHash());
  const [companyMeta, setCompanyMeta] = useState<{
    companyName?: string;
    reportingPeriod?: string;
  }>({});

  useEffect(() => {
    const onHashChange = () => setRoute(readRouteFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    let active = true;
    apiClient
      .getCompany()
      .then((info) => {
        if (active) {
          setCompanyMeta({
            companyName: info.companyName,
            reportingPeriod: info.reportingPeriod,
          });
        }
      })
      .catch(() => {
        // Error states are surfaced directly inside each module page.
      });
    return () => {
      active = false;
    };
  }, []);

  const navigate = (next: DashboardRoute) => {
    window.location.hash = `#/${next}`;
    setRoute(next);
  };

  return (
    <ThemeProvider>
      <ApplicationLayout
        activeRoute={route}
        onNavigate={navigate}
        companyName={companyMeta.companyName}
        reportingPeriod={companyMeta.reportingPeriod}
      >
        {route === 'overview' && <OverviewPage onNavigate={navigate} />}
        {route === 'financial' && <FinancialPerformancePage />}
        {route === 'risk' && <RiskAssessmentPage />}
        {route === 'filings' && <FilingsPage />}
        {route === 'evidence' && <EvidencePage />}
        {route === 'report' && <ReportPage />}
        {route === 'health' && <SystemHealthPage />}
      </ApplicationLayout>
    </ThemeProvider>
  );
}
