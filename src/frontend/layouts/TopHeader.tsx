import { BuildingIcon, MenuIcon } from '../components/Icons.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';

interface TopHeaderProps {
  companyName?: string;
  onToggleMenu: () => void;
}

export function TopHeader({ companyName, onToggleMenu }: TopHeaderProps) {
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
            <span>Company</span>
          </div>
          <div className="topbar-company-name" data-testid="header-company-name">
            {companyName ?? 'Loading...'}
          </div>
        </div>
      </div>

      <div className="topbar-right">
        <ThemeToggle />
      </div>
    </header>
  );
}
