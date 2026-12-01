import type {
  CleanedEventRecord,
  CleaningLogEntry,
  EventAnalysisRecord,
  IodaCalculationRecord,
  IspName,
  KpiSummary,
  NarrativeReport,
  OutputRecord,
  RawEventRecord,
  RecordKind,
  SeverityBand,
  SheetSyncPayload,
  SourceLogEntry,
  SourceProfile,
  SourceVerificationRecord,
  WorkbookTabs,
} from '../types/workbook';
import { SEED_WORKBOOK } from '../data/seedWorkbook';

export interface CityIspBreakdown {
  city: string;
  Globe: number;
  PLDT: number;
  Converge: number;
  total: number;
  criticalOrMajor: number;
  sharePct: number;
}

export interface IspSummaryItem {
  isp: IspName;
  count: number;
  sharePct: number;
}

export interface TimelinePoint {
  dateLabel: string;
  isoDate: string;
  count: number;
  movingAvg: number;
}

export interface DashboardFilterState {
  search: string;
  isp: 'All' | IspName;
  severity: 'All' | SeverityBand;
  city: string;
}

/**
 * Safely parses SYNC_INTERVAL_MS with a 30000ms default and 5000ms safety floor.
 */
export function parseSyncIntervalMs(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num < 5000) {
    return 30_000;
  }
  return Math.round(num);
}

/**
 * Classifies an IODA Active Probing percentage (0-100) into project severity bands.
 * Below 40 = Critical; 40 to <65 = Major; 65 to <80 = Minor; 80-100 = Normal.
 */
export function classifyApSeverity(apPercent: number | null | undefined): SeverityBand {
  if (apPercent === null || apPercent === undefined || Number.isNaN(apPercent)) {
    return 'Unspecified';
  }
  if (apPercent < 40) return 'Critical';
  if (apPercent < 65) return 'Major';
  if (apPercent < 80) return 'Minor';
  return 'Normal';
}

/**
 * Formats an ISO timestamp or Date into a concise local time label for the live status indicator.
 */
export function formatSyncTime(isoOrDate: string | Date | null | undefined): string {
  if (!isoOrDate) return '—';
  const date = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function asStr(v: unknown, fallback = ''): string {
  if (v === null || v === undefined) return fallback;
  return String(v).trim();
}

function asNum(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const cleaned = v.replace(/[%,\s]/g, '').trim();
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Returns true if a city value represents NCR-wide / regional context rather than a specific NCR city.
 */
export function isRegionalScope(city: string | null | undefined): boolean {
  const s = asStr(city).toLowerCase();
  if (!s) return true;
  return (
    s.includes('regional') ||
    s === 'ncr' ||
    s === 'metro manila' ||
    s.includes('metro manila (ncr)') ||
    s === 'all cities'
  );
}

/**
 * Converts spreadsheet ISO dates (e.g. 2026-11-06T01:00:00.000Z) or PHT timestamps
 * (e.g. 2026-11-05 17:00) into YYYY-MM-DD (PHT) without double-shifting local PHT strings.
 */
export function formatSheetDatePht(raw: unknown): string {
  const str = asStr(raw);
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  // Already-formatted PHT timestamps without explicit Z/offset (e.g. "2026-11-05 17:00")
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(str) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(str)) {
    return str.slice(0, 10);
  }
  if (/^\d{4}-\d{2}-\d{2}[T\s]/.test(str)) {
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
    }
    return str.slice(0, 10);
  }
  return str.slice(0, 10);
}

function normalizeIsp(raw: unknown): IspName {
  const s = asStr(raw).toLowerCase();
  if (s.includes('globe')) return 'Globe';
  if (s.includes('converge')) return 'Converge';
  return 'PLDT';
}

function normalizeRecordType(raw: unknown): RecordKind {
  const s = asStr(raw).toLowerCase();
  if (s.includes('probe')) return 'Probe Observation';
  if (s.includes('measurement') || s.includes('atlas')) return 'Network Measurement';
  return 'Source Report';
}

function normalizeSourceProfile(raw: unknown): SourceProfile {
  const s = asStr(raw).toUpperCase();
  const valid: SourceProfile[] = [
    'IODA_AP',
    'COMPARABLE_AP',
    'RIPE_ATLAS_CONNECTION',
    'OTHER_MEASUREMENT',
    'PROVIDER_ADVISORY',
    'NEWS_REPORT',
    'USER_REPORT',
    'UNCLASSIFIED',
  ];
  const found = valid.find((p) => s.includes(p));
  if (found) return found;
  if (s.includes('OFFICIAL') || s.includes('ADVISORY')) return 'PROVIDER_ADVISORY';
  if (s.includes('NEWS')) return 'NEWS_REPORT';
  if (s.includes('IODA')) return 'IODA_AP';
  if (s.includes('ATLAS')) return 'RIPE_ATLAS_CONNECTION';
  if (s.includes('USER') || s.includes('CROWDSOURCED') || s.includes('OUTAGE.REPORT')) return 'USER_REPORT';
  return 'UNCLASSIFIED';
}

function normalizeTriCheck(raw: unknown): 'Yes' | 'No' | 'Unknown' | 'N/A' {
  const s = asStr(raw).toLowerCase();
  if (s === 'yes' || s === 'true' || s === 'pass' || s === 'ok' || s.includes('in scope') || s.includes('in study') || s.includes('reviewed')) {
    return 'Yes';
  }
  if (s === 'no' || s === 'false' || s === 'fail') return 'No';
  if (s === 'n/a' || s === 'na') return 'N/A';
  return 'Unknown';
}

/**
 * Extracts header-mapped rows from raw Google Apps Script sheet arrays where Row 0
 * may be a sheet banner title and actual column headers sit in a later header row.
 */
