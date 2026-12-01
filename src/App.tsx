import { useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { EvidencesView } from './components/EvidencesView';
import { OverviewView } from './components/OverviewView';
import { Sidebar, type AppPage, type DashboardTab } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { WelcomeView } from './components/WelcomeView';
import { useSheetSync } from './hooks/useSheetSync';

const SMOOTH_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function getInitialPage(): AppPage {
  if (typeof window !== 'undefined' && window.location.search.includes('autostart=1')) {
    return 'dashboard';
  }
  return 'home';
}

export default function App() {
  const { data, isConnected, lastSyncedAt, syncError } = useSheetSync();
  const [activePage, setActivePage] = useState<AppPage>(getInitialPage);
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [tabDirection, setTabDirection] = useState<number>(1);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [homeAnchor, setHomeAnchor] = useState<string | null>(null);

  useEffect(() => {
    if (activePage !== 'home' || !homeAnchor) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(homeAnchor);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [activePage, homeAnchor]);

  const handleSelectTab = (tab: DashboardTab) => {
    const order: Record<DashboardTab, number> = { overview: 0, evidences: 1 };
    setTabDirection(order[tab] >= order[activeTab] ? 1 : -1);
    setActivePage('dashboard');
    setActiveTab(tab);
    setHomeAnchor(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateHome = (anchor?: string) => {
    setActivePage('home');
    setHomeAnchor(anchor ?? null);
    if (!anchor) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#E5EBE1] text-[#163022] overflow-x-clip">
        {/* Homepage: Fixed Hamburger Button (no TopBar header) matching First_page___Welcome */}
        {activePage === 'home' ? (
          <motion.button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            transition={{ duration: 0.16, ease: SMOOTH_EASE }}
            className="fixed top-5 left-5 z-40 w-10 h-10 rounded-xl bg-white border border-[#D4DFCD] shadow-sm text-[#1B432C] flex items-center justify-center hover:bg-[#F5F8F3] transition-colors cursor-pointer"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </motion.button>
        ) : (
          <TopBar
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            onOpenSidebar={() => setSidebarOpen(true)}
            lastSyncedAt={lastSyncedAt}
            isConnected={isConnected}
            syncError={syncError}
          />
        )}

        <Sidebar
          isOpen={sidebarOpen}
          activePage={activePage}
          activeHomeAnchor={homeAnchor}
          onClose={() => setSidebarOpen(false)}
          onNavigateHome={handleNavigateHome}
          onNavigateDashboard={() => handleSelectTab('overview')}
        />

        <AnimatePresence mode="wait">
          {activePage === 'home' ? (
            <motion.div
              key="page-home"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              className="flex-1 flex flex-col w-full"
            >
              <main className="flex-1 w-full">
                <WelcomeView
                  data={data}
                  onOpenDashboard={() => handleSelectTab('overview')}
                  onOpenSidebar={() => setSidebarOpen(true)}
                />
              </main>

              <footer className="bg-[#1B432C] text-[#C7D7CB]">
                <div className="max-w-[960px] mx-auto px-4 sm:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                  <span>© 2026 AgapNet. All rights reserved.</span>
                  <span className="text-[#9DB6A5]">Terms · Privacy</span>
                </div>
              </footer>
            </motion.div>
          ) : (
            <motion.main
              key="page-dashboard"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: SMOOTH_EASE }}
              className="flex-1 max-w-[1160px] w-full mx-auto px-4 sm:px-8 py-8"
            >
              <AnimatePresence mode="wait" custom={tabDirection}>
                <motion.div
                  key={activeTab}
                  custom={tabDirection}
                  initial={{ opacity: 0, x: tabDirection * 22 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -tabDirection * 18 }}
                  transition={{ duration: 0.22, ease: SMOOTH_EASE }}
                >
                  {activeTab === 'overview' && <OverviewView data={data} />}
                  {activeTab === 'evidences' && <EvidencesView data={data} />}
                </motion.div>
              </AnimatePresence>
            </motion.main>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
