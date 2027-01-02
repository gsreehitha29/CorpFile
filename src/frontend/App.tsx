import { useEffect, useState } from 'react';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { ApplicationLayout } from './layouts/ApplicationLayout.tsx';
import { EvidencePage } from './pages/EvidencePage.tsx';
import { FilingsPage } from './pages/FilingsPage.tsx';
import { FinancialPerformancePage } from './pages/FinancialPerformancePage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import { OverviewPage } from './pages/OverviewPage.tsx';
import { ReportPage } from './pages/ReportPage.tsx';
import { RiskAssessmentPage } from './pages/RiskAssessmentPage.tsx';
import { SystemHealthPage } from './pages/SystemHealthPage.tsx';
import { TimelinePage } from './pages/TimelinePage.tsx';
import { apiClient } from './services/client.ts';
import type { DashboardRoute } from './types/frontend.types.ts';
import { parseHash, type Location } from './utils/router.ts';

function renderPage({ route, path, query }: Location) {
  switch (route) {
    case 'overview':
      return <OverviewPage />;
    case 'financial':
      return <FinancialPerformancePage />;
    case 'risk':
      return <RiskAssessmentPage />;
    case 'timeline':
      return <TimelinePage />;
    case 'filings':
      return <FilingsPage key={query} initialSearch={query} />;
    case 'evidence':
      return <EvidencePage />;
    case 'report':
      return <ReportPage />;
    case 'health':
      return <SystemHealthPage />;
    case null:
      return <NotFoundPage path={path} />;
  }
}

export function App() {
  const [location, setLocation] = useState(() => parseHash(window.location.hash));
  const [companyName, setCompanyName] = useState<string>();

  useEffect(() => {
    const onHashChange = () => {
      setLocation(parseHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    apiClient.getCompany().then(
      (info) => setCompanyName(info.companyName),
      () => undefined, // Each page shows its own error.
    );
  }, []);

  const navigate = (next: DashboardRoute) => {
    window.location.hash = `#/${next}`;
  };

  return (
    <ThemeProvider>
      <ApplicationLayout
        activeRoute={location.route}
        onNavigate={navigate}
        companyName={companyName}
      >
        {renderPage(location)}
      </ApplicationLayout>
    </ThemeProvider>
  );
}
