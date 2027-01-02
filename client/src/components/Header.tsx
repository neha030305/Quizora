import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BarChart3, Bookmark, KeyRound, Moon, Sun, Trophy } from 'lucide-react';
import { useBranding } from '../lib/branding';

export function Header() {
  const { pathname } = useLocation();
  const isQuiz = pathname.startsWith('/quiz');
  const { branding } = useBranding();
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('compworld_theme', next ? 'dark' : 'light');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          to="/"
          className="group flex items-center gap-2.5 text-slate-900 transition hover:opacity-90"
        >
          {branding.logoUrl ? (
            <img
              src={branding.logoUrl}
              alt={branding.appName}
              className="h-10 w-10 rounded-xl bg-white object-cover shadow-md ring-1 ring-slate-200/70 transition group-hover:scale-105"
            />
          ) : (
            <span className="brand-gradient flex h-10 w-10 items-center justify-center rounded-xl shadow-md transition group-hover:scale-105">
              <Trophy className="h-5 w-5" />
            </span>
          )}
          <div className="leading-tight">
            <div className="text-lg font-extrabold tracking-tight">{branding.appName}</div>
            {branding.tagline && (
              <div className="text-[11px] font-medium text-slate-500">{branding.tagline}</div>
            )}
          </div>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2.5">
          {!isQuiz && (
            <>
              <Link
                to="/mistakes"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-100 sm:px-3 sm:text-sm"
                title="My Mistakes & Bookmarks"
              >
                <Bookmark className="h-4 w-4 text-amber-500" />
                <span className="hidden md:inline">Mistakes</span>
              </Link>
              <Link
                to="/history"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 sm:px-3 sm:text-sm"
              >
                <BarChart3 className="h-4 w-4 text-emerald-500" />
                <span className="hidden sm:inline">Progress</span>
              </Link>
              <Link
                to="/join"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 sm:px-3 sm:text-sm"
              >
                <KeyRound className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                <span className="hidden sm:inline">Join</span>
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
          >
            {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
        </nav>
      </div>
    </header>
  );
}
