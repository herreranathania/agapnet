import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { IspName, OutputRecord, SheetSyncPayload } from '../types/workbook';
import {
  computeCityBreakdown,
  computeIspBreakdown,
  computeTimelineSeries,
  filterOutputs,
  getDistinctCities,
  isRegionalScope,
  type TimelinePoint,
} from '../utils/sheetParser';
import { NcrMapSvg } from './NcrMapSvg';

const SMOOTH_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface OverviewViewProps {
  data: SheetSyncPayload;
}

type DateWindow = 'all6m' | '30d' | '7d';

const ISP_OPTIONS: ('All' | IspName)[] = ['All', 'PLDT', 'Globe', 'Converge'];

function niceAxisMax(rawMax: number): number {
  if (rawMax <= 5) return 5;
  if (rawMax <= 10) return 10;
  if (rawMax <= 25) return 25;
  if (rawMax <= 50) return 50;
  if (rawMax <= 100) return 100;
  return Math.ceil(rawMax / 25) * 25;
}

function getDateCutoff(outputs: OutputRecord[], windowKey: DateWindow): string | null {
  if (windowKey === 'all') return null;
  if (windowKey === 'all6m') return '2026-05-11';
  const dates = outputs
    .map((o) => o.datePht)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort((a, b) => a.localeCompare(b));
  const latest = dates[dates.length - 1];
  if (!latest) return null;
  const parsed = new Date(`${latest}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  const daysBack = windowKey === '7d' ? 6 : 29;
  parsed.setUTCDate(parsed.getUTCDate() - daysBack);
  return parsed.toISOString().slice(0, 10);
}

export function OverviewView({ data }: OverviewViewProps) {
  const [selectedCity, setSelectedCity] = useState<string>('All');
  const [selectedIsp, setSelectedIsp] = useState<'All' | IspName>('All');
  const [dateWindow, setDateWindow] = useState<DateWindow>('all6m');

  const allOutputs = data.tabs.Outputs;
  const distinctCities = useMemo(
    () => getDistinctCities(allOutputs).filter((c) => !isRegionalScope(c)),
    [allOutputs],
  );

  const windowCutoff = useMemo(
    () => getDateCutoff(allOutputs, dateWindow),
    [allOutputs, dateWindow],
  );

  const windowScopedOutputs = useMemo(() => {
    if (!windowCutoff) return allOutputs;
    return allOutputs.filter((r) => !r.datePht || r.datePht >= windowCutoff);
  }, [allOutputs, windowCutoff]);

  const filteredOutputs = useMemo(
    () =>
      filterOutputs(windowScopedOutputs, {
        search: '',
        isp: selectedIsp,
        severity: 'All',
        city: selectedCity,
      }),
    [windowScopedOutputs, selectedIsp, selectedCity],
  );

  const cityBreakdown = useMemo(
    () => computeCityBreakdown(filteredOutputs.filter((r) => !isRegionalScope(r.city))),
    [filteredOutputs],
  );
  const allCityBreakdown = useMemo(
    () => computeCityBreakdown(windowScopedOutputs.filter((r) => !isRegionalScope(r.city))),
    [windowScopedOutputs],
  );
  const ispBreakdown = useMemo(() => computeIspBreakdown(filteredOutputs), [filteredOutputs]);
  const timelineSeries = useMemo(() => computeTimelineSeries(filteredOutputs), [filteredOutputs]);

  const isFiltered = selectedCity !== 'All' || selectedIsp !== 'All' || dateWindow !== 'all6m';
  const isCityOnlyState = selectedCity !== 'All' && selectedIsp === 'All';
  const isCityAndIspState = selectedCity !== 'All' && selectedIsp !== 'All';

  const topCity = cityBreakdown[0];
  const topIsp = ispBreakdown[0];
  const peakPoint = timelineSeries.reduce<TimelinePoint | null>(
    (best, cur) => (!best || cur.count > best.count ? cur : best),
    null,
  );

  const windowLabel =
    dateWindow === '7d'
      ? 'Last 7 days'
      : dateWindow === '30d'
      ? 'Last 30 days'
      : 'Last 6 months';

  // Live Verification / IODA / Cluster metrics from synced sheets for Summaries
  const matchingIds = useMemo(
    () => new Set(filteredOutputs.map((r) => r.eventId)),
    [filteredOutputs],
  );
  const verifiedMatches = useMemo(
    () =>
      data.tabs.Source_Verification.filter(
        (v) =>
          matchingIds.has(v.eventId) &&
          (v.supportOutcome === 'Project-rule supported' ||
            v.supportOutcome === 'Documented report' ||
            v.supportOutcome === 'Documented probe event'),
      ).length,
    [data.tabs.Source_Verification, matchingIds],
  );
  const iodaCriticalOrMajor = useMemo(
    () =>
      data.tabs.IODA_Calculations.filter(
        (i) =>
          matchingIds.has(i.eventId) &&
          (i.severityBand === 'Critical' || i.severityBand === 'Major'),
      ).length,
    [data.tabs.IODA_Calculations, matchingIds],
  );
  const clusterCandidateCount = useMemo(
    () => filteredOutputs.filter((r) => r.clusterFlag === 'Review Candidate' || r.prior7dCount >= 3).length,
    [filteredOutputs],
  );

  const handleReset = () => {
    setSelectedCity('All');
    setSelectedIsp('All');
    setDateWindow('all6m');
  };

  return (
    <div className="space-y-6">
      {/* Page Header matching all 3 Figma NCR Overview PDFs */}
      <section className="flex flex-col md:flex-row md:items-start justify-between gap-4 pt-1">
        <div>
          {isCityOnlyState || isCityAndIspState ? (
            <>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#1B432C] uppercase">
                NATIONAL CAPITAL REGION
              </h1>
              <p className="text-xs text-[#5A6B5E] mt-1">
                {isCityAndIspState
                  ? `Reports overview / ${selectedCity}`
                  : `Reports overview / ${selectedCity} · All ISPs`}
              </p>
            </>
          ) : (
            <>
              <div className="text-[11px] font-semibold tracking-wider uppercase text-[#5A6B5E]">
                REGIONAL OVERVIEW
              </div>
              <div className="flex flex-wrap items-baseline gap-3 mt-1">
                <h1 className="text-2xl sm:text-[32px] font-extrabold tracking-tight text-[#1B432C] leading-tight">
                  National Capital Region
                </h1>
                <p className="text-xs sm:text-sm text-[#5A6B5E]">
                  A clear view of your cities and ISPs across the reporting window.
                </p>
              </div>
            </>
          )}
        </div>

        <div className="self-start shrink-0">
          <label htmlFor="overview-window-select" className="sr-only">
            Reporting period
          </label>
          <select
            id="overview-window-select"
            value={dateWindow}
            onChange={(e) => setDateWindow(e.target.value as DateWindow)}
            className="bg-white border border-[#DCE3D7] rounded-lg px-3.5 py-2 text-xs font-medium text-[#163022] shadow-[0_1px_2px_rgba(22,48,34,0.03)] focus:outline-none focus:border-[#1B432C] cursor-pointer"
          >
            <option value="all6m">2026-11-06 PHT to Last 6 months</option>
            <option value="30d">Last 30 days</option>
            <option value="7d">Last 7 days</option>
          </select>
          {(isCityOnlyState || isCityAndIspState) && (
            <div className="text-[10px] text-[#6F7E73] mt-1 text-right">
              Reporting period
            </div>
          )}
        </div>
      </section>

      {/* Filter Row matching Figma (City, ISP, Reset) */}
      <section aria-label="Dashboard filters" className="flex flex-wrap items-end gap-4">
        <div className="min-w-[200px]">
          <label
            htmlFor="overview-city-select"
            className="block text-[11px] font-medium text-[#5A6B5E] mb-1.5"
          >
            City
          </label>
          <select
            id="overview-city-select"
            value={selectedCity}
            onChange={(e) => setSelectedCity(e.target.value)}
            className="w-full px-3.5 py-2.5 text-xs font-medium bg-white border border-[#DCE3D7] rounded-lg text-[#163022] shadow-[0_1px_2px_rgba(22,48,34,0.03)] focus:outline-none focus:border-[#1B432C] cursor-pointer"
          >
            <option value="All">All cities</option>
            {distinctCities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-[200px]">
          <label
            htmlFor="overview-isp-select"
            className="block text-[11px] font-medium text-[#5A6B5E] mb-1.5"
          >
            {isCityOnlyState || isCityAndIspState ? 'ISP' : 'Internet Service Provider'}
          </label>
          <select
            id="overview-isp-select"
            value={selectedIsp}
            onChange={(e) => setSelectedIsp(e.target.value as 'All' | IspName)}
            className="w-full px-3.5 py-2.5 text-xs font-medium bg-white border border-[#DCE3D7] rounded-lg text-[#163022] shadow-[0_1px_2px_rgba(22,48,34,0.03)] focus:outline-none focus:border-[#1B432C] cursor-pointer"
          >
            {ISP_OPTIONS.map((isp) => (
              <option key={isp} value={isp}>
                {isp === 'All' ? 'All ISP' : isp}
              </option>
            ))}
          </select>
        </div>

        {(!isCityOnlyState || isFiltered) && (
          <button
            type="button"
            onClick={handleReset}
            disabled={!isFiltered}
            className={`px-3 py-2.5 text-xs font-semibold transition-all duration-200 active:scale-95 ${
              isFiltered
                ? 'text-[#1B432C] hover:underline cursor-pointer'
                : 'text-[#6D7D72] cursor-default'
            }`}
          >
            Reset
          </button>
        )}
      </section>

      <AnimatePresence mode="wait">
        {/* STATE 1: Regional Overview (All cities + All ISP, matching NCR_default_dashboard.pdf) */}
        {!isCityOnlyState && !isCityAndIspState && (
          <motion.div
            key="overview-regional"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: SMOOTH_EASE }}
            className="space-y-6"
          >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left 7 cols: Vertical City Bar Chart + Horizontal ISP Bar Chart */}
            <div className="lg:col-span-7 flex flex-col gap-5">
              <section className="bg-white border border-[#DCE3D7] rounded-2xl p-6 shadow-[0_1px_2px_rgba(22,48,34,0.03)]">
                <div>
                  <h2 className="text-[15px] font-bold text-[#163022]">
                    Service Problem Reports in NCR Cities
                  </h2>
                  <p className="text-xs text-[#6B7A6F] mt-0.5">
                    Total service problem reports per city · {windowLabel}
                  </p>
                </div>

                <CityVerticalBarChart
                  items={cityBreakdown.slice(0, 5)}
                  selectedCity={selectedCity}
                  onSelectCity={setSelectedCity}
                />
              </section>

              <section className="bg-white border border-[#DCE3D7] rounded-2xl p-6 shadow-[0_1px_2px_rgba(22,48,34,0.03)] flex-1 flex flex-col">
                <div>
                  <h2 className="text-[15px] font-bold text-[#163022]">ISP</h2>
                  <p className="text-xs text-[#6B7A6F] mt-0.5">
                    Total service problem reports per ISP · {windowLabel}
                  </p>
                </div>

                <IspHorizontalBarChart
                  items={ispBreakdown}
                  selectedIsp={selectedIsp}
                  onSelectIsp={(isp) => setSelectedIsp(selectedIsp === isp ? 'All' : isp)}
                />
              </section>
            </div>

            {/* Right 5 cols: NCR Map + CITY | REPORTS | SHARE table */}
            <section className="lg:col-span-5 bg-white border border-[#DCE3D7] rounded-2xl p-6 shadow-[0_1px_2px_rgba(22,48,34,0.03)] flex flex-col justify-between">
              <div className="space-y-4">
                <div>
                  <h2 className="text-[15px] font-bold text-[#163022]">NCR Map</h2>
                  <p className="text-xs text-[#6B7A6F] mt-0.5">
                    Total service problem reports per city · {windowLabel}
                  </p>
                </div>

                <NcrMapSvg
                  cityBreakdown={allCityBreakdown}
                  selectedCity={selectedCity}
                  onSelectCity={setSelectedCity}
                />

                <div className="overflow-x-auto pt-1">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8DF] text-[10px] font-semibold tracking-wider text-[#6B7A6F] uppercase">
                        <th className="py-2 pr-2">City</th>
                        <th className="py-2 px-2 text-right">Reports</th>
                        <th className="py-2 pl-2 text-right">Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F4EE]">
                      {cityBreakdown.slice(0, 5).map((row, idx) => {
                        const swatchColors = ['#1B432C', '#4E725C', '#82A08E', '#B5C7B6', '#DCE3DB'];
                        return (
                          <tr
                            key={row.city}
                            onClick={() => setSelectedCity(selectedCity === row.city ? 'All' : row.city)}
                            className="hover:bg-[#F6F9F4] cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 pr-2 font-medium text-[#163022] flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: swatchColors[idx] ?? '#DCE3DB' }}
                                aria-hidden="true"
                              />
                              <span className="truncate">{row.city}</span>
                            </td>
                            <td className="py-2.5 px-2 text-right tabular-nums font-bold text-[#163022]">
                              {row.total}
                            </td>
                            <td className="py-2.5 pl-2 text-right tabular-nums text-[#6B7A6F]">
                              {row.sharePct}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="pt-3 mt-4 border-t border-[#F0F4EE] text-[10px] text-[#7A887E] leading-relaxed">
                Other NCR areas are shown without report data. Boundaries: geoBoundaries / NAMRIA,
                PSA, OCHA · CC BY 3.0 IGO
              </div>
            </section>
          </div>

          {/* Weekly Reports full-width card matching NCR_default_dashboard.pdf */}
          <section className="bg-white border border-[#DCE3D7] rounded-2xl p-6 shadow-[0_1px_2px_rgba(22,48,34,0.03)] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-[15px] font-bold text-[#163022]">Weekly Reports</h2>
                <p className="text-xs text-[#6B7A6F] mt-0.5">
                  Total service problem reports received per day in NCR
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[#163022]">
                  {filteredOutputs.length}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[#DCE7D5] text-[#1B432C] text-[11px] font-semibold tabular-nums">
                  {clusterCandidateCount} cluster flagged
                </span>
              </div>
            </div>

            <WeeklyLineChart points={timelineSeries} showMovingAverage={false} />
          </section>

          {/* Summaries Warm Parchment Card matching NCR_default_dashboard.pdf */}
          <section
            aria-label="Key summaries"
            className="bg-[#EFE6C8] border border-[#E2D6B2] rounded-2xl p-6 space-y-4"
          >
            <div className="pb-3 border-b border-[#DFD2AE]">
              <h2 className="text-[15px] font-bold text-[#163022]">Summaries</h2>
              <p className="text-xs text-[#5E5B48] mt-0.5">Key takeaways for {windowLabel}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs">
              <div>
                <div className="text-[10px] font-semibold tracking-wider uppercase text-[#6D6853]">
                  MOST REPORTS
                </div>
                <div className="text-lg font-bold text-[#163022] mt-1">
                  {topCity ? topCity.city : '—'}
                </div>
                <div className="text-[#5E5B48] mt-0.5 tabular-nums">
                  {topCity ? `${topCity.total} reports · ${topCity.sharePct}% of the total` : 'No matching records'}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-semibold tracking-wider uppercase text-[#6D6853]">
                  LEADING ISP
                </div>
                <div className="text-lg font-bold text-[#163022] mt-1">
                  {topIsp ? topIsp.isp : '—'}
                </div>
                <div className="text-[#5E5B48] mt-0.5 tabular-nums">
                  {topIsp ? `${topIsp.count} reports · ${topIsp.sharePct}% of the total` : 'No matching records'}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-semibold tracking-wider uppercase text-[#6D6853]">
                  BUSIEST DAY
                </div>
                <div className="text-lg font-bold text-[#163022] mt-1">
                  {peakPoint ? peakPoint.dateLabel : '—'}
                </div>
                <div className="text-[#5E5B48] mt-0.5 tabular-nums">
                  {peakPoint
                    ? `${peakPoint.count} cluster weight · highest daily volume`
                    : 'No matching dates'}
                </div>
              </div>
            </div>
          </section>
          </motion.div>
        )}

        {/* STATE 2: Selected City + All ISP (matching NCR___All_ISP.pdf) */}
        {isCityOnlyState && (
          <motion.div
            key={`overview-city-${selectedCity}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: SMOOTH_EASE }}
            className="space-y-6"
          >
          <section className="bg-white border border-[#DCE3D7] rounded-2xl p-6 shadow-[0_1px_2px_rgba(22,48,34,0.03)] space-y-4">
            <div>
              <h2 className="text-[15px] font-bold text-[#163022]">
                ISP reports in {selectedCity}
              </h2>
              <p className="text-xs text-[#6B7A6F] mt-0.5">
                Provider comparison · {windowLabel}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E8EDE4] text-[11px] font-medium text-[#6B7A6F]">
                    <th className="py-2.5 pr-4 w-32">ISP</th>
                    <th className="py-2.5 px-4">Reports</th>
                    <th className="py-2.5 px-4 text-right w-20">Count</th>
                    <th className="py-2.5 pl-4 text-right w-28 whitespace-nowrap">Source share*</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F4EE]">
                  {ispBreakdown.map((row, idx) => {
                    const maxCount = Math.max(1, ...ispBreakdown.map((r) => r.count));
                    const width = row.count === 0 ? 0 : Math.max(6, Math.round((row.count / maxCount) * 100));
                    return (
                      <tr
                        key={row.isp}
                        onClick={() => setSelectedIsp(row.isp)}
                        className="hover:bg-[#F7F9F5] cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 pr-4 font-medium text-[#163022]">{row.isp}</td>
                        <td className="py-3.5 px-4">
                          <div className="h-3.5 bg-[#EFF3EC] rounded-full overflow-hidden max-w-md">
                            <div
                              style={{ width: `${width}%` }}
                              className={`h-full rounded-full transition-all duration-200 ${
                                idx === 0 ? 'bg-[#1B432C]' : 'bg-[#739882]'
                              }`}
                            />
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums font-bold text-[#163022]">
                          {row.count}
                        </td>
                        <td className="py-3.5 pl-4 text-right tabular-nums text-[#5A6B5E]">
                          {row.sharePct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="text-[10px] text-[#7A887E]">
              *Counts and shares calculated directly from live workbook Outputs for {selectedCity}.
            </p>
          </section>

          <section className="bg-white border border-[#DCE3D7] rounded-2xl p-6 shadow-[0_1px_2px_rgba(22,48,34,0.03)] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-[15px] font-bold text-[#163022]">
                  Weekly reports in {selectedCity} with all ISPs
                </h2>
                <p className="text-xs text-[#6B7A6F] mt-0.5">
                  All providers · {windowLabel}
                </p>
              </div>
              <div className="flex items-center gap-6">
                <div className="hidden sm:flex items-center gap-4 text-[11px] text-[#5A6B5E]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-0.5 bg-[#1B432C]" aria-hidden="true" />
                    Observed trend
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-0.5 border-t-2 border-dashed border-[#7C9685]" aria-hidden="true" />
                    3-day average
                  </span>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-[#6B7A6F]">Source total</div>
                  <div className="text-2xl font-extrabold tabular-nums text-[#1B432C] leading-none mt-0.5">
                    {filteredOutputs.length}
                  </div>
                </div>
              </div>
            </div>

            <WeeklyLineChart points={timelineSeries} showMovingAverage showPointValues />
          </section>

          <section
            aria-label="City summaries"
            className="bg-[#EFE6C8] border border-[#E2D6B2] rounded-2xl p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DFD2AE]">
              <h2 className="text-[15px] font-bold text-[#163022]">Summaries</h2>
              <span className="text-[11px] text-[#6D6853]">
                {windowLabel} · {selectedCity} · All ISPs
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-1 sm:gap-4">
                <div className="font-semibold text-[#163022]">Service Problem reports</div>
                <div className="text-[#4E4B3B]">
                  {filteredOutputs.length} active records tracked in {selectedCity};{' '}
                  {topIsp ? `${topIsp.isp} accounts for ${topIsp.count} (${topIsp.sharePct}%)` : 'no provider records'}.
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-1 sm:gap-4">
                <div className="font-semibold text-[#163022]">Status reports</div>
                <div className="text-[#4E4B3B]">
                  {verifiedMatches} verified or documented records and {iodaCriticalOrMajor}{' '}
                  Critical/Major IODA active-probing observations in Source_Verification &amp; IODA_Calculations.
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#DFD2AE] text-[10px] text-[#6D6853]">
              Data note: {clusterCandidateCount} prior 7-day cluster candidates flagged under the 7d / ≥3 prototype rule.
            </div>
          </section>
          </motion.div>
        )}

        {/* STATE 3: Selected City + Selected ISP (matching NCR___Selected_ISP.pdf) */}
        {isCityAndIspState && (
          <motion.div
            key={`overview-city-isp-${selectedCity}-${selectedIsp}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: SMOOTH_EASE }}
            className="space-y-6"
          >
          <section className="bg-white border border-[#DCE3D7] rounded-2xl p-6 shadow-[0_1px_2px_rgba(22,48,34,0.03)] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-[15px] font-bold text-[#163022]">Weekly reports</h2>
                <p className="text-xs text-[#6B7A6F] mt-0.5">
                  {selectedCity} · {selectedIsp} | {windowLabel}
                </p>
              </div>
              <div className="flex items-center gap-6">
                <div className="hidden sm:flex items-center gap-4 text-[11px] text-[#5A6B5E]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-0.5 bg-[#1B432C]" aria-hidden="true" />
                    Observed trend
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-0.5 border-t-2 border-dashed border-[#7C9685]" aria-hidden="true" />
                    3-point average
                  </span>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-[#6B7A6F]">Source total</div>
                  <div className="text-2xl font-extrabold tabular-nums text-[#1B432C] leading-none mt-0.5">
                    {filteredOutputs.length}
                  </div>
                </div>
              </div>
            </div>

            <WeeklyLineChart points={timelineSeries} showMovingAverage />
          </section>

          <section
            aria-label="Provider summaries"
            className="bg-[#EFE6C8] border border-[#E2D6B2] rounded-2xl p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DFD2AE]">
              <h2 className="text-[15px] font-bold text-[#163022]">Summaries</h2>
              <span className="text-[11px] text-[#6D6853]">
                {windowLabel} · {selectedCity} · {selectedIsp}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-1 sm:gap-4">
                <div className="font-semibold text-[#163022]">Service problem reports</div>
                <div className="text-[#4E4B3B]">
                  {filteredOutputs.length} total records shown for {selectedCity} · {selectedIsp}.
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-1 sm:gap-4">
                <div className="font-semibold text-[#163022]">Status reports</div>
                <div className="text-[#4E4B3B]">
                  {verifiedMatches} project-rule/documented verifications, {iodaCriticalOrMajor}{' '}
                  Critical/Major IODA signatures, and {clusterCandidateCount} 7-day cluster candidates.
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#DFD2AE] text-[10px] text-[#6D6853]">
              Data note: figures update automatically from live Source_Verification, IODA_Calculations, and Outputs tabs.
            </div>
          </section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quiet bottom dashboard bar matching Figma */}
      <div className="pt-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-[#6B7A6F]">
        <span>NCR / Regional dashboard</span>
        <span>Live workbook data • {windowLabel}</span>
      </div>
    </div>
  );
}

function CityVerticalBarChart({
  items,
  selectedCity,
  onSelectCity,
}: {
  items: { city: string; total: number }[];
  selectedCity: string;
  onSelectCity: (city: string) => void;
}) {
  const [hoveredCity, setHoveredCity] = useState<{ city: string; count: number; sharePct: number } | null>(null);
  const totalReports = items.reduce((sum, item) => sum + item.total, 0);

  if (items.length === 0) {
    return (
      <div className="py-12 text-center text-xs text-[#6B7A6F]">
        No city records match the active filter.
      </div>
    );
  }

  const maxAxis = niceAxisMax(Math.max(...items.map((i) => i.total)));
  const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => Math.round(maxAxis * t));
  return (
    <div className="relative mt-6">
      <div className="flex gap-3">
        {/* Y-Axis Labels matching Figma */}
        <div className="h-44 flex flex-col-reverse justify-between text-[10px] tabular-nums text-[#7A887E] pr-1 pb-0.5 select-none">
          {ticks.map((tick) => (
            <span key={tick} className="leading-none">
              {tick}
            </span>
          ))}
        </div>

        {/* Plot Area with horizontal gridlines */}
        <div className="relative flex-1 h-44 border-b border-[#DCE3D7]">
          <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
            {ticks.slice().reverse().map((tick) => (
              <div
                key={tick}
                className={`w-full border-t ${tick === 0 ? 'border-transparent' : 'border-[#EFF3EC]'}`}
              />
            ))}
          </div>

          <div className="relative z-10 h-full flex items-end justify-around gap-3 px-3">
            {items.map((item, idx) => {
              const heightPct = Math.max(8, Math.round((item.total / maxAxis) * 100));
              const isLead = idx === 0 || selectedCity === item.city;
              return (
                <button
                  key={item.city}
                  type="button"
                  onMouseEnter={() => setHoveredCity({ city: item.city, count: item.total, sharePct: totalReports ? Number(((item.total / totalReports) * 100).toFixed(1)) : 0 })}
                  onMouseLeave={() => setHoveredCity(null)}
                  onClick={() => onSelectCity(selectedCity === item.city ? 'All' : item.city)}
                  className="flex-1 max-w-[56px] h-full flex flex-col items-center justify-end gap-1 group cursor-pointer"
                >
                  <span className="text-[11px] tabular-nums font-bold text-[#163022]">
                    {item.total}
                  </span>
                  <div
                    style={{ height: `${heightPct}%` }}
                    className={`w-full rounded-t-sm transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isLead
                        ? 'bg-[#1B432C] group-hover:bg-[#143321]'
                        : 'bg-[#819487] group-hover:bg-[#617968]'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {hoveredCity && <div className="absolute right-2 top-1 z-20 min-w-[145px] rounded-lg border border-[#DCE3D7] bg-white px-3 py-2 shadow-[0_6px_18px_rgba(22,48,34,0.12)] pointer-events-none"><div className="text-xs font-bold text-[#163022]">{hoveredCity.city}</div><div className="mt-1 text-[11px] text-[#5A6B5E]">Reports: <strong>{hoveredCity.count}</strong></div><div className="text-[11px] text-[#5A6B5E]">Share: <strong>{hoveredCity.sharePct}%</strong></div></div>}

      {/* X-Axis city labels */}
      <div className="flex gap-3 mt-2">
        <div className="w-6 shrink-0" />
        <div className="flex-1 flex justify-around gap-1 sm:gap-2 px-1 sm:px-2">
          {items.map((item) => (
            <div
              key={item.city}
              className="flex-1 text-center text-[10px] sm:text-[11px] leading-tight text-[#5A6B5E] sm:whitespace-nowrap px-0.5 sm:px-1"
              title={item.city}
            >
              {item.city}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function IspHorizontalBarChart({
  items,
  selectedIsp,
  onSelectIsp,
}: {
  items: { isp: IspName; count: number }[];
  selectedIsp: 'All' | IspName;
  onSelectIsp: (isp: IspName) => void;
}) {
  const maxAxis = niceAxisMax(Math.max(1, ...items.map((i) => i.count)));
  const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => Math.round(maxAxis * t));
  const [hoveredIsp, setHoveredIsp] = useState<{ isp: IspName; count: number; sharePct: number } | null>(null);
  const totalReports = items.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="relative mt-6">
      <div className="relative">
        {/* Vertical gridlines */}
        <div className="grid grid-cols-[76px_1fr_32px] gap-3">
          <div />
          <div className="relative h-0">
            {ticks.map((tick, idx) => (
              <div
                key={tick}
                style={{ left: `${(idx / (ticks.length - 1)) * 100}%` }}
                className="absolute top-0 h-[136px] border-l border-[#EFF3EC] pointer-events-none"
              />
            ))}
          </div>
          <div />
        </div>

        <div className="relative z-10 space-y-5">
          {items.map((row, idx) => {
            const widthPct = row.count === 0 ? 0 : Math.max(4, Math.round((row.count / maxAxis) * 100));
            const isPrimary = idx === 0 || selectedIsp === row.isp;
            return (
              <button
                key={row.isp}
                type="button"
                onMouseEnter={() => setHoveredIsp({ isp: row.isp, count: row.count, sharePct: totalReports ? Number(((row.count / totalReports) * 100).toFixed(1)) : 0 })}
                onMouseLeave={() => setHoveredIsp(null)}
                onClick={() => onSelectIsp(row.isp)}
                className="w-full text-left group cursor-pointer"
              >
                <div className="grid grid-cols-[76px_1fr_32px] items-center gap-3 text-xs">
                  <span className="font-medium text-[#163022] group-hover:text-[#1B432C]">
                    {row.isp}
                  </span>
                  <div className="h-5 flex items-center">
                    <div
                      style={{ width: `${widthPct}%` }}
                      className={`h-full rounded-r-xs transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isPrimary
                          ? 'bg-[#1B432C] group-hover:bg-[#143321]'
                          : 'bg-[#819487] group-hover:bg-[#617968]'
                      }`}
                    />
                  </div>
                  <span className="text-right tabular-nums font-bold text-[#163022]">
                    {row.count}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {hoveredIsp && <div className="absolute right-2 top-0 z-20 min-w-[145px] rounded-lg border border-[#DCE3D7] bg-white px-3 py-2 shadow-[0_6px_18px_rgba(22,48,34,0.12)] pointer-events-none"><div className="text-xs font-bold text-[#163022]">{hoveredIsp.isp}</div><div className="mt-1 text-[11px] text-[#5A6B5E]">Reports: <strong>{hoveredIsp.count}</strong></div><div className="text-[11px] text-[#5A6B5E]">Share: <strong>{hoveredIsp.sharePct}%</strong></div></div>}

        {/* Bottom X-axis ticks */}
        <div className="grid grid-cols-[76px_1fr_32px] gap-3 mt-3">
          <div />
          <div className="flex justify-between text-[10px] tabular-nums text-[#7A887E] select-none">
            {ticks.map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
          </div>
          <div />
        </div>
      </div>
    </div>
  );
}

function WeeklyLineChart({
  points,
  showMovingAverage,
  showPointValues = false,
}: {
  points: TimelinePoint[];
  showMovingAverage: boolean;
  showPointValues?: boolean;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const activePoint = activeIndex === null ? null : points[activeIndex];

  if (points.length === 0) {
    return (
      <div className="py-12 text-center text-xs text-[#6B7A6F]">
        No timeline points available for the selected filter.
      </div>
    );
  }

  const width = 820;
  const height = 200;
  const padX = 38;
  const padTop = 22;
  const padBottom = 30;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;
  const maxVal = Math.max(
    4,
    ...points.map((p) => (showMovingAverage ? Math.max(p.count, p.movingAvg) : p.count)),
  );
  const maxY = niceAxisMax(maxVal);

  const getX = (idx: number) =>
    points.length === 1 ? padX + innerW / 2 : padX + (idx / (points.length - 1)) * innerW;
  const getY = (val: number) => padTop + innerH - (val / maxY) * innerH;

  const primaryPath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx)} ${getY(p.count)}`)
    .join(' ');

  const avgPath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx)} ${getY(p.movingAvg)}`)
    .join(' ');

  const ySteps = [0, 0.25, 0.5, 0.75, 1];
  const labelStride = points.length <= 10 ? 1 : Math.ceil(points.length / 8);
  return (
    <div className="relative w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[540px] h-52">
        {ySteps.map((t) => {
          const y = padTop + innerH * (1 - t);
          const label = Math.round(maxY * t);
          return (
            <g key={t}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke={t === 0 ? '#DCE3D7' : '#EFF3EC'}
                strokeWidth="1"
              />
              <text
                x={padX - 8}
                y={y + 3}
                textAnchor="end"
                className="text-[10px] tabular-nums fill-[#7A887E]"
              >
                {label}
              </text>
            </g>
          );
        })}

        {activeIndex !== null && <line x1={getX(activeIndex)} y1={padTop} x2={getX(activeIndex)} y2={padTop + innerH} stroke="#7C9685" strokeWidth="1.25" strokeDasharray="4 4" pointerEvents="none" />}

        {showMovingAverage && points.length > 1 && (
          <path
            d={avgPath}
            fill="none"
            stroke="#7C9685"
            strokeWidth="1.75"
            strokeDasharray="4 4"
          />
        )}

        {points.length > 1 && (
          <path d={primaryPath} fill="none" stroke="#1B432C" strokeWidth="2.25" />
        )}

        {points.map((p, idx) => {
          const cx = getX(idx);
          const cy = getY(p.count);
          const showXLabel = idx === 0 || idx === points.length - 1 || idx % labelStride === 0;
          const shouldShowValue = showPointValues && (points.length <= 12 || idx === points.length - 1 || idx % labelStride === 0);
          return (
            <g key={p.isoDate} onMouseEnter={() => setActiveIndex(idx)} onMouseLeave={() => setActiveIndex(null)}>
              <title>{`${p.dateLabel}: ${p.count} (3-pt avg ${p.movingAvg})`}</title>
              {showXLabel && (
                <line
                  x1={cx}
                  y1={padTop}
                  x2={cx}
                  y2={padTop + innerH}
                  stroke="#EFF3EC"
                  strokeWidth="1"
                />
              )}
              {activeIndex === idx && <circle cx={cx} cy={cy} r="7" fill="#FFFFFF" stroke="#1B432C" strokeWidth="2" />}
              <circle
                cx={cx}
                cy={cy}
                r={activeIndex === idx ? '4' : points.length > 24 ? '2.5' : '3.5'}
                fill="#1B432C"
                stroke="#FFFFFF"
                strokeWidth="1.25"
              />
              {shouldShowValue && (
                <text
                  x={cx}
                  y={cy - 8}
                  textAnchor="middle"
                  className="text-[10px] font-bold tabular-nums fill-[#163022]"
                >
                  {p.count}
                </text>
              )}
              {showXLabel && (
                <text
                  x={cx}
                  y={height - 8}
                  textAnchor="middle"
                  className="text-[10px] fill-[#6B7A6F]"
                >
                  {p.dateLabel}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {activePoint && activeIndex !== null && <div className="pointer-events-none absolute top-1 z-20 min-w-[150px] -translate-x-1/2 rounded-lg border border-[#DCE3D7] bg-white px-3 py-2 shadow-[0_6px_18px_rgba(22,48,34,0.12)]" style={{ left: `${(getX(activeIndex) / width) * 100}%` }}><div className="text-xs font-bold text-[#163022]">{activePoint.dateLabel}</div><div className="mt-1 text-[11px] text-[#5A6B5E]">Reports: <strong>{activePoint.count}</strong></div><div className="text-[11px] text-[#5A6B5E]">3-pt Avg: <strong>{activePoint.movingAvg}</strong></div></div>}
    </div>
  );
}
