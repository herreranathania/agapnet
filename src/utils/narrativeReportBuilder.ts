import type {
  IspName,
  NarrativeReport,
  OutputRecord,
  SeverityBand,
  SheetSyncPayload,
} from '../types/workbook';
import { classifyApSeverity, formatSheetDatePht, isRegionalScope } from './sheetParser';

export interface IspRecommendationItem {
  isp: IspName | 'All ISPs';
  priority: 'High' | 'Medium' | 'Monitor';
  action: string;
  rationale: string;
  targetWindow: string;
}

export interface ImpactCategoryItem {
  dimension:
    | 'Subscriber & Daily Connectivity Impact'
    | 'Service Reliability & Recurrence Impact'
    | 'ISP Advisory & Resolution Readiness Impact';
  statement: string;
}

export interface EnrichedNarrativeReport extends NarrativeReport {
  pdfTitle: string;
  cityScope: string;
  monthName: string;
  dayLabel: string;
  yearLabel: string;
  affectedCities: string[];
  kpiMetrics: {
    totalRecords: number;
    clusterCandidates: number;
    criticalOrMajorCount: number;
    avgCompletenessPct: number;
    ruleSupportedCount: number;
    minApPercent: number | null;
  };
  ispCounts: Array<{ isp: IspName; count: number; sharePct: number }>;
  symptomCounts: Array<{ symptom: string; count: number; sharePct: number }>;
  severityCounts: Array<{ band: SeverityBand; count: number }>;
  dailyTrend: Array<{ dateLabel: string; count: number }>;
  observations: string[];
  impactAssessment: ImpactCategoryItem[];
  ispRecommendations: IspRecommendationItem[];
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const KNOWN_NCR_CITIES = [
  'Quezon City',
  'Manila City',
  'San Juan City',
  'Las Piñas',
  'Parañaque',
  'Mandaluyong',
  'Muntinlupa',
  'Valenzuela',
  'Caloocan',
  'Malabon',
  'Marikina',
  'Navotas',
  'Taguig',
  'Makati',
  'Pasig',
  'Pasay',
];

function sanitizeCitySlug(city: string): string {
  const cleaned = city
    .trim()
    .replace(/ñ/g, 'n')
    .replace(/Ñ/g, 'N')
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .replace(/\s+/g, '_');
  if (!cleaned || isRegionalScope(city) || cleaned.toLowerCase() === 'all_cities') {
    return 'NCR';
  }
  return cleaned;
}

function extractDateParts(isoDate: string): {
  monthName: string;
  dayLabel: string;
  yearLabel: string;
  ym: string;
  isoNormalized: string;
} {
  const normalized = formatSheetDatePht(isoDate) || '2026-11-01';
  const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const yearLabel = match ? match[1] : '2026';
  const monthIdx = match ? Number(match[2]) - 1 : 10;
  const dayNum = match ? Number(match[3]) : 1;
  const monthName = MONTH_NAMES[monthIdx] ?? 'November';
  const dayLabel = String(Math.max(1, Math.min(31, dayNum))).padStart(2, '0');
  const ym = `${yearLabel}-${String(monthIdx + 1).padStart(2, '0')}`;
  return {
    monthName,
    dayLabel,
    yearLabel,
    ym,
    isoNormalized: `${ym}-${dayLabel}`,
  };
}

/**
 * Formats a report title strictly as City_Month_Date_Year
 * (e.g., Quezon_City_November_04_2026 or NCR_November_12_2026).
 */
export function formatPdfReportTitle(city: string, isoDate: string): string {
  const citySlug = sanitizeCitySlug(city);
  const { monthName, dayLabel, yearLabel } = extractDateParts(isoDate);
  return `${citySlug}_${monthName}_${dayLabel}_${yearLabel}`;
}

function detectCityFromReport(report: NarrativeReport): string {
  const haystack = `${report.title} ${report.scopeWindow}`.toLowerCase();
  const matchedCities = KNOWN_NCR_CITIES.filter((c) => haystack.includes(c.toLowerCase()));
  if (matchedCities.length === 1) {
    return matchedCities[0];
  }
  return 'NCR';
}

function describeSymptomHuman(symptom: string): string {
  const lower = symptom.toLowerCase();
  if (lower.includes('complete outage')) return 'complete service outages';
  if (lower.includes('probe dip')) return 'severe network reachability drops';
  if (lower.includes('packet') || lower.includes('latency')) return 'high latency and packet loss';
  if (lower.includes('slow') || lower.includes('intermittent')) return 'slow and intermittent broadband speeds';
  if (lower.includes('restoration')) return 'service restoration notices';
  return 'service connectivity disruptions';
}

function isWorkbookMetaJargon(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('a:an') ||
    lower.includes('at:ba') ||
    lower.includes('cleaning_log!') ||
    lower.includes('helper gates') ||
    lower.includes('universal source_verification engine') ||
    lower.includes('formulas evaluate')
  );
}