function extractHeaderMappedRows(
  rows: unknown[],
  headerTokens: string[],
): Record<string, unknown>[] {
  const objects = rows.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'));
  if (objects.length === 0) return [];

  const tokenSet = new Set(headerTokens.map((t) => t.toLowerCase()));
  const headerIdx = objects.findIndex((row) =>
    Object.values(row).some((val) => typeof val === 'string' && tokenSet.has(val.trim().toLowerCase())),
  );

  if (headerIdx < 0) return objects;

  const headerRow = objects[headerIdx];
  const colToHeader: Record<string, string> = {};
  const usedHeaders = new Set<string>();

  for (const [colKey, val] of Object.entries(headerRow)) {
    const label = asStr(val);
    if (!label) continue;
    if (!usedHeaders.has(label)) {
      colToHeader[colKey] = label;
      usedHeaders.add(label);
    }
  }

  return objects.slice(headerIdx + 1).map((row) => {
    const mapped: Record<string, unknown> = {};
    for (const [colKey, headerName] of Object.entries(colToHeader)) {
      mapped[headerName] = row[colKey];
    }
    // Preserve original keys as fallback too
    return { ...row, ...mapped };
  });
}

function isCanonicalArray(arr: unknown[], canonicalKey: string): boolean {
  return arr.length > 0 && typeof arr[0] === 'object' && arr[0] !== null && canonicalKey in (arr[0] as object);
}

function parseOutputsTab(rawArr: unknown[], fallback: OutputRecord[]): OutputRecord[] {
  if (!Array.isArray(rawArr) || rawArr.length === 0) return fallback;
  if (isCanonicalArray(rawArr, 'eventId') && isCanonicalArray(rawArr, 'datePht')) {
    return (rawArr as OutputRecord[]).map((r) => ({
      ...r,
      datePht: formatSheetDatePht(r.datePht) || '2026-05-11',
    }));
  }

  const mapped = extractHeaderMappedRows(rawArr, ['Event_ID', 'Event ID']);
  const parsed: OutputRecord[] = [];

  for (const row of mapped) {
    const eventId = asStr(row['Event_ID'] ?? row['Event ID']);
    if (!/^EVENTS-\d+/i.test(eventId)) continue;

    const datePht = formatSheetDatePht(row['Recorded_Date_PHT'] ?? row['Recorded_DateTime']);
    if (!datePht) continue;

    const rawComp = asNum(row['Evidence_Completeness_%']);
    const completenessPct =
      rawComp === null ? 0 : rawComp <= 1 ? Math.round(rawComp * 1000) / 10 : Math.round(rawComp * 10) / 10;

    const unit = asStr(row['Unit']);
    const obsRaw = asStr(row['Observed_Value']);
    const obsNum = asNum(row['Observed_Value']);
    const isApLike = unit.toLowerCase().includes('ap') || (unit === '%' && obsNum !== null && obsNum <= 100);
    const apPercent = isApLike ? obsNum : null;

    const rawProblem = asStr(row['Reported_Problem'], 'Unspecified');
    const problemLower = rawProblem.toLowerCase();
    const obsUpper = obsRaw.toUpperCase();
    let symptomCategory = rawProblem || 'Unspecified Service Problem';
    if (
      problemLower.includes('connection loss') ||
      problemLower.includes('los') ||
      problemLower.includes('fibre') ||
      problemLower.includes('outage')
    ) {
      symptomCategory = 'Complete Outage';
    } else if (problemLower.includes('slow') || problemLower.includes('intermittent')) {
      symptomCategory = 'Slow / Intermittent';
    } else if (problemLower.includes('other connectivity')) {
      symptomCategory = 'Connectivity Issue';
    } else if (obsUpper === 'DISCONNECT') {
      symptomCategory = 'Probe Disconnect';
    } else if (obsUpper === 'CONNECT') {
      symptomCategory = 'Probe Reconnect';
    } else if (unit.toLowerCase() === 'ms') {
      symptomCategory = 'Packet / Latency';
    } else if (problemLower === 'not applicable' || problemLower.startsWith('unknown')) {
      symptomCategory = 'Unspecified Service Problem';
    }

    let severityBand: SeverityBand = apPercent !== null ? classifyApSeverity(apPercent) : 'Unspecified';
    if (severityBand === 'Unspecified') {
      if (symptomCategory === 'Complete Outage') severityBand = 'Major';
      else if (symptomCategory === 'Probe Disconnect') severityBand = 'Minor';
      else if (unit.toLowerCase() === 'ms' && obsNum !== null) {
        severityBand = obsNum >= 300 ? 'Major' : obsNum >= 180 ? 'Minor' : 'Normal';
      }
    }

    const prior7dCount = asNum(row['Historical_Prior_Record_Count']) ?? 0;
    const clusterRaw = asStr(row['Historical_Record_Cluster']);

    parsed.push({
      eventId,
      datePht,
      isp: normalizeIsp(row['ISP']),
      city: asStr(row['Reported_City'] ?? row['City'], 'Metro Manila (NCR)') || 'Metro Manila (NCR)',
      recordType: normalizeRecordType(row['Recorded_Class']),
      sourceProfile: normalizeSourceProfile(row['Source_Type']),
      symptomCategory,
      prior7dCount,
      clusterFlag:
        prior7dCount >= 3 || clusterRaw.toLowerCase().includes('cluster') || clusterRaw.toLowerCase().includes('flag')
          ? 'Review Candidate'
          : 'Single / Below Threshold',
      severityBand,
      apPercent,
      verificationScore: Math.min(8, Math.max(0, Math.round((completenessPct / 100) * 8))),
      completenessPct,
      supportStatus: asStr(row['Unified_Verification_Status'], 'Incomplete evidence—review'),
      notes: asStr(row['Missing_Evidence']) || asStr(row['Source_URL']) || 'Synced from Google Sheet workbook.',
    });
  }

  return parsed.length > 0 ? parsed : fallback;
}

