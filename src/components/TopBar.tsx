import { User } from 'firebase/auth';
import { LogOut, Cloud } from 'lucide-react';

export type AppSection = 'planner' | 'itinerary' | 'directory' | 'toolkit' | 'expenses';

interface TopBarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: 'planner', label: '探索規劃' },
  { id: 'itinerary', label: '行程路線' },
  { id: 'directory', label: '店家指南' },
  { id: 'toolkit', label: '旅途錦囊' },
  { id: 'expenses', label: '消費帳本' },
];

export function TopBar({
  activeSection,
  onNavigate,
  user,
  authLoading,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  return (
    <header className="no-print sticky top-0 z-40 bg-[#FBF8F3]/95 backdrop-blur-sm border-b border-[#E5DCCF]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('planner')}
          className="font-editorial text-xl font-semibold tracking-tight text-[#241B15] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#C45A20] transition-colors"
        >
          SolisVoyage 暖途行旅
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 ${
                  isActive
                    ? 'text-[#C45A20] border-[#C45A20]'
                    : 'text-[#6B584C] border-transparent hover:text-[#241B15] hover:border-[#D9CCBC]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={authLoading}
              title={`已同步帳號：${user.email || user.displayName || ''}`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#D9CCBC] bg-[#FFFEFA] text-xs font-medium text-[#241B15] hover:bg-[#F3EDE3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="max-w-[120px] truncate">{user.displayName || '雲端已同步'}</span>
              <LogOut className="w-3.5 h-3.5 text-[#6B584C]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C45A20] text-white text-xs font-medium hover:bg-[#A84916] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>雲端同步登入</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav className="md:hidden border-t border-[#EAE2D6] px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isActive
                  ? 'bg-[#C45A20] text-white'
                  : 'text-[#6B584C] hover:bg-[#F3EDE3]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