function buildMetricsAndNarrative(
  cityScope: string,
  scopedOutputs: OutputRecord[],
  data: SheetSyncPayload,
): Pick<
  EnrichedNarrativeReport,
  | 'affectedCities'
  | 'kpiMetrics'
  | 'ispCounts'
  | 'symptomCounts'
  | 'severityCounts'
  | 'dailyTrend'
  | 'observations'
  | 'impactAssessment'
  | 'ispRecommendations'
> {
  const pool =
    scopedOutputs.length > 0
      ? scopedOutputs
      : cityScope === 'NCR'
      ? data.tabs.Outputs
      : [];
  const totalRecords = pool.length;
  const clusterCandidates = pool.filter(
    (r) => r.clusterFlag === 'Review Candidate' || r.prior7dCount >= 3,
  ).length;
  const criticalOrMajorCount = pool.filter(
    (r) => r.severityBand === 'Critical' || r.severityBand === 'Major',
  ).length;
  const avgCompletenessPct =
    totalRecords > 0
      ? Math.round((pool.reduce((sum, r) => sum + r.completenessPct, 0) / totalRecords) * 10) / 10
      : 0;
  const ruleSupportedCount = pool.filter((r) =>
    r.supportStatus.toLowerCase().includes('project-rule'),
  ).length;

  const apValues = pool
    .map((r) => r.apPercent)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const minApPercent = apValues.length > 0 ? Math.min(...apValues) : null;

  const isps: IspName[] = ['PLDT', 'Globe', 'Converge'];
  const ispCounts = isps
    .map((isp) => {
      const count = pool.filter((r) => r.isp === isp).length;
      return {
        isp,
        count,
        sharePct: totalRecords > 0 ? Math.round((count / totalRecords) * 100) : 0,
      };
    })
    .sort((a, b) => b.count - a.count || a.isp.localeCompare(b.isp));

  const symptomMap = new Map<string, number>();
  for (const row of pool) {
    const sym = row.symptomCategory?.trim() || 'Unspecified';
    symptomMap.set(sym, (symptomMap.get(sym) ?? 0) + 1);
  }
  const symptomCounts = Array.from(symptomMap.entries())
    .map(([symptom, count]) => ({
      symptom,
      count,
      sharePct: totalRecords > 0 ? Math.round((count / totalRecords) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count || a.symptom.localeCompare(b.symptom));

  const bands: SeverityBand[] = ['Critical', 'Major', 'Minor', 'Normal', 'Unspecified'];
  const severityCounts = bands
    .map((band) => ({
      band,
      count: pool.filter((r) => r.severityBand === band).length,
    }))
    .filter((s) => s.count > 0);

  const byDate = new Map<string, number>();
  for (const row of pool) {
    const d = formatSheetDatePht(row.datePht);
    if (!d) continue;
    byDate.set(d, (byDate.get(d) ?? 0) + 1);
  }
  const dailyTrend = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-8)
    .map(([iso, count]) => {
      const parsed = new Date(`${iso}T00:00:00`);
      const dateLabel = Number.isNaN(parsed.getTime())
        ? iso
        : parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      return { dateLabel, count };
    });

  const affectedCities = Array.from(
    new Set(
      pool
        .map((r) => r.city)
        .filter((c) => Boolean(c) && !c.toLowerCase().includes('regional')),
    ),
  );

  const activeIsps = ispCounts.filter((i) => i.count > 0);
  const leadIsp = activeIsps[0];
  const topSymptom = symptomCounts[0];
  const scopeTitle = cityScope === 'NCR' ? 'National Capital Region (NCR)' : cityScope;

  const observations: string[] = [];

  if (leadIsp) {
    const otherIspsText =
      activeIsps.length > 1
        ? `, followed by ${activeIsps
            .slice(1)
            .map((i) => `${i.isp} (${i.count})`)
            .join(' and ')}`
        : '';
    observations.push(
      `ISP Disruption Concentration: ${scopeTitle} experienced ${totalRecords} documented internet service problem(s), led by ${leadIsp.isp} (${leadIsp.count} incident${
        leadIsp.count > 1 ? 's' : ''
      }, ${leadIsp.sharePct}% share)${otherIspsText}.`,
    );
  } else {
    observations.push(
      `ISP Activity Baseline: No active ISP service disruptions were recorded for ${scopeTitle} in this window.`,
    );
  }

  if (topSymptom) {
    observations.push(
      `Primary Service Problem Type: Subscribers and monitoring probes most frequently encountered ${describeSymptomHuman(
        topSymptom.symptom,
      )} (${topSymptom.symptom}: ${topSymptom.count} of ${totalRecords} report${
        totalRecords > 1 ? 's' : ''
      }, ${topSymptom.sharePct}%).`,
    );
  }

  if (minApPercent !== null) {
    const worstRow = pool.find((r) => r.apPercent === minApPercent);
    observations.push(
      `Network Reachability Severity: Active network probing detected connectivity dropping to ${minApPercent.toFixed(
        1,
      )}% (${classifyApSeverity(minApPercent)} severity, ${(100 - minApPercent).toFixed(
        1,
      )}pp drop below normal baseline)${
        worstRow ? ` on ${worstRow.isp} in ${worstRow.city}` : ''
      }, indicating an acute disruption rather than routine peak-hour slowdown.`,
    );
  } else {
    observations.push(
      `Incident Evidence Pattern: Service problems in ${scopeTitle} were captured primarily through official ISP advisories, public subscriber reports, and local probe disconnect logs.`,
    );
  }

  observations.push(
    clusterCandidates > 0
      ? `Recurring Multi-Day Disruptions: ${clusterCandidates} incident(s) occurred inside 7-day recurring clusters for the same ISP and city, signaling unresolved last-mile fiber, distribution cabinet, or routing faults affecting local subscribers repeatedly.`
      : `Disruption Frequency: Reported service problems in ${scopeTitle} remained isolated without triggering multi-day 7-day recurring outage clusters.`,
  );

  if (cityScope === 'NCR' && affectedCities.length > 1) {
    observations.push(
      `NCR Geographic Spread: Service problems spanned ${affectedCities.length} NCR cities (${affectedCities
        .slice(0, 6)
        .join(', ')}${affectedCities.length > 6 ? ', and nearby areas' : ''}), showing that connectivity reliability issues affect both major business districts and dense residential corridors.`,
    );
  } else {
    observations.push(
      `Corroboration Confidence: Reported ${scopeTitle} ISP incidents achieved ${avgCompletenessPct}% average corroboration confidence across independent telemetry and advisory checks (${ruleSupportedCount} fully corroborated high-confidence event(s)).`,
    );
  }

  const impactAssessment: ImpactCategoryItem[] = [
    {
      dimension: 'Subscriber & Daily Connectivity Impact',
      statement:
        criticalOrMajorCount > 0
          ? `${criticalOrMajorCount} Critical/Major connectivity disruption(s) in ${scopeTitle} severely degraded internet reachability (dropping below 65%), interrupting remote work, online classes, cloud-based SME operations, digital payments, and household Wi-Fi access.`
          : `Observed ${scopeTitle} service problems manifested primarily as intermittent slowdowns, latency spikes, or localized service interruptions, degrading video calls, real-time transactions, and everyday broadband reliability.`,
    },
    {
      dimension: 'Service Reliability & Recurrence Impact',
      statement:
        clusterCandidates > 0
          ? `${clusterCandidates} recurring 7-day cluster incident(s) indicate that affected ${scopeTitle} subscribers faced repeated disruptions within the same week—compounding productivity loss, forcing mobile-data fallback costs, and elevating support ticket volume and churn risk for ISPs.`
          : `Because incidents did not accumulate into sustained 7-day recurring clusters, most affected ${scopeTitle} subscribers experienced shorter, contained recovery windows rather than prolonged multi-day instability.`,
    },
    {
      dimension: 'ISP Advisory & Resolution Readiness Impact',
      statement:
        avgCompletenessPct < 85
          ? `Corroboration confidence averaged ${avgCompletenessPct}% because several ISP notices lacked granular city/barangay scope or restoration timestamps, leaving NCR subscribers uncertain about fault duration and delaying targeted engineering escalation.`
          : `Strong multi-source corroboration (${avgCompletenessPct}%) between public advisories and independent network probes gives ISPs clear geographic and timing signals to prioritize rapid field dispatch in ${scopeTitle}.`,
    },
  ];

  const ispRecommendations: IspRecommendationItem[] = [];
  for (const item of activeIsps) {
    const ispRows = pool.filter((r) => r.isp === item.isp);
    const ispClusters = ispRows.filter(
      (r) => r.clusterFlag === 'Review Candidate' || r.prior7dCount >= 3,
    ).length;
    const ispCritMajor = ispRows.filter(
      (r) => r.severityBand === 'Critical' || r.severityBand === 'Major',
    ).length;
    const hasLatencyOrSlow = ispRows.some(
      (r) =>
        r.symptomCategory.toLowerCase().includes('latency') ||
        r.symptomCategory.toLowerCase().includes('slow'),
    );
    const hasCompleteOutage = ispRows.some((r) =>
      r.symptomCategory.toLowerCase().includes('complete outage'),
    );
    const ispLowestAp = ispRows
      .map((r) => r.apPercent)
      .filter((v): v is number => typeof v === 'number');
    const minIspAp = ispLowestAp.length > 0 ? Math.min(...ispLowestAp) : null;
    const ispMeanComp =
      Math.round((ispRows.reduce((s, r) => s + r.completenessPct, 0) / ispRows.length) * 10) / 10;

    let priority: IspRecommendationItem['priority'] = 'Monitor';
    if (ispCritMajor > 0 || ispClusters >= 2 || hasCompleteOutage) priority = 'High';
    else if (ispClusters > 0 || hasLatencyOrSlow || ispMeanComp < 80) priority = 'Medium';

    let action: string;
    if (ispCritMajor > 0 || hasCompleteOutage) {
      action = `Audit ${scopeTitle} optical distribution cabinets (NAP/LCP), metro fiber rings, and automatic BGP failover paths; issue proactive barangay-level restoration ETAs to affected ${item.isp} subscribers`;
    } else if (ispClusters > 0) {
      action = `Dispatch preventive outside-plant line-health sweeps in ${scopeTitle} to resolve chronic recurring fiber/port faults instead of temporary ticket resets, and evaluate proactive bill rebates for repeat outages`;
    } else if (hasLatencyOrSlow) {
      action = `Review peak-hour OLT bandwidth contention, local peering routes, and DNS latency serving ${scopeTitle} residential and commercial hubs`;
    } else {
      action = `Maintain granular NCR city-level service advisories with explicit incident start and restoration timestamps for ${scopeTitle} subscribers`;
    }

    const rationaleParts: string[] = [
      `${item.count} ${scopeTitle} incident(s) (${item.sharePct}% share)`,
    ];
    if (minIspAp !== null) rationaleParts.push(`lowest reachability ${minIspAp.toFixed(1)}%`);
    if (ispClusters > 0) rationaleParts.push(`${ispClusters} recurring 7-day cluster(s)`);
    if (hasCompleteOutage) rationaleParts.push('complete outage reported');
    if (hasLatencyOrSlow) rationaleParts.push('latency/slowdown degradation observed');

    ispRecommendations.push({
      isp: item.isp,
      priority,
      action,
      rationale: `Service KPI trigger: ${rationaleParts.join(' · ')}.`,
      targetWindow:
        priority === 'High'
          ? 'Immediate engineering & NOC action (24–48h)'
          : priority === 'Medium'
          ? 'Weekly network operations cycle (7d)'
          : 'Routine monthly service quality review',
    });
  }

  if (ispRecommendations.length === 0) {
    ispRecommendations.push({
      isp: 'All ISPs',
      priority: 'Monitor',
      action:
        'Sustain automated NCR connectivity monitoring and publish transparent city-level status advisories during planned maintenance.',
      rationale: `No active ISP service problems were reported in ${scopeTitle} during this window.`,
      targetWindow: 'Continuous regional monitoring',
    });
  }

  return {
    affectedCities,
    kpiMetrics: {
      totalRecords,
      clusterCandidates,
      criticalOrMajorCount,
      avgCompletenessPct,
      ruleSupportedCount,
      minApPercent,
    },
    ispCounts,
    symptomCounts,
    severityCounts,
    dailyTrend,
    observations,
    impactAssessment,
    ispRecommendations,
  };
}

/**
 * Builds complete ISP & NCR city service-problem narrative reports with embedded visuals,
 * subscriber impact assessment, targeted ISP recommendations, and strict City_Month_Date_Year PDF titles.
 */
export function buildEnrichedNarrativeReports(data: SheetSyncPayload): EnrichedNarrativeReport[] {
  const byPdfTitle = new Map<string, EnrichedNarrativeReport>();

  // 1. Build per-city + month reports directly from live NCR ISP service problem records
  const cityMonthBuckets = new Map<
    string,
    { city: string; ym: string; latestDate: string; rows: OutputRecord[] }
  >();
  for (const row of data.tabs.Outputs) {
    if (!row.city || isRegionalScope(row.city)) continue;
    const dateNorm = formatSheetDatePht(row.datePht);
    if (!/^\d{4}-\d{2}-\d{2}/.test(dateNorm)) continue;
    const ym = dateNorm.slice(0, 7);
    const key = `${row.city}|${ym}`;
    const bucket = cityMonthBuckets.get(key) ?? {
      city: row.city,
      ym,
      latestDate: dateNorm,
      rows: [],
    };
    bucket.rows.push(row);
    if (dateNorm > bucket.latestDate) bucket.latestDate = dateNorm;
    cityMonthBuckets.set(key, bucket);
  }

  const sortedBuckets = Array.from(cityMonthBuckets.values()).sort(
    (a, b) => b.latestDate.localeCompare(a.latestDate) || a.city.localeCompare(b.city),
  );

  for (const bucket of sortedBuckets) {
    const pdfTitle = formatPdfReportTitle(bucket.city, bucket.latestDate);
    if (byPdfTitle.has(pdfTitle)) continue;

    const { monthName, dayLabel, yearLabel, isoNormalized } = extractDateParts(bucket.latestDate);
    const analysis = buildMetricsAndNarrative(bucket.city, bucket.rows, data);
    const leadIsp = analysis.ispCounts.find((i) => i.count > 0)?.isp ?? 'NCR ISPs';
    const leadSymptom = analysis.symptomCounts[0]
      ? describeSymptomHuman(analysis.symptomCounts[0].symptom)
      : 'internet connectivity issues';

    byPdfTitle.set(pdfTitle, {
      reportId: `CITY-${pdfTitle.toUpperCase()}`,
      title: `${bucket.city} ISP Service Problems & Connectivity Report — ${monthName} ${dayLabel}, ${yearLabel}`,
      publishedDate: isoNormalized,
      authorLead: 'AgapNet NCR ISP & Service Quality Monitoring',
      scopeWindow: `${monthName} ${dayLabel}, ${yearLabel} (${bucket.city})`,
      category:
        analysis.kpiMetrics.criticalOrMajorCount > 0 ? 'Probing Extension' : 'Advisory Collection',
      summary: `This report assesses internet service problems affecting subscribers in ${bucket.city} as of ${monthName} ${dayLabel}, ${yearLabel}. Across ${analysis.kpiMetrics.totalRecords} documented incident(s), ${leadIsp} recorded the highest disruption share—marked primarily by ${leadSymptom}${
        analysis.kpiMetrics.criticalOrMajorCount > 0
          ? `, including ${analysis.kpiMetrics.criticalOrMajorCount} Critical/Major connectivity drop(s)`
          : ''
      }${
        analysis.kpiMetrics.clusterCandidates > 0
          ? ` and ${analysis.kpiMetrics.clusterCandidates} recurring 7-day outage cluster(s)`
          : ''
      }.`,
      keyFindings: analysis.observations,
      limitations: [
        'Incident counts reflect verified ISP advisories, public subscriber notices, and independent network probe detections rather than total household outage census figures.',
        'Shared boundary neighborhoods (such as Novaliches or Project 4–Cubao) are flagged transparently so ISPs can verify exact cabinet coverage.',
      ],
      pdfTitle,
      cityScope: bucket.city,
      monthName,
      dayLabel,
      yearLabel,
      ...analysis,
    });
  }

  // 2. Consolidate authored / auto-collected Narrative Reports rows under strict City_Month_Date_Year titles
  const sheetReportsByTitle = new Map<string, NarrativeReport[]>();
  for (const rep of data.tabs['Narrative Reports']) {
    const cityScope = detectCityFromReport(rep);
    const pdfTitle = formatPdfReportTitle(cityScope, rep.publishedDate);
    const group = sheetReportsByTitle.get(pdfTitle) ?? [];
    group.push(rep);
    sheetReportsByTitle.set(pdfTitle, group);
  }

  for (const [pdfTitle, group] of sheetReportsByTitle.entries()) {
    const sortedGroup = [...group].sort((a, b) =>
      formatSheetDatePht(b.publishedDate).localeCompare(formatSheetDatePht(a.publishedDate)),
    );
    const primary = sortedGroup[0];
    const cityScope = detectCityFromReport(primary);
    const { monthName, dayLabel, yearLabel, ym, isoNormalized } = extractDateParts(
      primary.publishedDate,
    );

    const existing = byPdfTitle.get(pdfTitle);
    const scopedOutputs = data.tabs.Outputs.filter((o) => {
      const dateMatch = formatSheetDatePht(o.datePht).startsWith(ym);
      const cityMatch = cityScope === 'NCR' || o.city === cityScope;
      return cityMatch && (dateMatch || cityScope === 'NCR');
    });

    const analysis = buildMetricsAndNarrative(cityScope, scopedOutputs, data);
    const leadIsp = analysis.ispCounts.find((i) => i.count > 0)?.isp ?? 'major NCR ISPs';
    const leadSymptom = analysis.symptomCounts[0]
      ? describeSymptomHuman(analysis.symptomCounts[0].symptom)
      : 'broadband connectivity issues';
    const scopeLabel = cityScope === 'NCR' ? 'National Capital Region (NCR)' : cityScope;

    // Preserve substantive ISP/city findings from sheet reports while filtering out purely internal spreadsheet-formula notes
    const substantiveSheetFindings = sortedGroup
      .flatMap((r) => r.keyFindings)
      .filter((f) => Boolean(f?.trim()) && !isWorkbookMetaJargon(f));

    const mergedFindings = Array.from(
      new Set([...analysis.observations, ...substantiveSheetFindings]),
    ).slice(0, 6);

    const substantiveSheetLimitations = sortedGroup
      .flatMap((r) => r.limitations)
      .filter((l) => Boolean(l?.trim()) && !isWorkbookMetaJargon(l));

    const mergedLimitations = Array.from(
      new Set([
        'Findings combine official ISP service advisories, public subscriber reports, and independent IODA / RIPE Atlas network probing across NCR cities.',
        'End-user in-home Wi-Fi router interference is separate from ISP access or backbone connectivity drops.',
        ...substantiveSheetLimitations,
      ]),
    ).slice(0, 4);

    const isAutoCollectedOrCustomIspSummary =
      Boolean(primary.summary) && !isWorkbookMetaJargon(primary.summary) && cityScope !== 'NCR';

    const ispFocusedSummary = isAutoCollectedOrCustomIspSummary
      ? primary.summary
      : `As of ${monthName} ${dayLabel}, ${yearLabel}, ${scopeLabel} recorded ${analysis.kpiMetrics.totalRecords} documented ISP service problem(s) across PLDT, Globe, and Converge—led by ${leadIsp} and characterized predominantly by ${leadSymptom}. ${
          analysis.kpiMetrics.criticalOrMajorCount > 0
            ? `${analysis.kpiMetrics.criticalOrMajorCount} Critical/Major connectivity drop(s) and ${analysis.kpiMetrics.clusterCandidates} recurring 7-day cluster(s) highlight priority areas where ISPs need proactive network remediation and clearer subscriber advisories.`
            : `Targeted monitoring highlights priority corridors in ${scopeLabel} where proactive maintenance and transparent restoration timelines can reduce subscriber disruption.`
        }`;

    byPdfTitle.set(pdfTitle, {
      ...primary,
      title:
        existing?.title ??
        `${scopeLabel} ISP Service Problems & Connectivity Assessment — ${monthName} ${dayLabel}, ${yearLabel}`,
      publishedDate: isoNormalized,
      authorLead: 'AgapNet NCR ISP & Service Quality Monitoring',
      scopeWindow: existing?.scopeWindow ?? `${monthName} ${dayLabel}, ${yearLabel} (${cityScope})`,
      summary: existing ? `${existing.summary} ${ispFocusedSummary}` : ispFocusedSummary,
      keyFindings: mergedFindings,
      limitations: mergedLimitations,
      pdfTitle,
      cityScope,
      monthName,
      dayLabel,
      yearLabel,
      ...analysis,
      observations: mergedFindings,
    });
  }

  return Array.from(byPdfTitle.values()).sort(
    (a, b) => b.publishedDate.localeCompare(a.publishedDate) || a.pdfTitle.localeCompare(b.pdfTitle),
  );
}

export function filterEnrichedNarrativeReports(
  reports: EnrichedNarrativeReport[],
  cityFilter: string,
  monthFilter: string,
): EnrichedNarrativeReport[] {
  return reports.filter((rep) => {
    if (cityFilter !== 'All Cities') {
      const haystack = `${rep.cityScope} ${rep.title} ${rep.summary} ${rep.keyFindings.join(' ')}`.toLowerCase();
      if (!haystack.includes(cityFilter.toLowerCase())) return false;
    }
    if (monthFilter !== 'All Months' && rep.monthName !== monthFilter) {
      return false;
    }
    return true;
  });
}