function parseSourceVerificationTab(
  rawArr: unknown[],
  fallback: SourceVerificationRecord[],
): SourceVerificationRecord[] {
  if (!Array.isArray(rawArr) || rawArr.length === 0) return fallback;
  if (isCanonicalArray(rawArr, 'eventId') && isCanonicalArray(rawArr, 'checks')) {
    return rawArr as SourceVerificationRecord[];
  }

  const mapped = extractHeaderMappedRows(rawArr, ['Event_ID']);
  const parsed: SourceVerificationRecord[] = [];

  for (const row of mapped) {
    const eventId = asStr(row['Event_ID']);
    if (!/^EVENTS-\d+/i.test(eventId)) {
      // Support syncCollectedData schema: { timestamp, source, url, event, status, notes }
      const syncEvent = asStr(row['event']);
      const syncStatus = asStr(row['status']);
      if (syncEvent && syncStatus) {
        const idMatch = syncEvent.match(/EVENTS-\d+/i);
        const cityMatch = syncEvent.match(/\(([^)]+)\)/);
        const pctMatch = syncStatus.match(/(\d+(?:\.\d+)?)%/);
        const completenessPct = pctMatch ? Number(pctMatch[1]) : 75;
        const passMatch = syncStatus.match(/(\d+)\s*\/\s*8/);
        const passCount = passMatch ? Number(passMatch[1]) : Math.round((completenessPct / 100) * 8);
        const statusLower = syncStatus.toLowerCase();
        const supportOutcome: SourceVerificationRecord['supportOutcome'] = statusLower.includes('project-rule')
          ? 'Project-rule supported'
          : statusLower.includes('ap signature')
          ? 'AP signature only - review'
          : statusLower.includes('probe')
          ? 'Documented probe event'
          : statusLower.includes('documented')
          ? 'Documented report'
          : 'Insufficient evidence';
        parsed.push({
          eventId: idMatch ? idMatch[0].toUpperCase() : `VER-${parsed.length + 1}`,
          isp: normalizeIsp(syncEvent),
          city: cityMatch ? cityMatch[1].trim() : 'NCR Regional',
          sourceProfile: normalizeSourceProfile(row['source']),
          checks: {
            identityReviewed: 'Yes',
            sourceReviewed: 'Yes',
            ispMatch: 'Yes',
            cityMatch: cityMatch ? 'Yes' : 'Unknown',
            scopeTimeMatch: 'Yes',
            continuityOk: 'Unknown',
            corroborated: statusLower.includes('project-rule') ? 'Yes' : 'Unknown',
            timePrecisionOk: 'Yes',
          },
          passCount,
          completenessPct,
          supportOutcome,
          missingEvidence: asStr(row['notes'], 'None recorded'),
        });
      }
      continue;
    }

    const rawComp = asNum(row['Evidence_Completeness_%']);
    const completenessPct =
      rawComp === null ? 0 : rawComp <= 1 ? Math.round(rawComp * 1000) / 10 : Math.round(rawComp * 10) / 10;
    const passCount = asNum(row['Unified_Checks_Passed']) ?? Math.round((completenessPct / 100) * 8);

    const statusStr = asStr(row['Verification_Status']).toLowerCase();
    const supportOutcome: SourceVerificationRecord['supportOutcome'] = statusStr.includes('project-rule')
      ? 'Project-rule supported'
      : statusStr.includes('ap signature')
      ? 'AP signature only - review'
      : statusStr.includes('probe')
      ? 'Documented probe event'
      : statusStr.includes('documented')
      ? 'Documented report'
      : 'Insufficient evidence';

    parsed.push({
      eventId,
      isp: normalizeIsp(row['ISP']),
      city: asStr(row['Reported_City'], 'NCR Regional') || 'NCR Regional',
      sourceProfile: normalizeSourceProfile(row['Evidence_Method'] ?? row['Source_Type']),
      checks: {
        identityReviewed: normalizeTriCheck(row['Identity_Reviewed']),
        sourceReviewed: normalizeTriCheck(row['Source_Review_Check'] ?? row['Content_Reviewed']),
        ispMatch: normalizeTriCheck(row['ISP_Match'] ?? row['ISP_Attribution']),
        cityMatch: normalizeTriCheck(row['City_Match'] ?? row['City_Scope_Check']),
        scopeTimeMatch: normalizeTriCheck(row['Scope_Time_Match'] ?? row['Study_Window_Check']),
        continuityOk: normalizeTriCheck(row['Telemetry_Continuity']),
        corroborated: normalizeTriCheck(row['Corroboration_Check']),
        timePrecisionOk: normalizeTriCheck(row['Time_Precision']),
      },
      passCount,
      completenessPct,
      supportOutcome,
      missingEvidence: asStr(row['Missing_Requirements'], 'None recorded'),
    });
  }

  return parsed.length > 0 ? parsed : fallback;
}

