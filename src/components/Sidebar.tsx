import { useEffect } from 'react';
import { HelpCircle, Home, Info, LayoutGrid, Mail, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export type AppPage = 'home' | 'dashboard';
export type DashboardTab = 'overview' | 'evidences';

interface SidebarProps {
  isOpen: boolean;
  activePage: AppPage;
  activeHomeAnchor: string | null;
  onClose: () => void;
  onNavigateHome: (anchor?: string) => void;
  onNavigateDashboard: () => void;
}

const SMOOTH_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export function AgapNetSidebarMark({ size = 40 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: Math.round(size * 0.26), backgroundColor: '#F3E7CE', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <svg width={Math.round(size * 0.64)} height={Math.round(size * 0.64)} viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="AgapNet sidebar logo">
        <path d="M19.5 6.5C14.8 4.8 9.2 6.8 6.8 11.4C4.4 16 6.1 21.7 10.6 24.3" stroke="#1F422D" strokeWidth="2.3" strokeLinecap="round" />
        <path d="M18.2 10.2C15.5 9.2 12.3 10.4 10.9 13C9.5 15.6 10.5 18.8 13.1 20.3" stroke="#4E7A5E" strokeWidth="1.9" strokeLinecap="round" />
        <path d="M15.5 15.5L22.5 8.5" stroke="#1F422D" strokeWidth="2.1" strokeLinecap="round" />
        <circle cx="15.5" cy="15.5" r="2.5" fill="#1F422D" />
        <circle cx="22.5" cy="8.5" r="2" fill="#4E7A5E" />
      </svg>
    </div>
  );
}


export function Sidebar({
  isOpen,
  activePage,
  activeHomeAnchor,
  onClose,
  onNavigateHome,
  onNavigateDashboard,
}: SidebarProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const items = [
    {
      id: 'home',
      label: 'Home',
      subtitle: 'Welcome page',
      Icon: Home,
      isActive: activePage === 'home' && !activeHomeAnchor,
      onClick: () => {
        onNavigateHome();
        onClose();
      },
    },
    {
      id: 'dashboard',
      label: 'Dashboard',
      subtitle: 'Overview and evidences',
      Icon: LayoutGrid,
      isActive: activePage === 'dashboard',
      onClick: () => {
        onNavigateDashboard();
        onClose();
      },
    },
    {
      id: 'faqs',
      label: 'FAQs',
      subtitle: 'Common questions',
      Icon: HelpCircle,
      isActive: activePage === 'home' && activeHomeAnchor === 'faqs',
      onClick: () => {
        onNavigateHome('faqs');
        onClose();
      },
    },
    {
      id: 'about',
      label: 'About us',
      subtitle: 'Who we are',
      Icon: Info,
      isActive: activePage === 'home' && activeHomeAnchor === 'about',
      onClick: () => {
        onNavigateHome('about');
        onClose();
      },
    },
    {
      id: 'contact',
      label: 'Contact us',
      subtitle: 'Get in touch',
      Icon: Mail,
      isActive: activePage === 'home' && activeHomeAnchor === 'contact',
      onClick: () => {
        onNavigateHome('contact');
        onClose();
      },
    },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="sidebar-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: SMOOTH_EASE }}
          className="fixed inset-0 z-50 flex bg-[#14281D]/35 backdrop-blur-[1.5px]"
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation drawer"
          onClick={onClose}
        >
          <motion.aside
            key="sidebar-drawer"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: 0.3, ease: SMOOTH_EASE }}
            className="w-[312px] max-w-[86vw] h-full bg-white flex flex-col justify-between shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              {/* Deep Forest Green Header + Layered Sage Wave matching Figma Sidebar */}
              <div className="bg-[#1F4A33] text-white px-5 pt-6 pb-11 relative overflow-hidden">
                <div className="flex items-start justify-between gap-3 relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#EFE6C8] text-[#1F4A33] flex items-center justify-center shrink-0 shadow-xs">
                      <AgapNetSidebarMark size={44} />
                    </div>
                    <div>
                      <div className="text-[17px] font-bold tracking-tight leading-tight">AgapNet</div>
                      <div className="text-xs text-[#C7D7CB] mt-0.5">
                        Small steps, clearly tracked
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close navigation menu"
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-all duration-200 active:scale-95 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <svg
                  viewBox="0 0 320 44"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 w-full h-9"
                >
                  <path
                    d="M0,30 C68,6 140,36 228,18 C272,9 302,4 320,2 L320,44 L0,44 Z"
                    fill="#52745E"
                  />
                  <path
                    d="M0,36 C78,12 152,38 238,23 C280,15 304,12 320,10 L320,44 L0,44 Z"
                    fill="#96AF9E"
                  />
                  <path
                    d="M0,38 C95,18 175,42 320,20 L320,44 L0,44 Z"
                    fill="#FFFFFF"
                  />
                </svg>
              </div>

              {/* Navigation Items */}
              <nav aria-label="Sidebar links" className="px-4 py-5 space-y-2">
                {items.map(({ id, label, subtitle, Icon, isActive, onClick }) => (
                  <motion.button
                    key={id}
                    type="button"
                    onClick={onClick}
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.985 }}
                    transition={{ duration: 0.16, ease: SMOOTH_EASE }}
                    className={`relative w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-left transition-colors duration-200 cursor-pointer ${
                      isActive
                        ? 'bg-[#1F4A33] text-white shadow-xs'
                        : 'text-[#163022] hover:bg-[#EEF3EB]'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors duration-200 ${
                        isActive
                          ? 'bg-white/15 text-white'
                          : 'bg-[#DCE7D8] text-[#1F4A33]'
                      }`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold leading-tight">{label}</span>
                      <span
                        className={`block text-xs mt-0.5 ${
                          isActive ? 'text-[#C7D7CB]' : 'text-[#5A6B5E]'
                        }`}
                      >
                        {subtitle}
                      </span>
                    </span>
                  </motion.button>
                ))}
              </nav>
            </div>

            {/* Bottom Forest Green Footer */}
            <div className="bg-[#1F4A33] text-[#C7D7CB] px-5 py-4 text-xs space-y-1">
              <div>© 2026 AgapNet. All rights reserved.</div>
              <div className="text-[#9DB6A5]">Terms · Privacy</div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
