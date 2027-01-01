import { BuildingIcon, MenuIcon } from '../components/Icons.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';

interface TopHeaderProps {
  companyName?: string;
  reportingPeriod?: string;
  onToggleMenu: () => void;
}

export function TopHeader({
  companyName,
  reportingPeriod,
  onToggleMenu,
}: TopHeaderProps) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onToggleMenu}
          aria-label="Toggle navigation menu"
        >
          <MenuIcon size={18} />
        </button>

        <div className="topbar-company-wrap">
          <div className="topbar-eyebrow">
            <BuildingIcon size={12} />
            <span>CorpFile Intelligence</span>
            {reportingPeriod ? <span>· {reportingPeriod}</span> : null}
          </div>
          <div className="topbar-company-name" data-testid="header-company-name">
            {companyName ?? 'Loading company profile...'}
          </div>
        </div>
      </div>

      <div className="topbar-right">
        <StatusBadge label="Live M5 API" tone="info" />
        <ThemeToggle />
      </div>
    </header>
  );
}