function parseIodaCalculationsTab(
  rawArr: unknown[],
  fallback: IodaCalculationRecord[],
): IodaCalculationRecord[] {
  if (!Array.isArray(rawArr) || rawArr.length === 0) return fallback;
  if (isCanonicalArray(rawArr, 'eventId') && isCanonicalArray(rawArr, 'assessmentStatus')) {
    return rawArr as IodaCalculationRecord[];
  }

  const mapped = extractHeaderMappedRows(rawArr, ['Event_ID']);
  const parsed: IodaCalculationRecord[] = [];

  for (const row of mapped) {
    const eventId = asStr(row['Col_21'] ?? row['Event_ID']);
    if (!/^EVENTS-\d+/i.test(eventId)) continue;

    const apPct = asNum(row['Low_AP_Percent_0_to_100'] ?? row['Col_10']);
    const baselinePct = asNum(row['Baseline_AP_Percent_0_to_100'] ?? row['Col_7']) ?? (apPct !== null ? 96.5 : null);
    const dropPoints =
      asNum(row['Col_158']) ?? (apPct !== null ? Math.round((100 - apPct) * 10) / 10 : null);
    const severityBand = apPct !== null ? classifyApSeverity(apPct) : 'Unspecified';

    parsed.push({
      eventId,
      dateUtc: formatSheetDatePht(row['Baseline_Time_UTC'] ?? row['Col_6']) || '—',
      datePht: formatSheetDatePht(row['Col_25']) || '—',
      isp: normalizeIsp(row['Col_23'] ?? 'PLDT'),
      city: asStr(row['Col_24'], 'NCR Regional') || 'NCR Regional',
      baselinePct,
      apPct,
      dropPoints,
      severityBand,
      cliffWindowMin: asNum(row['Col_160']),
      persistenceMin: asNum(row['Col_161']),
      consecutiveIntervals: asNum(row['Consecutive_Low_Intervals'] ?? row['Col_14']),
      hasIodaAlert: asStr(row['Col_154']).toLowerCase() === 'yes',
      hasCorroboration: asStr(row['Col_165']).toLowerCase() === 'yes',
      assessmentStatus:
        apPct !== null
          ? severityBand === 'Critical' || severityBand === 'Major'
            ? 'AP signature only - review'
            : 'Project-rule supported'
          : 'Not assessable',
      formulaNote: asStr(row['Col_19'] ?? row['Col_168'], 'Live formula row synced from IODA_Calculations.'),
    });
  }

  return parsed.length > 0 ? parsed.slice(0, 171) : fallback;
}

function parseEventAnalysisTab(rawArr: unknown[], fallback: EventAnalysisRecord[]): EventAnalysisRecord[] {
  if (!Array.isArray(rawArr) || rawArr.length === 0) return fallback;
  if (isCanonicalArray(rawArr, 'eventId') && isCanonicalArray(rawArr, 'clusterClassification')) {
    return rawArr as EventAnalysisRecord[];
  }

  const mapped = extractHeaderMappedRows(rawArr, ['Event_ID']);
  const parsed: EventAnalysisRecord[] = [];

  for (const row of mapped) {
    const eventId = asStr(row['Event_ID']);
    if (!/^EVENTS-\d+/i.test(eventId)) {
      // Support syncCollectedData schema: { timestamp, service, category, severity, summary, impact }
      const service = asStr(row['service']);
      const summary = asStr(row['summary']);
      if (service && summary) {
        const idMatch = summary.match(/EVENTS-\d+/i);
        const parts = service.split(/[—-]/).map((p) => p.trim()).filter(Boolean);
        const city = parts[1] || 'NCR Regional';
        const priorMatch = summary.match(/(\d+)\s+prior/i);
        const prior7dCount = priorMatch ? Number(priorMatch[1]) : 0;
        const isCluster = prior7dCount >= 3 || summary.toLowerCase().includes('review candidate');
        parsed.push({
          eventId: idMatch ? idMatch[0].toUpperCase() : `EA-${parsed.length + 1}`,
          datePht: formatSheetDatePht(row['timestamp']) || '—',
          isp: normalizeIsp(parts[0] ?? service),
          city,
          prior7dCount,
          thresholdMet: isCluster,
          clusterClassification: city.toLowerCase().includes('regional')
            ? 'Regional Context'
            : isCluster
            ? 'Review Candidate'
            : 'Baseline Observation',
          symptomCategory: asStr(row['category'], 'Unspecified'),
          limitationNote: asStr(row['impact'] ?? summary, 'Automated event analysis record.'),
        });
      }
      continue;
    }
    const prior7dCount = asNum(row['Prior_Window_Records']) ?? 0;
    const flag = asStr(row['Historical_Cluster_Flag']);
    const city = asStr(row['Area'], 'NCR Regional') || 'NCR Regional';

    parsed.push({
      eventId,
      datePht: formatSheetDatePht(row['Recorded_DateTime']) || '—',
      isp: normalizeIsp(row['ISP']),
      city,
      prior7dCount,
      thresholdMet: prior7dCount >= 3 || flag.toLowerCase().includes('cluster'),
      clusterClassification:
        city.toLowerCase().includes('regional')
          ? 'Regional Context'
          : prior7dCount >= 3
          ? 'Review Candidate'
          : 'Baseline Observation',
      symptomCategory: asStr(row['Reported_Service_Type'], 'Unspecified'),
      limitationNote: asStr(row['Classification_Basis'], 'Historical same-ISP/area 7-day lookback.'),
    });
  }

  return parsed.length > 0 ? parsed : fallback;
}

