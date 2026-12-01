import { useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Mail, MapPin, Phone } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { SheetSyncPayload } from '../types/workbook';
import { getDistinctCities, isRegionalScope } from '../utils/sheetParser';

const SMOOTH_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export function AgapNetWhoWeAreLogo({ width = 460, height = 240 }: { width?: number; height?: number }) {
  return (
    <svg width="100%" height="100%" viewBox="0 0 460 240" style={{ maxWidth: width, maxHeight: height, borderRadius: '18px', display: 'block' }} fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="AgapNet Who We Are emblem">
      <rect width="460" height="240" rx="18" fill="#F3E7CE" />
      <path d="M0 172C120 140 340 140 460 172V240H0V172Z" fill="#CBD8C4" />
      <rect x="84" y="108" width="52" height="98" rx="26" fill="#7E9B88" />
      <rect x="324" y="108" width="52" height="98" rx="26" fill="#6D8C78" />
      <rect x="184" y="38" width="92" height="168" rx="46" fill="#1F422D" />
      <path d="M245 78C234 71 220 74 213 85C206 96 209 111 220 118C228 123 238 123 245 118" stroke="#F3E7CE" strokeWidth="4" strokeLinecap="round" />
      <line x1="230" y1="98" x2="256" y2="72" stroke="#A7C4B0" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="230" cy="98" r="5" fill="#F3E7CE" />
      <circle cx="256" cy="72" r="4" fill="#A7C4B0" />
      <circle cx="110" cy="74" r="9" fill="#B7C9B8" />
      <circle cx="350" cy="74" r="9" fill="#B7C9B8" />
    </svg>
  );
}


interface WelcomeViewProps {
  data: SheetSyncPayload;
  onOpenDashboard: () => void;
  onOpenSidebar: () => void;
}

const GUIDE_STEPS = [
  {
    step: 1,
    title: 'Open the side menu',
    description:
      'Tap the menu button to jump to the dashboard, FAQs, About us or Contact us.',
  },
  {
    step: 2,
    title: 'Filter by NCR city & ISP',
    description:
      'Select any National Capital Region city or provider to compare PLDT, Globe, and Converge reports.',
  },
  {
    step: 3,
    title: 'Review weekly trends',
    description:
      'Track daily service problem reports alongside the 3-day moving average line across the reporting window.',
  },
  {
    step: 4,
    title: 'Open narrative evidences',
    description:
      'Switch to the Evidences tab inside the dashboard to view or download city narrative PDF reports.',
  },
  {
    step: 5,
    title: 'Follow live automatic updates',
    description:
      'Connected workbook sheets sync silently every 30 seconds in the background with zero manual steps.',
  },
];

const FAQS = [
  {
    q: 'What is this website?',
    a: 'AgapNet tracks ISP service problem reports, active probing measurements, and verified narrative evidences across cities in the National Capital Region.',
  },
  {
    q: 'Is it free to use?',
    a: 'Yes. All regional dashboards, city comparisons, and narrative PDF evidences are openly accessible for public review and research.',
  },
  {
    q: 'How can I find a report?',
    a: 'Click Open the dashboard above or choose Dashboard from the side menu, then switch to the Evidences tab and filter by City and Month.',
  },
  {
    q: 'Who can I contact if something looks wrong?',
    a: 'Scroll to the Contact us section below to reach the research team by email or phone regarding any city record or verification note.',
  },
];

