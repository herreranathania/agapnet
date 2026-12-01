import { Menu } from 'lucide-react';
import { motion } from 'motion/react';
import { formatSyncTime } from '../utils/sheetParser';
import type { DashboardTab } from './Sidebar';

interface TopBarProps {
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  onOpenSidebar: () => void;
  lastSyncedAt: string;
  isConnected: boolean;
  syncError: string | null;
}

const TABS: { id: DashboardTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'evidences', label: 'Evidences' },
];

export function TopBar({
  activeTab,
  onSelectTab,
  onOpenSidebar,
  lastSyncedAt,
  isConnected,
  syncError,
}: TopBarProps) {
  const formattedTime = formatSyncTime(lastSyncedAt);

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-[4px] border-b border-[#DCE3D7]">
      <div className="max-w-[1200px] mx-auto px-3 sm:px-8 h-14 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Hamburger Toggle + Dashboard Brand */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="Open navigation menu"
            className="p-1.5 -ml-1 rounded-md text-[#163022] hover:bg-[#EDF2EA] active:scale-95 transition-all duration-200 cursor-pointer"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('overview')}
            className="text-sm sm:text-base font-bold tracking-tight text-[#163022] whitespace-nowrap shrink-0 hover:text-[#1B432C] active:scale-[0.98] transition-all duration-200 cursor-pointer"
          >
            Dashboard
          </button>
        </div>

        {/* Zone 2: Centered Overview & Evidences Tabs with gliding directional indicator */}
        <nav aria-label="Dashboard sections" className="flex items-center gap-5 sm:gap-10">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-4 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-200 active:scale-[0.98] cursor-pointer ${
                  isActive
                    ? 'text-[#163022] font-semibold'
                    : 'text-[#5A6B5E] hover:text-[#163022]'
                }`}
              >
                {tab.label}
                {isActive && (
                  <motion.span
                    layoutId="topbar-tab-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1F4A33]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Subtle live sync status indicator + NCR workspace label matching Figma */}
        <div className="flex items-center gap-3 shrink-0">
          <div
            className="inline-flex items-center gap-1.5 bg-[#EAE3C8]/80 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs text-[#4C493A] whitespace-nowrap shrink-0 transition-colors duration-300"
            aria-live="polite"
            title={syncError ?? `Live • Last synced at ${formattedTime}`}
          >
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors duration-300 ${
                isConnected ? 'bg-[#1F4A33]' : 'bg-amber-600'
              }`}
            />
            <span className="hidden md:inline tabular-nums">
              Live • Last synced at {formattedTime}
            </span>
            <span className="md:hidden">Live</span>
          </div>
          <span className="hidden lg:inline text-xs font-medium text-[#163022] whitespace-nowrap">
            NCR workspace
          </span>
        </div>
      </div>
    </header>
  );
}