function parseCleanedEventsTab(rawArr: unknown[], fallback: CleanedEventRecord[]): CleanedEventRecord[] {
  if (!Array.isArray(rawArr) || rawArr.length === 0) return fallback;
  if (isCanonicalArray(rawArr, 'eventId') && isCanonicalArray(rawArr, 'timestampPht')) {
    return rawArr as CleanedEventRecord[];
  }

  const mapped = extractHeaderMappedRows(rawArr, ['Event_ID']);
  const parsed: CleanedEventRecord[] = [];

  for (const row of mapped) {
    const eventId = asStr(row['Event_ID']);
    if (!/^EVENTS-\d+/i.test(eventId)) {
      // Support syncCollectedData schema: { timestamp, source, service, category, cleaned, severity }
      const service = asStr(row['service']);
      const cleanedText = asStr(row['cleaned']);
      if (service && cleanedText) {
        const idMatch = cleanedText.match(/EVENTS-\d+/i);
        const parts = service.split(/[—-]/).map((p) => p.trim()).filter(Boolean);
        const city = parts[1] || 'NCR Regional';
        const validSymptoms = new Set([
          'Complete Outage',
          'Slow / Intermittent',
          'Packet / Latency',
          'Restoration Notice',
          'Probe Dip',
          'Unspecified',
        ]);
        const rawCat = asStr(row['category'], 'Unspecified');
        const symptomCategory = (
          validSymptoms.has(rawCat) ? rawCat : 'Unspecified'
        ) as CleanedEventRecord['symptomCategory'];
        parsed.push({
          eventId: idMatch ? idMatch[0].toUpperCase() : `CLN-${parsed.length + 1}`,
          timestampPht: formatSheetDatePht(row['timestamp']) || asStr(row['timestamp'], '—'),
          isp: normalizeIsp(parts[0] ?? service),
          city,
          cityStatus: city.toLowerCase().includes('regional') ? 'Regional Context' : 'Verified NCR City',
          recordType: 'Source Report',
          symptomCategory,
          qualityCheck: 'Pass',
          notesSummary: cleanedText,
        });
      }
      continue;
    }
    const city = asStr(row['Area_Std'], 'NCR Regional') || 'NCR Regional';
    const dataCheck = asStr(row['Data_Check'], 'OK');

    parsed.push({
      eventId,
      timestampPht: formatSheetDatePht(row['Recorded_DateTime'] ?? row['Recorded_Calendar_Date']) || '—',
      isp: normalizeIsp(row['ISP_Std']),
      city,
      cityStatus: city.toLowerCase().includes('regional')
        ? 'Regional Context'
        : dataCheck.toLowerCase() === 'ok'
        ? 'Verified NCR City'
        : 'Flagged Conflict',
      recordType: normalizeRecordType(row['Col_26']),
      symptomCategory: 'Unspecified',
      qualityCheck: dataCheck.toLowerCase() === 'ok' ? 'Pass' : 'Flagged',
      notesSummary: asStr(row['Classification_Basis'] ?? row['Reported_Service_Type'], 'Standardized record'),
    });
  }

  return parsed.length > 0 ? parsed : fallback;
}

function parseRawEventsTab(rawArr: unknown[], fallback: RawEventRecord[]): RawEventRecord[] {
  if (!Array.isArray(rawArr) || rawArr.length === 0) return fallback;
  if (isCanonicalArray(rawArr, 'eventId') && isCanonicalArray(rawArr, 'ispRaw')) {
    return rawArr as RawEventRecord[];
  }

  const mapped = extractHeaderMappedRows(rawArr, ['Event_ID']);
  const parsed: RawEventRecord[] = [];

  for (const row of mapped) {
    const eventId = asStr(row['Event_ID']);
    if (!/^EVENTS-\d+/i.test(eventId)) {
      // Support syncCollectedData schema: { timestamp, source, url, raw, status }
      const rawText = asStr(row['raw']);
      const source = asStr(row['source']);
      if (rawText && source) {
        const idMatch = rawText.match(/EVENTS-\d+/i);
        const pipeParts = rawText.replace(/^\[EVENTS-\d+\]\s*/i, '').split('|').map((p) => p.trim());
        parsed.push({
          eventId: idMatch ? idMatch[0].toUpperCase() : `RAW-${parsed.length + 1}`,
          datePht: formatSheetDatePht(row['timestamp']) || '—',
          timePht: 'PHT',
          ispRaw: pipeParts[0] || source,
          areaRaw: pipeParts[1] || 'NCR Regional',
          connectionType: 'Unspecified',
          recordType: normalizeRecordType(row['status']),
          sourceId: source,
          sourceProfile: normalizeSourceProfile(source),
          symptomRaw: pipeParts[2] || rawText,
          notes: asStr(row['url']) ? `${rawText} (${asStr(row['url'])})` : rawText,
        });
      }
      continue;
    }

    const connRaw = asStr(row['Connection_Type']).toLowerCase();
    const connectionType: RawEventRecord['connectionType'] = connRaw.includes('wired')
      ? 'Wired'
      : connRaw.includes('wireless')
      ? 'Wireless'
      : 'Unspecified';

    parsed.push({
      eventId,
      datePht: formatSheetDatePht(row['Recorded_DateTime']) || '—',
      timePht: 'PHT',
      ispRaw: asStr(row['ISP'], 'Unknown'),
      areaRaw: asStr(row['Area'], 'NCR Regional'),
      connectionType,
      recordType: normalizeRecordType(row['Record_Class']),
      sourceId: asStr(row['Source_Name'], 'S01'),
      sourceProfile: normalizeSourceProfile(row['Source_Name']),
      symptomRaw: asStr(row['Resolution_Source'], 'Recorded'),
      notes: asStr(row['Notes'], 'Raw record synced from Google Sheet'),
    });
  }

  return parsed.length > 0 ? parsed : fallback;
}

function parseCleaningLogTab(rawArr: unknown[], fallback: CleaningLogEntry[]): CleaningLogEntry[] {
  if (!Array.isArray(rawArr) || rawArr.length === 0) return fallback;
  if (isCanonicalArray(rawArr, 'logId') && isCanonicalArray(rawArr, 'decision')) {
    return rawArr as CleaningLogEntry[];
  }

  const mapped = extractHeaderMappedRows(rawArr, ['Log_ID']);
  const parsed: CleaningLogEntry[] = [];

  for (const row of mapped) {
    const logId = asStr(row['Log_ID'] ?? row['Cleaning_Log']);
    const action = asStr(row['Action taken'] ?? row['Col_3'] ?? row['action']);
    const reason = asStr(row['Reason'] ?? row['Col_5'] ?? row['cleaned']);
    const original = asStr(row['original']);

    if (!logId && action && (original || reason)) {
      // Support syncCollectedData schema: { timestamp, source, action, original, cleaned, status }
      parsed.push({
        logId: `CL-SYNC-${parsed.length + 1}`,
        dateLogged: formatSheetDatePht(row['timestamp']) || '—',
        affectedRange: asStr(row['source'], 'Automated Cycle'),
        actionType: action.toLowerCase().includes('exclusion')
          ? 'Exclusion Audit'
          : action.toLowerCase().includes('conflict')
          ? 'Conflict Flag'
          : 'Standardization',
        analyst: 'Automated Collector',
        decision: original || action,
        rationale: reason || action,
      });
      continue;
    }

    if (!logId || (!action && !reason)) continue;
    if (!/^(CLN-|CL-|LOG-|S\d+)/i.test(logId)) continue;

    parsed.push({
      logId,
      dateLogged: formatSheetDatePht(row['Date'] ?? row['Col_2']) || '—',
      affectedRange: asStr(row['Sheet'] ?? row['Rows affected'] ?? row['Col_7'], 'Workbook'),
      actionType: reason.toLowerCase().includes('excluded') ? 'Exclusion Audit' : 'Standardization',
      analyst: asStr(row['Done by'], 'Research Team'),
      decision: action || logId,
      rationale: reason || action,
    });
  }

  return parsed.length > 0 ? parsed : fallback;
}