export function WelcomeView({ data, onOpenDashboard, onOpenSidebar }: WelcomeViewProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [stepDirection, setStepDirection] = useState(1);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const cityCount = getDistinctCities(data.tabs.Outputs).filter((c) => !isRegionalScope(c)).length;
  const totalReports = data.tabs.Outputs.length;
  const ispCount = data.ispsCovered.length;
  const currentStep = GUIDE_STEPS[stepIndex];

  const goToStep = (nextIndex: number, dir?: number) => {
    const resolvedDir = dir ?? (nextIndex >= stepIndex ? 1 : -1);
    setStepDirection(resolvedDir);
    setStepIndex((nextIndex + GUIDE_STEPS.length) % GUIDE_STEPS.length);
  };

  return (
    <div className="w-full">
      {/* Section 1: Hero & Mockup Preview matching First_page___Welcome */}
      <section className="bg-[#D4DFCD] pt-16 sm:pt-20 pb-16 sm:pb-20 px-4 sm:px-8">
        <div className="max-w-[960px] mx-auto text-center space-y-6">
          <div className="space-y-3 max-w-3xl mx-auto">
            <h1 className="text-3xl sm:text-[46px] font-extrabold tracking-tight text-[#163022] leading-[1.12]">
              Small steps, clearly tracked.
            </h1>
            <p className="text-sm sm:text-base text-[#3F5747] leading-relaxed max-w-lg mx-auto">
              Watch your progress grow, one data dot at a time. Explore the National
              Capital Region reports and the evidences behind them.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenDashboard}
              className="px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1B432C] hover:bg-[#143321] active:scale-[0.98] rounded-lg transition-all duration-200 cursor-pointer"
            >
              Open the dashboard
            </button>
            <a
              href="#about"
              className="px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#163022] bg-[#DCE5D5] border border-[#BAC9B1] hover:bg-[#E7EEE2] active:scale-[0.98] rounded-lg transition-all duration-200"
            >
              Learn who we are
            </a>
          </div>

          {/* Dashboard Preview Frame matching Figma illustration */}
          <div className="max-w-[680px] mx-auto mt-10 bg-white border border-[#C8D4BF] rounded-2xl overflow-hidden shadow-[0_12px_30px_rgba(22,48,34,0.06)] text-left">
            <div className="flex min-h-[250px]">
              {/* Mini dark green rail */}
              <div className="w-10 bg-[#1B432C] py-5 flex flex-col items-center gap-2.5 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-white/80" />
                <span className="w-1.5 h-1.5 rounded-full bg-white/40" />
                <span className="w-1.5 h-1.5 rounded-full bg-white/40" />
                <span className="w-1.5 h-1.5 rounded-full bg-white/40" />
              </div>

              {/* Preview body */}
              <div className="flex-1 p-5 sm:p-6 bg-[#F7F9F5] flex flex-col justify-between gap-4">
                <div className="space-y-1.5 max-w-[140px]">
                  <div className="h-2 rounded-full bg-[#1B432C] w-28" />
                  <div className="h-1.5 rounded-full bg-[#92A698] w-20" />
                </div>

                <div className="grid grid-cols-12 gap-4 items-stretch flex-1">
                  {/* Left: 3 Stat cards + 8 vertical bars */}
                  <div className="col-span-12 sm:col-span-8 flex flex-col justify-between gap-4">
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="bg-white border border-[#DCE3D7] rounded-lg p-3">
                        <div className="text-[10px] text-[#5A6B5E]">Cities</div>
                        <div className="text-lg font-bold tabular-nums text-[#163022] mt-0.5">
                          {cityCount}
                        </div>
                      </div>
                      <div className="bg-white border border-[#DCE3D7] rounded-lg p-3">
                        <div className="text-[10px] text-[#5A6B5E]">Reports</div>
                        <div className="text-lg font-bold tabular-nums text-[#163022] mt-0.5">
                          {totalReports}
                        </div>
                      </div>
                      <div className="bg-white border border-[#DCE3D7] rounded-lg p-3">
                        <div className="text-[10px] text-[#5A6B5E]">ISPs</div>
                        <div className="text-lg font-bold tabular-nums text-[#163022] mt-0.5">
                          {ispCount}
                        </div>
                      </div>
                    </div>

                    <div className="h-28 flex items-end gap-2 pt-2 border-b border-[#DCE3D7]/70 pb-0.5">
                      {[32, 48, 42, 66, 48, 86, 56, 78].map((h, i) => (
                        <div
                          key={i}
                          style={{ height: `${h}%` }}
                          className={`flex-1 rounded-t-sm ${
                            i % 2 === 0 ? 'bg-[#1B432C]' : 'bg-[#7F9888]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Right: Legend card */}
                  <div className="hidden sm:flex col-span-4 bg-white border border-[#DCE3D7] rounded-xl p-3.5 flex-col gap-2.5">
                    <div className="text-[10px] font-medium text-[#5A6B5E]">Legend</div>
                    <div className="h-1.5 rounded-full bg-[#688473] w-4/5" />
                    <div className="h-1.5 rounded-full bg-[#8FA798] w-full" />
                    <div className="h-1.5 rounded-full bg-[#8FA798] w-3/4" />
                    <div className="h-1.5 rounded-full bg-[#A8BAAD] w-11/12" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: How to Use Showcase matching Figma */}
      <section className="bg-[#E3E9DC] py-16 sm:py-20 px-4 sm:px-8">
        <div className="max-w-[960px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-10 items-center">
          {/* Interactive Dark Frame Carousel */}
          <div className="md:col-span-6 bg-[#1B432C] rounded-2xl p-2.5 shadow-[0_14px_32px_rgba(22,48,34,0.12)]">
            <div className="bg-[#C8D5BE] rounded-xl p-4 h-[238px] relative flex items-center justify-center overflow-hidden">
              <span className="absolute top-3 left-3 z-10 px-3 py-1 rounded-full bg-[#EFE6C8] text-[#163022] text-[11px] font-semibold shadow-2xs transition-all duration-200">
                Step {currentStep.step} of {GUIDE_STEPS.length}
              </span>

              {/* Miniature Mobile Preview with directional horizontal slide */}
              <AnimatePresence mode="wait" custom={stepDirection}>
                <motion.button
                  key={currentStep.step}
                  custom={stepDirection}
                  initial={{ opacity: 0, x: stepDirection * 28 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -stepDirection * 24 }}
                  transition={{ duration: 0.24, ease: SMOOTH_EASE }}
                  type="button"
                  onClick={stepIndex === 0 ? onOpenSidebar : onOpenDashboard}
                  aria-label={stepIndex === 0 ? 'Open side menu' : 'Open dashboard'}
                  className="w-[144px] bg-white rounded-xl shadow-md border border-[#1B432C]/15 overflow-hidden text-left hover:scale-[1.03] active:scale-[0.98] transition-transform duration-200 cursor-pointer"
                >
                  <div className="bg-[#1B432C] px-2.5 py-2 text-white flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded bg-[#EFE6C8] shrink-0" />
                    <div>
                      <div className="text-[7px] font-bold leading-none">AgapNet</div>
                      <div className="text-[5px] text-emerald-100/75 mt-0.5">
                        Small steps, clearly tracked
                      </div>
                    </div>
                  </div>

                  {stepIndex === 0 ? (
                    <div className="p-2 space-y-1.5">
                      {['Home', 'Dashboard', 'FAQs', 'About us', 'Contact us'].map((lbl, idx) => (
                        <div
                          key={lbl}
                          className={`px-2 py-1 rounded-md text-[7px] font-medium ${
                            idx === 0 ? 'bg-[#1B432C] text-white' : 'bg-[#F3F6F0] text-[#163022]'
                          }`}
                        >
                          {lbl}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-2.5 space-y-2">
                      <div className="text-[7px] font-semibold text-[#1B432C]">
                        {currentStep.title}
                      </div>
                      <div className="h-12 flex items-end gap-1 pt-1">
                        {[45, 70, 55, 85, 65, 92].map((h, i) => (
                          <div
                            key={i}
                            style={{ height: `${h}%` }}
                            className={`flex-1 rounded-t-xs ${
                              i % 2 === 0 ? 'bg-[#1B432C]' : 'bg-[#7F9888]'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="h-3 rounded bg-[#EFE6C8]" />
                    </div>
                  )}
                </motion.button>
              </AnimatePresence>
            </div>

            <div className="px-3.5 pt-4 pb-2.5 text-white flex items-end justify-between gap-4">
              <div className="space-y-3 flex-1 min-w-0 overflow-hidden">
                <AnimatePresence mode="wait" custom={stepDirection}>
                  <motion.div
                    key={currentStep.step}
                    custom={stepDirection}
                    initial={{ opacity: 0, x: stepDirection * 18 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -stepDirection * 16 }}
                    transition={{ duration: 0.22, ease: SMOOTH_EASE }}
                  >
                    <h3 className="text-sm font-bold leading-snug">{currentStep.title}</h3>
                    <p className="text-xs text-[#C7D7CB] mt-1 leading-relaxed">
                      {currentStep.description}
                    </p>
                  </motion.div>
                </AnimatePresence>

                <div className="flex items-center gap-1.5">
                  {GUIDE_STEPS.map((s, idx) => (
                    <button
                      key={s.step}
                      type="button"
                      aria-label={`Go to step ${s.step}`}
                      onClick={() => goToStep(idx)}
                      className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                        idx === stepIndex ? 'w-5 bg-[#EFE6C8]' : 'w-1.5 bg-white/35 hover:bg-white/60'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  aria-label="Previous step"
                  onClick={() => goToStep(stepIndex - 1, -1)}
                  className="w-8 h-8 rounded-full border border-white/25 hover:bg-white/15 active:scale-95 transition-all duration-200 flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Next step"
                  onClick={() => goToStep(stepIndex + 1, 1)}
                  className="w-8 h-8 rounded-full border border-white/25 hover:bg-white/15 active:scale-95 transition-all duration-200 flex items-center justify-center cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Explanation */}
          <div className="md:col-span-6 space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#163022] text-balance">
              This is how to use the website
            </h2>
            <p className="text-sm text-[#3F5747] leading-relaxed">
              Follow the steps on the left, from opening the menu to reading the evidence behind
              every report in the National Capital Region.
            </p>
          </div>
        </div>
      </section>

      {/* Section 3: Who We Are (#about) matching Figma */}
      <section id="about" className="bg-[#D1DEC8] py-16 sm:py-20 px-4 sm:px-8">
        <div className="max-w-[960px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-10 items-center">
          <div className="md:col-span-6 space-y-4">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#163022]">
              Who we are
            </h2>
            <p className="text-sm text-[#2E4838] leading-relaxed max-w-md">
              We built this to make tracking your progress simple and clear. A small team that
              cares about reports being understood by everyone, not just experts.
            </p>
            <a
              href="#contact"
              className="inline-block px-4 py-2 text-xs font-semibold text-[#163022] bg-[#DCE6D6] border border-[#BAC9B1] hover:bg-[#E7EFE2] rounded-lg transition-colors"
            >
              Talk to us
            </a>
          </div>

          <div className="md:col-span-6">
            <div className="bg-[#EFE6C8] rounded-2xl h-52 relative overflow-hidden border border-[#E2D6B2]">
              <AgapNetWhoWeAreLogo width={460} height={240} />
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: FAQs (#faqs) matching Figma */}
      <section id="faqs" className="bg-[#E5EBE0] py-16 sm:py-20 px-4 sm:px-8">
        <div className="max-w-[560px] mx-auto space-y-6">
          <div className="text-center space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#163022]">FAQs</h2>
            <p className="text-xs text-[#5A6B5E]">
              Quick answers before you dive into the dashboard.
            </p>
          </div>

          <div className="space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="bg-white border border-[#DCE3D7] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(22,48,34,0.03)]"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-3.5 flex items-center justify-between text-left text-xs sm:text-sm font-medium text-[#163022] hover:bg-[#F7F9F5] transition-colors duration-200 cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#5A6B5E] shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key="faq-body"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.24, ease: SMOOTH_EASE }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-4 pt-2.5 text-xs sm:text-sm text-[#3F5747] leading-relaxed border-t border-[#EFF3EC]">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 5: Contact Us (#contact) matching Figma */}
      <section id="contact" className="bg-[#D1DEC8] py-16 sm:py-20 px-4 sm:px-8">
        <div className="max-w-[960px] mx-auto space-y-6">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#163022]">
              Contact us
            </h2>
            <p className="text-xs sm:text-sm text-[#3F5747] mt-1">
              Send us a message or reach our NCR research team directly.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
            {/* Stylized Street Map Card matching Figma Contact map */}
            <div className="md:col-span-6 bg-[#E6ECE1] border border-[#C6D4BF] rounded-2xl min-h-[248px] relative overflow-hidden flex items-center justify-center">
              <svg
                viewBox="0 0 420 260"
                preserveAspectRatio="xMidYMid slice"
                aria-hidden="true"
                className="absolute inset-0 w-full h-full"
              >
                {/* Soft map blocks */}
                <rect x="26" y="42" width="110" height="72" rx="10" fill="#B9CCB4" opacity="0.65" />
                <rect x="266" y="138" width="118" height="82" rx="10" fill="#B9CCB4" opacity="0.65" />
                {/* Stylized white roads */}
                <line x1="-10" y1="110" x2="430" y2="178" stroke="#FFFFFF" strokeWidth="14" />
                <line x1="210" y1="-10" x2="220" y2="270" stroke="#FFFFFF" strokeWidth="14" />
                <line x1="90" y1="260" x2="420" y2="70" stroke="#FFFFFF" strokeWidth="10" opacity="0.7" />
              </svg>
              <div className="relative z-10 flex flex-col items-center">
                <div className="w-11 h-11 rounded-full bg-[#1B432C] text-white flex items-center justify-center shadow-md">
                  <MapPin className="w-5 h-5" aria-hidden="true" />
                </div>
              </div>
            </div>

            {/* 3 Deep Forest Green Contact Cards */}
            <div className="md:col-span-6 flex flex-col justify-between gap-3.5">
              <div className="bg-[#1B432C] text-white rounded-xl px-5 py-4 flex items-center gap-4 flex-1">
                <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4 text-[#EFE6C8]" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-[11px] text-[#B7C9BC]">Email</div>
                  <div className="text-sm font-semibold">agapnet.research@example.org</div>
                </div>
              </div>

              <div className="bg-[#1B432C] text-white rounded-xl px-5 py-4 flex items-center gap-4 flex-1">
                <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                  <Phone className="w-4 h-4 text-[#EFE6C8]" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-[11px] text-[#B7C9BC]">Phone</div>
                  <div className="text-sm font-semibold">+63 900 000 0000</div>
                </div>
              </div>

              <div className="bg-[#1B432C] text-white rounded-xl px-5 py-4 flex items-center gap-4 flex-1">
                <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4 text-[#EFE6C8]" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-[11px] text-[#B7C9BC]">Location</div>
                  <div className="text-sm font-semibold">National Capital Region, Metro Manila</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
