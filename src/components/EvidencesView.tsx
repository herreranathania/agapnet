import { useEffect, useMemo, useState } from 'react';
import { Download, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { SheetSyncPayload } from '../types/workbook';
import {
  buildEnrichedNarrativeReports,
  filterEnrichedNarrativeReports,
  type EnrichedNarrativeReport,
} from '../utils/narrativeReportBuilder';
import { downloadNarrativeReportPdf } from '../utils/pdfReport';
import { getDistinctCities, isRegionalScope } from '../utils/sheetParser';

interface EvidencesViewProps {
  data: SheetSyncPayload;
}

const SMOOTH_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const MONTH_OPTIONS = [
  'All Months',
  'November',
  'October',
  'September',
  'August',
  'July',
  'June',
  'May',
];

export function EvidencesView({ data }: EvidencesViewProps) {
  const reports = useMemo(() => buildEnrichedNarrativeReports(data), [data]);
  const distinctCities = useMemo(
    () => getDistinctCities(data.tabs.Outputs).filter((c) => !isRegionalScope(c)),
    [data.tabs.Outputs],
  );

  const distinctMonthsCount = useMemo(() => {
    const months = new Set<string>();
    for (const r of reports) {
      months.add(`${r.monthName}-${r.yearLabel}`);
    }
    return Math.max(1, months.size);
  }, [reports]);

  const [pendingCity, setPendingCity] = useState('All Cities');
  const [pendingMonth, setPendingMonth] = useState('All Months');
  const [appliedCity, setAppliedCity] = useState('All Cities');
  const [appliedMonth, setAppliedMonth] = useState('All Months');
  const [viewingReport, setViewingReport] = useState<EnrichedNarrativeReport | null>(null);

  useEffect(() => {
    if (!viewingReport) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewingReport(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewingReport]);

  const filteredReports = useMemo(
    () => filterEnrichedNarrativeReports(reports, appliedCity, appliedMonth),
    [reports, appliedCity, appliedMonth],
  );

  const isFiltered = appliedCity !== 'All Cities' || appliedMonth !== 'All Months';

  const handleApply = () => {
    setAppliedCity(pendingCity);
    setAppliedMonth(pendingMonth);
  };

  const handleReset = () => {
    setPendingCity('All Cities');
    setPendingMonth('All Months');
    setAppliedCity('All Cities');
    setAppliedMonth('All Months');
  };

  return (
    <div className="space-y-6">
      {/* Header matching Figma Evidences.pdf & evidences selected.pdf */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
        <div>
          <div className="text-[11px] font-semibold tracking-wider uppercase text-[#5A6B5E]">
            EVIDENCES
          </div>
          <h1 className="text-2xl sm:text-[32px] font-extrabold tracking-tight text-[#1B432C] mt-1 leading-tight">
            National Capital Region
          </h1>
          <p className="text-xs sm:text-sm text-[#5A6B5E] mt-1">
            Executive narrative reports behind the service problem numbers. Open or download the PDF
            for any city and month.
          </p>
        </div>

        <div className="bg-[#EEF3EA] border border-[#D4DFCD] rounded-full px-3.5 py-1 text-xs font-medium tabular-nums text-[#4E6052] self-start sm:self-auto shrink-0">
          {filteredReports.length} {filteredReports.length === 1 ? 'report' : 'reports'}
        </div>
      </section>

      {/* Filter Bar matching Figma Evidences */}
      <section aria-label="Evidence report filters" className="flex flex-wrap items-end gap-3.5">
        <div className="min-w-[200px]">
          <label
            htmlFor="evidence-city-select"
            className="block text-[11px] font-medium text-[#5A6B5E] mb-1.5"
          >
            City
          </label>
          <select
            id="evidence-city-select"
            value={pendingCity}
            onChange={(e) => setPendingCity(e.target.value)}
            className="w-full px-3.5 py-2.5 text-xs font-medium bg-white border border-[#DCE3D7] rounded-lg text-[#163022] shadow-[0_1px_2px_rgba(22,48,34,0.03)] focus:outline-none focus:border-[#1B432C] cursor-pointer transition-colors"
          >
            <option value="All Cities">All Cities</option>
            {distinctCities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-[200px]">
          <label
            htmlFor="evidence-month-select"
            className="block text-[11px] font-medium text-[#5A6B5E] mb-1.5"
          >
            Month
          </label>
          <select
            id="evidence-month-select"
            value={pendingMonth}
            onChange={(e) => setPendingMonth(e.target.value)}
            className="w-full px-3.5 py-2.5 text-xs font-medium bg-white border border-[#DCE3D7] rounded-lg text-[#163022] shadow-[0_1px_2px_rgba(22,48,34,0.03)] focus:outline-none focus:border-[#1B432C] cursor-pointer transition-colors"
          >
            {MONTH_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleApply}
          className="px-5 py-2.5 text-xs font-semibold text-white bg-[#1B432C] hover:bg-[#143321] active:scale-[0.98] rounded-lg transition-all duration-200 cursor-pointer"
        >
          Apply
        </button>

        {(isFiltered || pendingCity !== 'All Cities' || pendingMonth !== 'All Months') && (
          <button
            type="button"
            onClick={handleReset}
            className="px-3 py-2.5 text-xs font-semibold text-[#1B432C] hover:underline active:scale-[0.98] transition-all duration-200 cursor-pointer"
          >
            Reset
          </button>
        )}
      </section>

      {/* Narrative Reports Card */}
      <section className="bg-white border border-[#DCE3D7] rounded-2xl p-6 shadow-[0_1px_2px_rgba(22,48,34,0.03)] space-y-4">
        <div>
          <h2 className="text-[15px] font-bold text-[#163022]">Narrative reports</h2>
          <p className="text-xs text-[#6B7A6F] mt-0.5">
            {isFiltered
              ? `PDF reports for ${appliedCity} · ${appliedMonth}`
              : 'Formatted ISP & NCR city narrative PDF reports (City_Month_Date_Year) with visuals, service impact & ISP recommendations'}
          </p>
        </div>

        {filteredReports.length === 0 ? (
          <div className="py-10 text-center space-y-3 border border-dashed border-[#D7E0D1] rounded-xl">
            <p className="text-sm font-medium text-[#163022]">
              No narrative reports match this city and month filter.
            </p>
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1B432C] hover:bg-[#143321] active:scale-[0.98] rounded-lg transition-all duration-200 cursor-pointer"
            >
              Reset
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredReports.map((report) => (
              <div
                key={report.reportId}
                className="border border-[#E4EAE0] rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F7F9F5] transition-colors duration-200"
              >
                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                  <div
                    aria-hidden="true"
                    className="w-10 h-10 rounded-lg bg-[#DDE7D8] text-[#1B432C] text-[11px] font-bold tracking-tight flex items-center justify-center shrink-0"
                  >
                    PDF
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#163022] truncate">
                      {report.pdfTitle}.pdf
                    </div>
                    <div className="text-xs text-[#6B7A6F] mt-0.5 tabular-nums truncate">
                      {report.cityScope} · {report.monthName} {report.dayLabel}, {report.yearLabel} ·{' '}
                      {report.kpiMetrics.totalRecords} service problem(s) ·{' '}
                      {report.kpiMetrics.clusterCandidates} recurring cluster(s)
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => setViewingReport(report)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#1B432C] hover:bg-[#143321] active:scale-[0.97] rounded-lg transition-all duration-200 cursor-pointer"
                  >
                    View
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadNarrativeReportPdf(report)}
                    className="px-4 py-2 text-xs font-semibold text-[#163022] bg-white border border-[#DCE3D7] hover:bg-[#F4F7F2] active:scale-[0.97] rounded-lg transition-all duration-200 cursor-pointer"
                  >
                    Download
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Warm Parchment Evidence Overview Card matching Figma */}
      <section className="bg-[#EFE6C8] border border-[#E2D6B2] rounded-2xl p-6 space-y-4">
        <div className="pb-3 border-b border-[#DFD2AE]">
          <h2 className="text-[15px] font-bold text-[#163022]">Evidence overview</h2>
          <p className="text-xs text-[#5E5B48] mt-0.5">What is available right now</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs">
          <div>
            <div className="text-[#6D6853] font-medium">Reports shown</div>
            <div className="text-3xl font-extrabold tabular-nums text-[#163022] mt-1">
              {filteredReports.length}
            </div>
            <div className="text-[#5E5B48] mt-1">Matching your filters</div>
          </div>

          <div>
            <div className="text-[#6D6853] font-medium">Cities covered</div>
            <div className="text-3xl font-extrabold tabular-nums text-[#163022] mt-1">
              {appliedCity === 'All Cities' ? distinctCities.length : 1}
            </div>
            <div className="text-[#5E5B48] mt-1">
              {appliedCity === 'All Cities' ? 'Across the region' : `${appliedCity} only`}
            </div>
          </div>

          <div>
            <div className="text-[#6D6853] font-medium">Months available</div>
            <div className="text-3xl font-extrabold tabular-nums text-[#163022] mt-1">
              {distinctMonthsCount}
            </div>
            <div className="text-[#5E5B48] mt-1">Reporting months tracked</div>
          </div>
        </div>
      </section>

      {/* Quiet Bottom Footer matching Figma Evidences */}
      <div className="pt-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-[#6B7A6F]">
        <span>NCR · Service problem reports</span>
        <span>Based on reports received {data.periodCovered}</span>
      </div>

      {/* Executive Analytical Narrative Report Reader Modal */}
      <AnimatePresence>
        {viewingReport && (
          <motion.div
            key="narrative-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: SMOOTH_EASE }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#14281D]/40 backdrop-blur-[1.5px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-modal-title"
            onClick={() => setViewingReport(null)}
          >
            <motion.div
              key="narrative-modal-card"
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.985 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              className="bg-white border border-[#DCE3D7] rounded-2xl max-w-3xl w-full max-h-[88vh] overflow-y-auto p-6 sm:p-8 space-y-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Title Block */}
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E4EAE0]">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6B5E] tabular-nums">
                    {viewingReport.category} · {viewingReport.scopeWindow} · {viewingReport.publishedDate}
                  </div>
                  <h3 id="report-modal-title" className="text-xl sm:text-2xl font-extrabold text-[#1B432C] mt-1">
                    {viewingReport.pdfTitle}
                  </h3>
                  <p className="text-xs text-[#5A6B5E] mt-1">{viewingReport.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingReport(null)}
                  aria-label="Close report viewer"
                  className="p-2 rounded-lg text-[#5A6B5E] hover:bg-[#EDF2EA] active:scale-95 transition-all duration-200 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* 1. Executive Summary */}
              <section className="space-y-1.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#1B432C]">
                  1. Executive Summary — ISP &amp; Service Problem Overview
                </h4>
                <p className="text-sm text-[#163022] leading-relaxed">{viewingReport.summary}</p>
              </section>

              {/* 2. KPI Review Snapshot & Visuals */}
              <section className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#1B432C]">
                  2. Visuals &amp; Service Problem KPI Snapshot
                </h4>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-[#F5F8F3] border border-[#DCE3D7] rounded-xl p-3">
                    <div className="text-[10px] font-semibold uppercase text-[#5A6B5E]">
                      Service Problems
                    </div>
                    <div className="text-xl font-extrabold tabular-nums text-[#1B432C] mt-0.5">
                      {viewingReport.kpiMetrics.totalRecords}
                    </div>
                  </div>
                  <div className="bg-[#F5F8F3] border border-[#DCE3D7] rounded-xl p-3">
                    <div className="text-[10px] font-semibold uppercase text-[#5A6B5E]">
                      Recurring Clusters
                    </div>
                    <div className="text-xl font-extrabold tabular-nums text-[#1B432C] mt-0.5">
                      {viewingReport.kpiMetrics.clusterCandidates}
                    </div>
                  </div>
                  <div className="bg-[#F5F8F3] border border-[#DCE3D7] rounded-xl p-3">
                    <div className="text-[10px] font-semibold uppercase text-[#5A6B5E]">
                      Severe Outages
                    </div>
                    <div className="text-xl font-extrabold tabular-nums text-[#1B432C] mt-0.5">
                      {viewingReport.kpiMetrics.criticalOrMajorCount}
                    </div>
                  </div>
                  <div className="bg-[#F5F8F3] border border-[#DCE3D7] rounded-xl p-3">
                    <div className="text-[10px] font-semibold uppercase text-[#5A6B5E]">
                      Corroborated
                    </div>
                    <div className="text-xl font-extrabold tabular-nums text-[#1B432C] mt-0.5">
                      {viewingReport.kpiMetrics.avgCompletenessPct}%
                    </div>
                  </div>
                </div>

                {/* Embedded Visual Figures */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Figure 1: ISP Breakdown */}
                  <div className="border border-[#E4EAE0] rounded-xl p-4 space-y-3 bg-[#FAFBF9]">
                    <div className="text-xs font-bold text-[#163022]">
                      Figure 1: Service Problem Reports by ISP
                    </div>
                    <div className="space-y-2.5">
                      {(() => {
                        const maxIsp = Math.max(1, ...viewingReport.ispCounts.map((i) => i.count));
                        return viewingReport.ispCounts.map((item, idx) => {
                          const barW =
                            item.count === 0 ? 0 : Math.max(6, Math.round((item.count / maxIsp) * 100));
                          return (
                            <div key={item.isp} className="grid grid-cols-[64px_1fr_56px] items-center gap-2 text-xs">
                              <span className="font-medium text-[#163022]">{item.isp}</span>
                              <div className="h-3.5 bg-[#E9EFE5] rounded-full overflow-hidden">
                                <div
                                  style={{ width: `${barW}%` }}
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    idx === 0 ? 'bg-[#1B432C]' : 'bg-[#7C9586]'
                                  }`}
                                />
                              </div>
                              <span className="text-right tabular-nums text-[#4E6052]">
                                {item.count} ({item.sharePct}%)
                              </span>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>

                  {/* Figure 2: Service Problem Types, Daily Trend & Severity */}
                  <div className="border border-[#E4EAE0] rounded-xl p-4 space-y-3 bg-[#FAFBF9]">
                    <div className="text-xs font-bold text-[#163022]">
                      Figure 2: Service Problem Types &amp; Severity
                    </div>
                    {viewingReport.symptomCounts.length > 0 && (
                      <div className="space-y-1.5">
                        {(() => {
                          const maxSym = Math.max(1, ...viewingReport.symptomCounts.map((s) => s.count));
                          return viewingReport.symptomCounts.slice(0, 3).map((sym, idx) => {
                            const barW = Math.max(8, Math.round((sym.count / maxSym) * 100));
                            return (
                              <div key={sym.symptom} className="grid grid-cols-[110px_1fr_44px] items-center gap-2 text-[11px]">
                                <span className="font-medium text-[#163022] truncate" title={sym.symptom}>
                                  {sym.symptom}
                                </span>
                                <div className="h-2.5 bg-[#E9EFE5] rounded-full overflow-hidden">
                                  <div
                                    style={{ width: `${barW}%` }}
                                    className={`h-full rounded-full transition-all duration-500 ${
                                      idx === 0 ? 'bg-[#1B432C]' : 'bg-[#7C9586]'
                                    }`}
                                  />
                                </div>
                                <span className="text-right tabular-nums text-[#4E6052]">
                                  {sym.count} ({sym.sharePct}%)
                                </span>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2 text-[11px] pt-1 border-t border-[#E4EAE0]">
                      {viewingReport.severityCounts.map((s) => (
                        <span
                          key={s.band}
                          className="px-2 py-0.5 rounded-md bg-[#EEF3EA] text-[#163022] font-medium tabular-nums"
                        >
                          {s.band}: {s.count}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              {/* 3. Key Observations on ISP Performance & Service Problems */}
              <section className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#1B432C]">
                  3. Key Observations on ISP Performance &amp; Service Problems
                </h4>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#2D4739]">
                  {viewingReport.observations.map((obs, idx) => (
                    <li key={idx}>{obs}</li>
                  ))}
                </ul>
              </section>

              {/* 4. Impact Assessment on NCR Subscribers & Communities */}
              <section className="bg-[#EFE6C8] border border-[#E2D6B2] rounded-xl p-4 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#163022]">
                  4. Impact Assessment on Subscribers &amp; Local Communities
                </h4>
                <div className="space-y-2.5 text-xs">
                  {viewingReport.impactAssessment.map((item) => (
                    <div key={item.dimension} className="space-y-0.5">
                      <div className="font-bold text-[#1B432C]">{item.dimension}</div>
                      <p className="text-[#4A4738] leading-relaxed">{item.statement}</p>
                    </div>
                  ))}
                </div>
              </section>

              {/* 5. Targeted ISP Recommendations */}
              <section className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#1B432C]">
                  5. Targeted Recommendations for ISPs
                </h4>
                <div className="space-y-2.5">
                  {viewingReport.ispRecommendations.map((rec, idx) => (
                    <div
                      key={`${rec.isp}-${idx}`}
                      className="border border-[#DCE3D7] rounded-xl p-3.5 bg-[#F8FAF6] space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#163022]">
                          {rec.isp} — {rec.action}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                            rec.priority === 'High'
                              ? 'bg-[#1B432C] text-white'
                              : rec.priority === 'Medium'
                              ? 'bg-[#DCE7D8] text-[#1B432C]'
                              : 'bg-[#EEF2EC] text-[#5A6B5E]'
                          }`}
                        >
                          {rec.priority} Priority
                        </span>
                      </div>
                      <p className="text-xs text-[#4E6052]">
                        {rec.rationale} · Target window: {rec.targetWindow}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* 6. Scope & Data Context */}
              <section className="border-t border-[#E4EAE0] pt-4 space-y-1.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#5A6B5E]">
                  6. Scope &amp; Data Context
                </h4>
                <ul className="list-disc pl-5 space-y-1 text-xs text-[#5A6B5E]">
                  {viewingReport.limitations.map((lim, idx) => (
                    <li key={idx}>{lim}</li>
                  ))}
                </ul>
              </section>

              {/* Modal Footer */}
              <div className="pt-3 flex flex-wrap items-center justify-between gap-4 border-t border-[#E4EAE0]">
                <span className="text-xs text-[#5A6B5E]">
                  File: {viewingReport.pdfTitle}.pdf · {data.tabs.Source_Log.length} active sources
                </span>
                <button
                  type="button"
                  onClick={() => downloadNarrativeReportPdf(viewingReport)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1B432C] hover:bg-[#143321] active:scale-[0.97] rounded-lg transition-all duration-200 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download {viewingReport.pdfTitle}.pdf</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