function parseSourceLogTab(rawArr: unknown[], fallback: SourceLogEntry[]): SourceLogEntry[] {
  if (!Array.isArray(rawArr) || rawArr.length === 0) return fallback;
  if (isCanonicalArray(rawArr, 'sourceId') && isCanonicalArray(rawArr, 'publisher')) {
    return rawArr as SourceLogEntry[];
  }

  const mapped = extractHeaderMappedRows(rawArr, ['Source_ID']);
  const parsed: SourceLogEntry[] = [];
  for (const row of mapped) {
    const values = Object.values(row);
    const sourceId = asStr(row['Source_ID'] ?? values[0]);
    if (!/^S\d+/i.test(sourceId)) continue;

    const sourceName = asStr(row['Source_Name'] ?? row['Col_2']);
    const publisher = asStr(row['Publisher / Owner'] ?? row['Col_3'] ?? sourceName, 'Logged Source');
    const url = asStr(row['URL'] ?? row['Source_URL'] ?? row['Col_4']);
    const sourceType = asStr(row['Source_Type'] ?? row['Col_5']);
    const dateAccessed = formatSheetDatePht(row['Date_Accessed'] ?? row['Col_7']) || '2026-11-05';
    const permissionStatus = asStr(row['Permission_Status'] ?? row['Col_9'], 'Public / Cited');

    const combinedSignal = `${sourceType} ${sourceName} ${publisher} ${url}`.toLowerCase();
    const platform: SourceLogEntry['platform'] = combinedSignal.includes('ioda')
      ? 'Telemetry / IODA'
      : combinedSignal.includes('atlas.ripe.net') || combinedSignal.includes('ripe atlas')
      ? 'RIPE Atlas'
      : combinedSignal.includes('facebook.com') || combinedSignal.includes('social media')
      ? 'Facebook'
      : combinedSignal.includes('news') ||
        combinedSignal.includes('gmanetwork') ||
        combinedSignal.includes('philstar') ||
        combinedSignal.includes('malaya') ||
        combinedSignal.includes('inquirer')
      ? 'News'
      : 'Official Site';

    const reliability: SourceLogEntry['reliability'] =
      platform === 'Telemetry / IODA' || platform === 'RIPE Atlas' || combinedSignal.includes('cloudflare')
        ? 'Primary Telemetry'
        : sourceType.toLowerCase().includes('official')
        ? 'Official Provider'
        : platform === 'News'
        ? 'Public News'
        : 'Community / Secondary';

    parsed.push({
      sourceId,
      publisher: sourceName || publisher,
      platform,
      ispScope: sourceName || 'PLDT / Globe / Converge',
      url: url || 'https://outage.report',
      dateAccessed,
      reliability,
      permissionStatus,
      status: 'Active',
    });
  }

  return parsed.length > 0 ? parsed : fallback;
}

function computeLiveKpis(
  outputs: OutputRecord[],
  rawKpis: unknown[],
  fallbackKpis: KpiSummary[],
): KpiSummary[] {
  if (isCanonicalArray(rawKpis, 'id') && isCanonicalArray(rawKpis, 'label')) {
    return rawKpis as KpiSummary[];
  }

  const total = outputs.length;
  if (total === 0) return fallbackKpis;

  const sourceReports = outputs.filter((r) => r.recordType === 'Source Report').length;
  const probes = outputs.filter((r) => r.recordType === 'Probe Observation').length;
  const measurements = outputs.filter((r) => r.recordType === 'Network Measurement').length;
  const clustered = outputs.filter((r) => r.prior7dCount >= 3 || r.clusterFlag === 'Review Candidate').length;
  const avgCompleteness =
    Math.round((outputs.reduce((sum, r) => sum + r.completenessPct, 0) / total) * 10) / 10;
  const distinctCities = new Set(
    outputs.map((r) => r.city).filter((c) => c && !c.toLowerCase().includes('regional')),
  ).size;

  const dynamic: KpiSummary[] = [
    {
      id: 'kpi-retained',
      label: 'Retained Records',
      value: total,
      detail: `${sourceReports} reports · ${probes} probes · ${measurements} measurements`,
      category: 'Volume',
    },
    {
      id: 'kpi-clustered',
      label: 'Cluster Flagged (7d >= 3)',
      value: clustered,
      detail: 'Same-ISP/city prior 7-day threshold matches',
      category: 'Clustering',
    },
    {
      id: 'kpi-completeness',
      label: 'Avg Verification Score',
      value: `${avgCompleteness}%`,
      detail: 'Mean Source_Verification A:AN completeness',
      category: 'Verification',
    },
    {
      id: 'kpi-cities',
      label: 'NCR Cities Covered',
      value: distinctCities,
      unit: 'cities',
      detail: 'Distinct NCR cities active in live Outputs',
      category: 'Parameters',
    },
  ];

  return [...dynamic, ...fallbackKpis.slice(4)];
}

