import { useTheme } from '../context/ThemeContext.tsx';
import { MoonIcon, SunIcon } from './Icons.tsx';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggleTheme}
      aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
      aria-pressed={!isDark}
      title={`Current theme: ${theme}. Click to switch to ${isDark ? 'light' : 'dark'} theme.`}
    >
      {isDark ? <SunIcon size={15} /> : <MoonIcon size={15} />}
      <span>{isDark ? 'Light' : 'Dark'}</span>
    </button>
  );
}