function parseNarrativeReportsTab(
  rawArr: unknown[],
  fallback: NarrativeReport[],
): NarrativeReport[] {
  if (!Array.isArray(rawArr) || rawArr.length === 0) return fallback;
  if (isCanonicalArray(rawArr, 'reportId')) {
    return rawArr as NarrativeReport[];
  }

  const parsed: NarrativeReport[] = [];
  for (const item of rawArr) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const title = asStr(row['title'] ?? row['Title']);
    const reportBody = asStr(row['report'] ?? row['Report'] ?? row['summary'] ?? row['Summary']);
    const trigger = asStr(row['trigger'] ?? row['Trigger']);
    if (!title && !reportBody) continue;

    const publishedDate = formatSheetDatePht(row['timestamp'] ?? row['Timestamp'] ?? row['Date']) || '2026-11-01';
    parsed.push({
      reportId: `NR-SHEET-${parsed.length + 1}`,
      title: title || trigger || `NCR ISP Service Report (${publishedDate})`,
      publishedDate,
      authorLead: 'AgapNet NCR ISP & Service Quality Monitoring',
      scopeWindow: trigger || publishedDate,
      category: 'Advisory Collection',
      summary: reportBody || trigger || title,
      keyFindings: trigger ? [trigger] : [],
      limitations: [
        'Reflects synced ISP advisories, public reports, and active network telemetry across NCR cities.',
      ],
    });
  }

  return parsed.length > 0 ? parsed : fallback;
}

/**
 * Normalizes any incoming JSON payload from VITE_SHEET_SYNC_URL / SHEET_WRITE_URL
 * into a guaranteed complete SheetSyncPayload with all 10 exact workbook tabs.
 */
export function normalizeSheetSyncPayload(raw: unknown): SheetSyncPayload {
  const fallback = SEED_WORKBOOK;
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }

  const obj = raw as Record<string, unknown>;
  const rawTabs = (obj.tabs && typeof obj.tabs === 'object' ? obj.tabs : obj) as Record<string, unknown>;

  const arr = (key: keyof WorkbookTabs): unknown[] =>
    Array.isArray(rawTabs[key]) ? (rawTabs[key] as unknown[]) : [];

  const rawOutputs = parseOutputsTab(arr('Outputs'), fallback.tabs.Outputs);
  const sourceVerification = parseSourceVerificationTab(
    arr('Source_Verification'),
    fallback.tabs.Source_Verification,
  );
  const iodaCalculations = parseIodaCalculationsTab(
    arr('IODA_Calculations'),
    fallback.tabs.IODA_Calculations,
  );
  const eventAnalysis = parseEventAnalysisTab(arr('Event_Analysis'), fallback.tabs.Event_Analysis);
  const cleanedEvents = parseCleanedEventsTab(arr('Cleaned_Events'), fallback.tabs.Cleaned_Events);
  const rawEvents = parseRawEventsTab(arr('Raw_Events'), fallback.tabs.Raw_Events);
  const cleaningLog = parseCleaningLogTab(arr('Cleaning_Log'), fallback.tabs.Cleaning_Log);
  const sourceLog = parseSourceLogTab(arr('Source_Log'), fallback.tabs.Source_Log);

  // Also promote any newly synced Cleaned_Events / Event_Analysis rows not yet present in Outputs
  // so auto-collected website records appear immediately in Overview charts, NCR Map, and Evidences.
  const existingOutputIds = new Set(rawOutputs.map((o) => o.eventId.toUpperCase()));
  const verById = new Map(sourceVerification.map((v) => [v.eventId.toUpperCase(), v]));
  const analysisById = new Map(eventAnalysis.map((a) => [a.eventId.toUpperCase(), a]));
  const promotedOutputs: OutputRecord[] = [];
  for (const cleaned of cleanedEvents) {
    const idKey = cleaned.eventId.toUpperCase();
    if (!idKey || existingOutputIds.has(idKey)) continue;
    // Only promote newly auto-collected records (skip seed fallback Cleaned_Events when live Outputs loaded)
    const cameFromLiveCleaned = arr('Cleaned_Events').length > 0;
    if (!cameFromLiveCleaned) continue;
    existingOutputIds.add(idKey);
    const ver = verById.get(idKey);
    const ea = analysisById.get(idKey);
    const datePht = formatSheetDatePht(cleaned.timestampPht);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePht)) continue;
    promotedOutputs.push({
      eventId: cleaned.eventId,
      datePht,
      isp: cleaned.isp,
      city: cleaned.city,
      recordType: cleaned.recordType,
      sourceProfile: ver?.sourceProfile ?? 'UNCLASSIFIED',
      symptomCategory: cleaned.symptomCategory,
      prior7dCount: ea?.prior7dCount ?? 0,
      clusterFlag: ea?.thresholdMet ? 'Review Candidate' : 'Single / Below Threshold',
      severityBand: 'Unspecified',
      apPercent: null,
      verificationScore: ver?.passCount ?? 5,
      completenessPct: ver?.completenessPct ?? 62.5,
      supportStatus: ver?.supportOutcome ?? 'Documented report',
      notes: cleaned.notesSummary,
    });
  }
  const outputs = promotedOutputs.length > 0 ? [...promotedOutputs, ...rawOutputs] : rawOutputs;
  const kpis = computeLiveKpis(outputs, arr('KPIs'), fallback.tabs.KPIs);
  const narrativeReports = parseNarrativeReportsTab(
    arr('Narrative Reports'),
    fallback.tabs['Narrative Reports'],
  );

  return {
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : new Date().toISOString(),
    workbookTitle:
      typeof obj.workbookTitle === 'string' && obj.workbookTitle
        ? obj.workbookTitle
        : fallback.workbookTitle,
    periodCovered:
      typeof obj.periodCovered === 'string' && obj.periodCovered
        ? obj.periodCovered
        : fallback.periodCovered,
    areaCovered:
      typeof obj.areaCovered === 'string' && obj.areaCovered
        ? obj.areaCovered
        : fallback.areaCovered,
    ispsCovered: Array.isArray(obj.ispsCovered)
      ? (obj.ispsCovered as string[])
      : fallback.ispsCovered,
    tabs: {
      KPIs: kpis,
      IODA_Calculations: iodaCalculations,
      Outputs: outputs,
      Source_Verification: sourceVerification,
      Event_Analysis: eventAnalysis,
      Cleaned_Events: cleanedEvents,
      Raw_Events: rawEvents,
      Cleaning_Log: cleaningLog,
      Source_Log: sourceLog,
      'Narrative Reports': narrativeReports,
    },
  };
}

/**
 * Filters Outputs rows using search text, ISP, severity band, and city.
 */
export function filterOutputs(outputs: OutputRecord[], filters: DashboardFilterState): OutputRecord[] {
  const query = filters.search.trim().toLowerCase();
  return outputs.filter((row) => {
    if (filters.isp !== 'All' && row.isp !== filters.isp) return false;
    if (filters.severity !== 'All' && row.severityBand !== filters.severity) return false;
    if (filters.city !== 'All' && row.city !== filters.city) return false;
    if (!query) return true;
    return (
      asStr(row.eventId).toLowerCase().includes(query) ||
      asStr(row.city).toLowerCase().includes(query) ||
      asStr(row.isp).toLowerCase().includes(query) ||
      asStr(row.symptomCategory).toLowerCase().includes(query) ||
      asStr(row.supportStatus).toLowerCase().includes(query) ||
      asStr(row.notes).toLowerCase().includes(query)
    );
  });
}

/**
 * Computes NCR city x ISP breakdown sorted by total observed records descending,
 * including percentage share across all filtered outputs.
 */
export function computeCityBreakdown(outputs: OutputRecord[]): CityIspBreakdown[] {
  const totalAll = Math.max(1, outputs.length);
  const map = new Map<string, CityIspBreakdown>();
  for (const row of outputs) {
    const city = asStr(row.city, 'NCR Regional') || 'NCR Regional';
    const existing = map.get(city) ?? {
      city,
      Globe: 0,
      PLDT: 0,
      Converge: 0,
      total: 0,
      criticalOrMajor: 0,
      sharePct: 0,
    };
    if (row.isp === 'Globe' || row.isp === 'PLDT' || row.isp === 'Converge') {
      existing[row.isp] += 1;
    }
    existing.total += 1;
    if (row.severityBand === 'Critical' || row.severityBand === 'Major') {
      existing.criticalOrMajor += 1;
    }
    map.set(city, existing);
  }
  return Array.from(map.values())
    .map((item) => ({
      ...item,
      sharePct: Math.round((item.total / totalAll) * 1000) / 10,
    }))
    .sort((a, b) => b.total - a.total || a.city.localeCompare(b.city));
}

/**
 * Computes ISP summary counts and share percentages sorted descending.
 */
export function computeIspBreakdown(outputs: OutputRecord[]): IspSummaryItem[] {
  const isps: IspName[] = ['PLDT', 'Globe', 'Converge'];
  const total = Math.max(1, outputs.length);
  return isps
    .map((isp) => {
      const count = outputs.filter((r) => r.isp === isp).length;
      return {
        isp,
        count,
        sharePct: Math.round((count / total) * 100),
      };
    })
    .sort((a, b) => b.count - a.count || a.isp.localeCompare(b.isp));
}

/**
 * Builds a chronological timeline series with 3-point moving average from Outputs.
 */
export function computeTimelineSeries(outputs: OutputRecord[]): TimelinePoint[] {
  const byDate = new Map<string, number>();
  for (const row of outputs) {
    const rawDate = formatSheetDatePht(row?.datePht);
    if (!rawDate) continue;
    const dateKey = rawDate.slice(0, 10);
    const weight = Math.max(1, Number(row.prior7dCount) || 0);
    byDate.set(dateKey, (byDate.get(dateKey) ?? 0) + weight);
  }

  const sortedDates = Array.from(byDate.keys()).sort((a, b) => a.localeCompare(b));
  return sortedDates.map((isoDate, idx) => {
    const count = byDate.get(isoDate) ?? 0;
    const windowStart = Math.max(0, idx - 2);
    let sum = 0;
    let n = 0;
    for (let i = windowStart; i <= idx; i += 1) {
      sum += byDate.get(sortedDates[i]) ?? 0;
      n += 1;
    }
    const parsed = new Date(`${isoDate}T00:00:00`);
    const dateLabel = Number.isNaN(parsed.getTime())
      ? isoDate
      : parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return {
      isoDate,
      dateLabel,
      count,
      movingAvg: Math.round((sum / Math.max(1, n)) * 10) / 10,
    };
  });
}

/**
 * Filters Narrative Reports by city/topic keyword and month label.
 */
export function filterNarrativeReports(
  reports: NarrativeReport[],
  cityFilter: string,
  monthFilter: string,
): NarrativeReport[] {
  return reports.filter((rep) => {
    if (cityFilter !== 'All Cities') {
      const haystack = `${rep.title} ${rep.summary} ${rep.keyFindings.join(' ')}`.toLowerCase();
      const needle = cityFilter.toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    if (monthFilter !== 'All Months') {
      const parsed = new Date(`${rep.publishedDate}T00:00:00`);
      const monthName = Number.isNaN(parsed.getTime())
        ? ''
        : parsed.toLocaleDateString('en-US', { month: 'long' });
      if (monthName !== monthFilter) return false;
    }
    return true;
  });
}

/**
 * Extracts unique sorted list of cities present in Outputs.
 */
export function getDistinctCities(outputs: OutputRecord[]): string[] {
  return Array.from(
    new Set(outputs.map((o) => asStr(o.city)).filter((c) => c.length > 0)),
  ).sort((a, b) => a.localeCompare(b));
}
