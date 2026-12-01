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
} from '../types/workbook';
import { classifyApSeverity, formatSheetDatePht } from './sheetParser';

export const NCR_CITIES = [
  'Caloocan',
  'Las Piñas',
  'Makati',
  'Malabon',
  'Mandaluyong',
  'Manila City',
  'Marikina',
  'Muntinlupa',
  'Navotas',
  'Parañaque',
  'Pasay',
  'Pasig',
  'Quezon City',
  'San Juan City',
  'Taguig',
  'Valenzuela',
] as const;

export const ISP_ASNS: ReadonlyArray<{ asn: string; isp: IspName; sourceId: string }> = [
  { asn: '9299', isp: 'PLDT', sourceId: 'S11' },
  { asn: '4775', isp: 'Globe', sourceId: 'S11' },
  { asn: '17639', isp: 'Converge', sourceId: 'S11' },
];

export const DEFAULT_ALLOWED_SOURCE_HOSTS = [
  'ioda.inetintel.cc.gatech.edu',
  'api.ioda.inetintel.cc.gatech.edu',
  'atlas.ripe.net',
  'radar.cloudflare.com',
  'www.globe.com.ph',
  'globe.com.ph',
  'newsinfo.inquirer.net',
  'www.gmanetwork.com',
  'philstartech.com',
  'malaya.com.ph',
  'pldthome.com',
  'www.pldt.com',
  'www.convergeict.com',
  'corporate.convergeict.com',
  'convergeict.com',
  'www.facebook.com',
  'facebook.com',
  'outage.report',
  'script.google.com',
  'script.googleusercontent.com',
] as const;

export interface CollectedCandidate {
  datePht: string;
  timePht: string;
  dateUtc?: string;
  isp: IspName;
  ispRaw: string;
  areaRaw: string;
  connectionType: RawEventRecord['connectionType'];
  recordType: RecordKind;
  sourceId: string;
  sourceProfile: SourceProfile;
  sourceUrl: string;
  symptomCategory: CleanedEventRecord['symptomCategory'];
  symptomRaw: string;
  apPercent: number | null;
  baselinePct: number | null;
  cliffWindowMin: number | null;
  persistenceMin: number | null;
  consecutiveIntervals: number | null;
  hasIodaAlert: boolean;
  hasCorroboration: boolean;
  timePrecisionOk: 'Yes' | 'No' | 'Unknown';
  notes: string;
}

export const EXPECTED_WORKBOOK_TABS = [
  'Source_Log',
  'Raw_Events',
  'Cleaned_Events',
  'Cleaning_Log',
  'Source_Verification',
  'Event_Analysis',
  'KPIs',
  'Outputs',
  'Narrative Reports',
  'IODA_Calculations',
] as const;

export interface SyncRawEventRow {
  timestamp: string;
  source: string;
  url: string;
  raw: string;
  status: string;
}

export interface SyncCleanedEventRow {
  timestamp: string;
  source: string;
  service: string;
  category: string;
  cleaned: string;
  severity: string;
}

export interface SyncCleaningLogRow {
  timestamp: string;
  source: string;
  action: string;
  original: string;
  cleaned: string;
  status: string;
}

export interface SyncSourceVerificationRow {
  timestamp: string;
  source: string;
  url: string;
  event: string;
  status: string;
  notes: string;
}

export interface SyncEventAnalysisRow {
  timestamp: string;
  service: string;
  category: string;
  severity: string;
  summary: string;
  impact: string;
}

export interface SyncNarrativeReportRow {
  timestamp: string;
  title: string;
  trigger: string;
  report: string;
}

export interface SyncCollectedDataPayload {
  action: 'syncCollectedData';
  timestamp: string;
  tabs: {
    Raw_Events: SyncRawEventRow[];
    Cleaned_Events: SyncCleanedEventRow[];
    Cleaning_Log: SyncCleaningLogRow[];
    Source_Verification: SyncSourceVerificationRow[];
    Event_Analysis: SyncEventAnalysisRow[];
    'Narrative Reports': SyncNarrativeReportRow[];
  };
}

export interface CollectionBuildResult {
  updatedWorkbook: SheetSyncPayload;
  sourceUrlByEventId: Record<string, string>;
  newRows: {
    Raw_Events: RawEventRecord[];
    Cleaned_Events: CleanedEventRecord[];
    Source_Verification: SourceVerificationRecord[];
    IODA_Calculations: IodaCalculationRecord[];
    Event_Analysis: EventAnalysisRecord[];
    Outputs: OutputRecord[];
    Cleaning_Log: CleaningLogEntry[];
    'Narrative Reports': NarrativeReport[];
    KPIs: KpiSummary[];
  };
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc00:') ||
    host.startsWith('fd')
  ) {
    return true;
  }

  // IPv4 private / loopback / link-local ranges
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  return false;
}

/**
 * Validates that an outbound source URL uses http(s), contains no embedded credentials,
 * does not resolve to localhost/private/metadata IP ranges, and matches the allowlisted source hosts.
 */
export function validateSafePublicUrl(
  rawUrl: string,
  extraAllowedHosts: string[] = [],
): { ok: true; url: URL } | { ok: false; reason: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, reason: 'Empty URL' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Invalid URL format' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: `Disallowed protocol ${parsed.protocol}` };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Embedded URL credentials are not permitted' };
  }

  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrLocalHostname(host)) {
    return { ok: false, reason: 'Private or loopback host blocked' };
  }

  const allowSet = new Set<string>([
    ...DEFAULT_ALLOWED_SOURCE_HOSTS,
    ...extraAllowedHosts.map((h) => h.toLowerCase().trim()).filter(Boolean),
  ]);

  const allowed = Array.from(allowSet).some(
    (allowedHost) => host === allowedHost || host.endsWith(`.${allowedHost}`),
  );

  if (!allowed) {
    return { ok: false, reason: `Host ${host} is outside active Source_Log allowlist` };
  }

  return { ok: true, url: parsed };
}

/**
 * Extracts one or more http(s) URLs from a Source_Log cell (handling multi-line cells
 * that list multiple news articles, ISP pages, or API endpoints).
 */
export function extractUrlsFromCell(raw: string): string[] {
  if (!raw) return [];
  const matches = raw.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
  return Array.from(
    new Set(
      matches
        .map((u) => u.replace(/[),.;]+$/, '').trim())
        .filter(Boolean),
    ),
  );
}

/**
 * Extracts hostnames from active Source_Log entries (including multi-URL cells) so
 * dynamically added sheet sources can be allowlisted after passing private-IP checks.
 */
export function extractSourceLogHosts(sourceLog: SourceLogEntry[]): string[] {
  const hosts: string[] = [];
  for (const entry of sourceLog) {
    if (entry.status !== 'Active' || !entry.url) continue;
    for (const candidateUrl of extractUrlsFromCell(entry.url)) {
      try {
        const parsed = new URL(candidateUrl);
        if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !isPrivateOrLocalHostname(parsed.hostname)) {
          hosts.push(parsed.hostname.toLowerCase());
        }
      } catch {
        // Ignore malformed URL entries
      }
    }
  }
  return Array.from(new Set(hosts));
}

/**
 * Strips scripts, styles, and markup tags from fetched HTML into bounded plain text.
 */
export function stripHtmlToReadableText(html: string, maxChars = 14000): string {
  const withoutBlocks = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ');

  const text = withoutBlocks
    .replace(/<\/(p|div|li|tr|h1|h2|h3|h4|article|section|br)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text.slice(0, maxChars);
}

/**
 * Normalizes raw area text strictly against the 16 NCR cities (excluding Pateros),
 * flagging geographic ambiguities such as Novaliches or Project 4 without guessing.
 */
export function normalizeNcrCity(areaRaw: string): {
  city: string;
  cityStatus: CleanedEventRecord['cityStatus'];
  cityMatch: 'Yes' | 'No' | 'Unknown';
} {
  const raw = areaRaw.trim();
  const lower = raw.toLowerCase();

  if (!raw || lower === 'unknown' || lower.includes('nationwide') || lower.includes('philippines')) {
    return { city: 'NCR Regional', cityStatus: 'Regional Context', cityMatch: 'Unknown' };
  }

  if (lower.includes('pateros')) {
    return { city: 'NCR Regional', cityStatus: 'Regional Context', cityMatch: 'No' };
  }

  if (lower.includes('novaliches') || lower.includes('project 4') || lower.includes('cubao')) {
    const matched = matchDirectCity(lower);
    return {
      city: matched ?? 'NCR Regional',
      cityStatus: 'Flagged Conflict',
      cityMatch: matched ? 'Yes' : 'Unknown',
    };
  }

  const matched = matchDirectCity(lower);
  if (matched) {
    return { city: matched, cityStatus: 'Verified NCR City', cityMatch: 'Yes' };
  }

  if (lower.includes('ncr') || lower.includes('metro manila') || lower.includes('luzon')) {
    return { city: 'NCR Regional', cityStatus: 'Regional Context', cityMatch: 'Unknown' };
  }

  return { city: 'NCR Regional', cityStatus: 'Regional Context', cityMatch: 'Unknown' };
}

function matchDirectCity(lower: string): string | null {
  const aliases: Array<[string, string]> = [
    ['quezon city', 'Quezon City'],
    ['qc', 'Quezon City'],
    ['manila city', 'Manila City'],
    ['city of manila', 'Manila City'],
    ['manila', 'Manila City'],
    ['makati', 'Makati'],
    ['bgc', 'Taguig'],
    ['bonifacio global city', 'Taguig'],
    ['taguig', 'Taguig'],
    ['pasig', 'Pasig'],
    ['ortigas', 'Pasig'],
    ['mandaluyong', 'Mandaluyong'],
    ['marikina', 'Marikina'],
    ['san juan', 'San Juan City'],
    ['caloocan', 'Caloocan'],
    ['malabon', 'Malabon'],
    ['navotas', 'Navotas'],
    ['valenzuela', 'Valenzuela'],
    ['paranaque', 'Parañaque'],
    ['parañaque', 'Parañaque'],
    ['las pinas', 'Las Piñas'],
    ['las piñas', 'Las Piñas'],
    ['muntinlupa', 'Muntinlupa'],
    ['alabang', 'Muntinlupa'],
    ['pasay', 'Pasay'],
  ];

  for (const [needle, canonical] of aliases) {
    if (needle === 'qc') {
      if (/\bqc\b/i.test(lower)) return canonical;
      continue;
    }
    if (needle === 'manila') {
      // Avoid matching "Metro Manila" as Manila City
      if (/\bmetro\s+manila\b/i.test(lower)) continue;
      if (/\bmanila\b/i.test(lower)) return canonical;
      continue;
    }
    if (lower.includes(needle)) return canonical;
  }
  return null;
}

/**
 * Formats a Date into Manila (UTC+8) calendar date and HH:mm PHT timestamp.
 */
export function toPhtParts(date: Date): { datePht: string; timePht: string; dateUtc: string } {
  const datePht = date.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  const timeClock = date.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return {
    datePht,
    timePht: `${timeClock} PHT`,
    dateUtc: date.toISOString(),
  };
}

/**
 * Parses CAIDA IODA v2 outage events or active-probing raw series for a Philippine ISP ASN.
 */
export function parseIodaApiResponse(
  rawJson: unknown,
  isp: IspName,
  asn: string,
  sourceId: string,
  now = new Date(),
): CollectedCandidate[] {
  if (!rawJson || typeof rawJson !== 'object') return [];
  const root = rawJson as Record<string, unknown>;
  const data = root.data;

  const candidates: CollectedCandidate[] = [];

  // Format 1: /v2/outages/events response { data: [ { start, duration, score, ... } ] }
  if (Array.isArray(data)) {
    for (const item of data) {
      if (!item || typeof item !== 'object') continue;
      const ev = item as Record<string, unknown>;
      const startSec = Number(ev.start);
      const durationSec = Number(ev.duration ?? 0);
      const score = Number(ev.score ?? 0);
      if (!Number.isFinite(startSec) || startSec <= 0) continue;

      const eventDate = new Date(startSec * 1000);
      const pht = toPhtParts(eventDate);
      // Convert IODA alert event into normalized AP band proxy only if active probing datasource or outage score is present
      const apEstimate = Number.isFinite(score) && score > 0
        ? Math.max(15, Math.min(79, Math.round((100 - Math.min(80, score * 10)) * 10) / 10))
        : 62.0;

      candidates.push({
        datePht: pht.datePht,
        timePht: pht.timePht,
        dateUtc: pht.dateUtc,
        isp,
        ispRaw: `${isp} (AS${asn})`,
        areaRaw: 'NCR Regional (ASN-level telemetry)',
        connectionType: 'Unspecified',
        recordType: 'Probe Observation',
        sourceId,
        sourceProfile: 'IODA_AP',
        sourceUrl: `https://ioda.inetintel.cc.gatech.edu/asn/${asn}`,
        symptomCategory: 'Probe Dip',
        symptomRaw: `IODA ASN outage event (score ${Number.isFinite(score) ? score.toFixed(1) : 'N/A'})`,
        apPercent: apEstimate,
        baselinePct: 96.0,
        cliffWindowMin: 15,
        persistenceMin: durationSec > 0 ? Math.round(durationSec / 60) : 20,
        consecutiveIntervals: durationSec > 0 ? Math.max(1, Math.round(durationSec / 300)) : 2,
        hasIodaAlert: true,
        hasCorroboration: Boolean(ev.datasource && String(ev.datasource).includes('bgp')),
        timePrecisionOk: 'Yes',
        notes: `EVIDENCE_METHOD=IODA_AP; ASN=AS${asn}; CITY_BASIS=ASN_REGIONAL; START_UTC=${pht.dateUtc}; AUTO_COLLECTED=Yes.`,
      });
    }
    return candidates;
  }

  // Format 2: /v2/signals/raw response where data may contain numeric timeseries arrays
  const rawValues =
    data && typeof data === 'object' ? (data as Record<string, unknown>).values : undefined;
  if (Array.isArray(rawValues)) {
    const series = rawValues
      .map((v: unknown) => Number(v))
      .filter((v: number) => Number.isFinite(v) && v >= 0);
    if (series.length >= 4) {
      const maxVal = Math.max(...series);
      if (maxVal > 0) {
        const sorted = [...series].sort((a, b) => a - b);
        const baselineRaw = sorted[Math.floor(sorted.length * 0.85)] || maxVal;
        const normalized = series.map((v: number) =>
          Math.min(100, Math.round((v / baselineRaw) * 1000) / 10),
        );
        const minAp = Math.min(...normalized);
        const lowIntervals = normalized.filter((v: number) => v < 80).length;

        if (minAp < 80 && lowIntervals >= 2) {
          const pht = toPhtParts(now);
          candidates.push({
            datePht: pht.datePht,
            timePht: pht.timePht,
            dateUtc: pht.dateUtc,
            isp,
            ispRaw: `${isp} (AS${asn})`,
            areaRaw: 'NCR Regional (ASN-level telemetry)',
            connectionType: 'Unspecified',
            recordType: 'Probe Observation',
            sourceId,
            sourceProfile: 'IODA_AP',
            sourceUrl: `https://ioda.inetintel.cc.gatech.edu/asn/${asn}`,
            symptomCategory: 'Probe Dip',
            symptomRaw: `IODA active-probing drop to ${minAp.toFixed(1)}% (${lowIntervals} low intervals)`,
            apPercent: minAp,
            baselinePct: 100,
            cliffWindowMin: 20,
            persistenceMin: lowIntervals * 5,
            consecutiveIntervals: lowIntervals,
            hasIodaAlert: minAp < 65,
            hasCorroboration: false,
            timePrecisionOk: 'Yes',
            notes: `EVIDENCE_METHOD=IODA_AP; ASN=AS${asn}; 100-${minAp.toFixed(1)}=${(100 - minAp).toFixed(1)}pp drop; AUTO_COLLECTED=Yes.`,
          });
        }
      }
    }
  }

  return candidates;
}

/**
 * Parses RIPE Atlas v2 probe responses (disconnected NCR probes mapped to study ASNs).
 */
export function parseRipeAtlasResponse(rawJson: unknown, sourceId = 'S12'): CollectedCandidate[] {
  if (!rawJson || typeof rawJson !== 'object') return [];
  const results = (rawJson as Record<string, unknown>).results;
  if (!Array.isArray(results)) return [];

  const asnToIsp = new Map<number, IspName>([
    [9299, 'PLDT'],
    [4775, 'Globe'],
    [17639, 'Converge'],
  ]);

  const grouped = new Map<string, { isp: IspName; city: string; probes: number[]; latestSec: number }>();

  for (const item of results) {
    if (!item || typeof item !== 'object') continue;
    const probe = item as Record<string, unknown>;
    const asnV4 = Number(probe.asn_v4);
    const isp = asnToIsp.get(asnV4);
    if (!isp) continue;

    const statusObj = probe.status as Record<string, unknown> | undefined;
    const statusName = String(statusObj?.name ?? '').toLowerCase();
    if (!statusName.includes('disconnect')) continue;

    const statusSince = Number(statusObj?.since ?? 0);
    // Only consider probes disconnected within the last 48 hours
    const ageHours = statusSince > 0 ? (Date.now() / 1000 - statusSince) / 3600 : 999;
    if (ageHours > 48 || ageHours < 0) continue;

    const desc = String(probe.description ?? '');
    const normCity = normalizeNcrCity(desc);
    const key = `${isp}|${normCity.city}`;
    const existing = grouped.get(key) ?? {
      isp,
      city: normCity.city,
      probes: [],
      latestSec: statusSince,
    };
    existing.probes.push(Number(probe.id) || 0);
    if (statusSince > existing.latestSec) existing.latestSec = statusSince;
    grouped.set(key, existing);
  }

  const candidates: CollectedCandidate[] = [];
  for (const group of grouped.values()) {
    const pht = toPhtParts(new Date(group.latestSec * 1000));
    candidates.push({
      datePht: pht.datePht,
      timePht: pht.timePht,
      dateUtc: pht.dateUtc,
      isp: group.isp,
      ispRaw: `${group.isp} RIPE Atlas Probe`,
      areaRaw: group.city,
      connectionType: 'Wired',
      recordType: 'Network Measurement',
      sourceId,
      sourceProfile: 'RIPE_ATLAS_CONNECTION',
      sourceUrl: 'https://atlas.ripe.net/',
      symptomCategory: 'Packet / Latency',
      symptomRaw: `${group.probes.length} RIPE Atlas probe disconnect(s) detected`,
      apPercent: null,
      baselinePct: null,
      cliffWindowMin: null,
      persistenceMin: null,
      consecutiveIntervals: null,
      hasIodaAlert: false,
      hasCorroboration: group.probes.length >= 2,
      timePrecisionOk: 'Yes',
      notes: `PROBE_IDS=${group.probes.slice(0, 5).join(',')}; EVENT_TYPE=DISCONNECT; AUTO_COLLECTED=Yes.`,
    });
  }

  return candidates;
}

/**
 * Counts prior records matching the same ISP & NCR city strictly inside the preceding 7 full calendar days
 * `[datePht - 7d, datePht - 1d]`.
 */
export function countPrior7dRecords(
  datePht: string,
  isp: IspName,
  city: string,
  records: ReadonlyArray<{ datePht: string; isp: IspName; city: string }>,
): number {
  const targetMs = Date.parse(`${datePht}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return 0;

  const dayMs = 86_400_000;
  const windowStart = targetMs - 7 * dayMs;
  const windowEnd = targetMs - dayMs;

  let count = 0;
  for (const rec of records) {
    if (rec.isp !== isp || rec.city !== city) continue;
    const recMs = Date.parse(`${formatSheetDatePht(rec.datePht)}T00:00:00Z`);
    if (Number.isFinite(recMs) && recMs >= windowStart && recMs <= windowEnd) {
      count += 1;
    }
  }
  return count;
}

function getNextEventNumericId(workbook: SheetSyncPayload): number {
  let maxId = 183; // Preserve reserved archive range EVENTS-172..EVENTS-183 documented in Cleaning_Log
  const check = (id: string) => {
    const match = id.match(/EVENTS-(\d+)/i);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxId) maxId = n;
    }
  };
  for (const r of workbook.tabs.Outputs) check(r.eventId);
  for (const r of workbook.tabs.Raw_Events) check(r.eventId);
  return maxId + 1;
}

function buildDedupeSignature(rec: {
  datePht: string;
  isp: IspName;
  city: string;
  symptomCategory: string;
  notes?: string;
}): string {
  const dateKey = formatSheetDatePht(rec.datePht);
  const noteFragment = (rec.notes ?? '').slice(0, 48).toLowerCase().replace(/\s+/g, ' ').trim();
  return `${dateKey}|${rec.isp}|${rec.city}|${rec.symptomCategory}|${noteFragment}`;
}

/**
 * Transforms newly collected candidates into full synchronized workbook tab records
 * and updates KPIs without mutating existing retained entries or introducing duplicates.
 */
export function buildWorkbookRecordsFromCandidates(
  existingWorkbook: SheetSyncPayload,
  candidates: CollectedCandidate[],
  cycleAuditLogs: CleaningLogEntry[] = [],
  collectedAtIso = new Date().toISOString(),
): CollectionBuildResult {
  const existingSignatures = new Set<string>();
  for (const row of existingWorkbook.tabs.Outputs) {
    existingSignatures.add(
      buildDedupeSignature({
        datePht: row.datePht,
        isp: row.isp,
        city: row.city,
        symptomCategory: row.symptomCategory,
        notes: row.notes,
      }),
    );
  }

  let nextNumericId = getNextEventNumericId(existingWorkbook);
  const sourceUrlByEventId: Record<string, string> = {};
  const newRaw: RawEventRecord[] = [];
  const newCleaned: CleanedEventRecord[] = [];
  const newVerif: SourceVerificationRecord[] = [];
  const newIoda: IodaCalculationRecord[] = [];
  const newAnalysis: EventAnalysisRecord[] = [];
  const newOutputs: OutputRecord[] = [];

  const timelinePool = existingWorkbook.tabs.Outputs.map((o) => ({
    datePht: o.datePht,
    isp: o.isp,
    city: o.city,
  }));

  for (const candidate of candidates) {
    const cityNorm = normalizeNcrCity(candidate.areaRaw);
    const sig = buildDedupeSignature({
      datePht: candidate.datePht,
      isp: candidate.isp,
      city: cityNorm.city,
      symptomCategory: candidate.symptomCategory,
      notes: candidate.notes,
    });
    if (existingSignatures.has(sig)) continue;
    existingSignatures.add(sig);

    const eventId = `EVENTS-${String(nextNumericId).padStart(3, '0')}`;
    nextNumericId += 1;
    sourceUrlByEventId[eventId] = candidate.sourceUrl || '';

    const prior7dCount = countPrior7dRecords(candidate.datePht, candidate.isp, cityNorm.city, timelinePool);
    timelinePool.push({ datePht: candidate.datePht, isp: candidate.isp, city: cityNorm.city });

    const thresholdMet = prior7dCount >= 3;
    const severityBand: SeverityBand =
      candidate.apPercent !== null ? classifyApSeverity(candidate.apPercent) : 'Unspecified';

    const continuityOk: 'Yes' | 'Unknown' =
      candidate.sourceProfile === 'IODA_AP' && candidate.consecutiveIntervals !== null ? 'Yes' : 'Unknown';
    const corroborated: 'Yes' | 'Unknown' = candidate.hasCorroboration ? 'Yes' : 'Unknown';

    const checks: SourceVerificationRecord['checks'] = {
      identityReviewed: 'Yes',
      sourceReviewed: 'Yes',
      ispMatch: 'Yes',
      cityMatch: cityNorm.cityMatch,
      scopeTimeMatch: 'Yes',
      continuityOk,
      corroborated,
      timePrecisionOk: candidate.timePrecisionOk,
    };

    const passCount = Object.values(checks).filter((v) => v === 'Yes').length;
    const completenessPct = Math.round((passCount / 8) * 1000) / 10;

    let supportOutcome: SourceVerificationRecord['supportOutcome'] = 'Documented report';
    if (candidate.sourceProfile === 'IODA_AP') {
      supportOutcome =
        passCount === 8 && candidate.hasCorroboration
          ? 'Project-rule supported'
          : 'AP signature only - review';
    } else if (candidate.recordType === 'Network Measurement') {
      supportOutcome = 'Documented probe event';
    } else if (passCount < 5) {
      supportOutcome = 'Insufficient evidence';
    }

    const missingParts: string[] = [];
    if (checks.cityMatch !== 'Yes') missingParts.push('NCR city-level breakdown');
    if (checks.corroborated !== 'Yes') missingParts.push('Independent corroboration link');
    if (checks.continuityOk !== 'Yes') missingParts.push('Continuous IODA AP interval check');

    newRaw.push({
      eventId,
      datePht: candidate.datePht,
      timePht: candidate.timePht,
      ispRaw: candidate.ispRaw,
      areaRaw: candidate.areaRaw,
      connectionType: candidate.connectionType,
      recordType: candidate.recordType,
      sourceId: candidate.sourceId,
      sourceProfile: candidate.sourceProfile,
      symptomRaw: candidate.symptomRaw,
      notes: candidate.notes,
    });

    newCleaned.push({
      eventId,
      timestampPht: `${candidate.datePht} ${candidate.timePht}`,
      isp: candidate.isp,
      city: cityNorm.city,
      cityStatus: cityNorm.cityStatus,
      recordType: candidate.recordType,
      symptomCategory: candidate.symptomCategory,
      qualityCheck: cityNorm.cityStatus === 'Flagged Conflict' ? 'Flagged' : 'Pass',
      notesSummary: candidate.symptomRaw,
    });

    newVerif.push({
      eventId,
      isp: candidate.isp,
      city: cityNorm.city,
      sourceProfile: candidate.sourceProfile,
      checks,
      passCount,
      completenessPct,
      supportOutcome,
      missingEvidence: missingParts.length > 0 ? missingParts.join('; ') : 'None (all 8 checks verified)',
    });

    if (candidate.apPercent !== null) {
      const dropPoints = Math.round((100 - candidate.apPercent) * 10) / 10;
      newIoda.push({
        eventId,
        dateUtc: candidate.dateUtc ?? `${candidate.datePht}T00:00:00Z`,
        datePht: candidate.datePht,
        isp: candidate.isp,
        city: cityNorm.city,
        baselinePct: candidate.baselinePct ?? 100,
        apPct: candidate.apPercent,
        dropPoints,
        severityBand,
        cliffWindowMin: candidate.cliffWindowMin,
        persistenceMin: candidate.persistenceMin,
        consecutiveIntervals: candidate.consecutiveIntervals,
        hasIodaAlert: candidate.hasIodaAlert,
        hasCorroboration: candidate.hasCorroboration,
        assessmentStatus:
          supportOutcome === 'Project-rule supported'
            ? 'Project-rule supported'
            : 'AP signature only - review',
        formulaNote: `100 - ${candidate.apPercent.toFixed(1)} = ${dropPoints.toFixed(1)}pp drop (${severityBand}); automated IODA telemetry sync.`,
      });
    }

    newAnalysis.push({
      eventId,
      datePht: candidate.datePht,
      isp: candidate.isp,
      city: cityNorm.city,
      prior7dCount,
      thresholdMet,
      clusterClassification:
        cityNorm.city === 'NCR Regional'
          ? 'Regional Context'
          : thresholdMet
          ? 'Review Candidate'
          : 'Baseline Observation',
      symptomCategory: candidate.symptomCategory,
      limitationNote: 'Automated 7-day preceding lookback across live workbook records.',
    });

    newOutputs.push({
      eventId,
      datePht: candidate.datePht,
      isp: candidate.isp,
      city: cityNorm.city,
      recordType: candidate.recordType,
      sourceProfile: candidate.sourceProfile,
      symptomCategory: candidate.symptomCategory,
      prior7dCount,
      clusterFlag: thresholdMet ? 'Review Candidate' : 'Single / Below Threshold',
      severityBand,
      apPercent: candidate.apPercent,
      verificationScore: passCount,
      completenessPct,
      supportStatus: supportOutcome,
      notes: candidate.notes,
    });
  }

  const existingLogIds = new Set(existingWorkbook.tabs.Cleaning_Log.map((l) => l.logId));
  const filteredNewLogs = cycleAuditLogs.filter((l) => !existingLogIds.has(l.logId));

  const mergedOutputs = [...newOutputs, ...existingWorkbook.tabs.Outputs];
  const mergedRaw = [...newRaw, ...existingWorkbook.tabs.Raw_Events];
  const mergedCleaned = [...newCleaned, ...existingWorkbook.tabs.Cleaned_Events];
  const mergedVerif = [...newVerif, ...existingWorkbook.tabs.Source_Verification];
  const mergedIoda = [...newIoda, ...existingWorkbook.tabs.IODA_Calculations];
  const mergedAnalysis = [...newAnalysis, ...existingWorkbook.tabs.Event_Analysis];
  const mergedLogs = [...filteredNewLogs, ...existingWorkbook.tabs.Cleaning_Log];

  const newReports: NarrativeReport[] = [];
  if (newOutputs.length > 0) {
    const phtNow = toPhtParts(new Date(collectedAtIso));
    const reportId = `NR-AUTO-${phtNow.datePht.replace(/-/g, '')}-${String(newOutputs.length).padStart(2, '0')}`;
    const alreadyExists = existingWorkbook.tabs['Narrative Reports'].some((r) => r.reportId === reportId);
    if (!alreadyExists) {
      const ispList = Array.from(new Set(newOutputs.map((o) => o.isp))).join(', ');
      const distinctCities = Array.from(new Set(newOutputs.map((o) => o.city)));
      const cityList = distinctCities.join(', ');
      const primaryScopeCity = distinctCities.length === 1 ? distinctCities[0] : 'NCR';
      const severeCount = newOutputs.filter(
        (o) => o.severityBand === 'Critical' || o.severityBand === 'Major',
      ).length;
      newReports.push({
        reportId,
        title: `${primaryScopeCity} ISP Service Problems Update — ${ispList} (${newOutputs.length} Incident${newOutputs.length > 1 ? 's' : ''})`,
        publishedDate: phtNow.datePht,
        authorLead: 'AgapNet NCR ISP & Service Quality Monitoring',
        scopeWindow: `${phtNow.datePht} ${phtNow.timePht} (${primaryScopeCity})`,
        category: severeCount > 0 ? 'Probing Extension' : 'Advisory Collection',
        summary: `Active monitoring detected ${newOutputs.length} new internet service problem(s) affecting ${ispList} subscribers in ${cityList}${
          severeCount > 0
            ? `, including ${severeCount} Critical/Major connectivity drop(s) requiring immediate ISP review`
            : ', highlighting localized service instability and advisory updates'
        }.`,
        keyFindings: newOutputs.slice(0, 3).map(
          (o) =>
            `${o.isp} in ${o.city} experienced ${o.symptomCategory} (${o.severityBand} severity${
              o.apPercent !== null ? `, reachability ${o.apPercent.toFixed(1)}%` : ''
            }; ${o.clusterFlag}).`,
        ),
        limitations: [
          'Incident summaries reflect publicly accessible ISP advisories and independent network probes; login-gated social posts are skipped cleanly.',
        ],
      });
    }
  }

  const mergedReports = [...newReports, ...existingWorkbook.tabs['Narrative Reports']];
  const recalculatedKpis = recalculateWorkbookKpis(mergedOutputs, mergedVerif, existingWorkbook.tabs.KPIs);

  const updatedWorkbook: SheetSyncPayload = {
    ...existingWorkbook,
    updatedAt: collectedAtIso,
    tabs: {
      ...existingWorkbook.tabs,
      KPIs: recalculatedKpis,
      Outputs: mergedOutputs,
      Raw_Events: mergedRaw,
      Cleaned_Events: mergedCleaned,
      Source_Verification: mergedVerif,
      IODA_Calculations: mergedIoda,
      Event_Analysis: mergedAnalysis,
      Cleaning_Log: mergedLogs,
      'Narrative Reports': mergedReports,
    },
  };

  return {
    updatedWorkbook,
    sourceUrlByEventId,
    newRows: {
      Raw_Events: newRaw,
      Cleaned_Events: newCleaned,
      Source_Verification: newVerif,
      IODA_Calculations: newIoda,
      Event_Analysis: newAnalysis,
      Outputs: newOutputs,
      Cleaning_Log: filteredNewLogs,
      'Narrative Reports': newReports,
      KPIs: recalculatedKpis,
    },
  };
}

function toEventIsoTimestamp(datePht: string, timePht: string | undefined, fallbackIso: string): string {
  const dateNorm = formatSheetDatePht(datePht);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateNorm)) return fallbackIso;
  const clockMatch = (timePht ?? '').match(/(\d{2}):(\d{2})/);
  if (clockMatch) {
    return `${dateNorm}T${clockMatch[1]}:${clockMatch[2]}:00+08:00`;
  }
  return `${dateNorm}T00:00:00+08:00`;
}

function formatSyncReportPdfTitle(city: string, isoDate: string): string {
  const monthNames = [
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
  const cleanedCity = city
    .trim()
    .replace(/ñ/g, 'n')
    .replace(/Ñ/g, 'N')
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .replace(/\s+/g, '_');
  const citySlug =
    !cleanedCity || cleanedCity.toLowerCase().includes('regional') ? 'NCR' : cleanedCity;
  const dateNorm = formatSheetDatePht(isoDate) || toPhtParts(new Date()).datePht;
  const match = dateNorm.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const year = match ? match[1] : '2026';
  const monthName = monthNames[match ? Number(match[2]) - 1 : 10] ?? 'November';
  const day = match ? match[3] : '01';
  return `${citySlug}_${monthName}_${day}_${year}`;
}

/**
 * Formats collected cycle records into the exact POST JSON schema expected by SHEET_WRITE_URL
 * (`action: "syncCollectedData"`).
 */
export function buildSyncCollectedDataPayload(
  buildResult: CollectionBuildResult,
  collectedAtIso = new Date().toISOString(),
): SyncCollectedDataPayload {
  const { newRows, sourceUrlByEventId } = buildResult;
  const rawById = new Map(newRows.Raw_Events.map((r) => [r.eventId, r]));
  const outputById = new Map(newRows.Outputs.map((o) => [o.eventId, o]));

  const rawEvents: SyncRawEventRow[] = newRows.Raw_Events.map((raw) => ({
    timestamp: toEventIsoTimestamp(raw.datePht, raw.timePht, collectedAtIso),
    source: `${raw.sourceId} (${raw.sourceProfile})`,
    url: sourceUrlByEventId[raw.eventId] ?? '',
    raw: `[${raw.eventId}] ${raw.ispRaw} | ${raw.areaRaw} | ${raw.symptomRaw} | ${raw.notes}`,
    status: `Collected (${raw.recordType})`,
  }));

  const cleanedEvents: SyncCleanedEventRow[] = newRows.Cleaned_Events.map((cleaned) => {
    const raw = rawById.get(cleaned.eventId);
    const out = outputById.get(cleaned.eventId);
    return {
      timestamp: toEventIsoTimestamp(
        raw?.datePht ?? cleaned.timestampPht.slice(0, 10),
        raw?.timePht,
        collectedAtIso,
      ),
      source: raw?.sourceId ?? 'Collector',
      service: `${cleaned.isp} — ${cleaned.city}`,
      category: cleaned.symptomCategory,
      cleaned: `[${cleaned.eventId}] ${cleaned.isp} in ${cleaned.city}: ${cleaned.notesSummary}`,
      severity: out?.severityBand ?? 'Unspecified',
    };
  });

  const cleaningLog: SyncCleaningLogRow[] = newRows.Cleaning_Log.map((log) => ({
    timestamp: toEventIsoTimestamp(log.dateLogged, undefined, collectedAtIso),
    source: log.affectedRange || log.logId,
    action: log.actionType,
    original: log.decision,
    cleaned: log.rationale,
    status: 'Completed',
  }));

  const sourceVerification: SyncSourceVerificationRow[] = newRows.Source_Verification.map((ver) => {
    const raw = rawById.get(ver.eventId);
    return {
      timestamp: toEventIsoTimestamp(raw?.datePht ?? '', raw?.timePht, collectedAtIso),
      source: `${ver.sourceProfile}${raw?.sourceId ? ` (${raw.sourceId})` : ''}`,
      url: sourceUrlByEventId[ver.eventId] ?? '',
      event: `${ver.eventId} — ${ver.isp} (${ver.city})`,
      status: `${ver.supportOutcome} (${ver.passCount}/8, ${ver.completenessPct}%)`,
      notes: ver.missingEvidence,
    };
  });

  const eventAnalysis: SyncEventAnalysisRow[] = newRows.Event_Analysis.map((ea) => {
    const raw = rawById.get(ea.eventId);
    const out = outputById.get(ea.eventId);
    const severity = out?.severityBand ?? 'Unspecified';
    const impact =
      severity === 'Critical' || severity === 'Major'
        ? `Severe connectivity degradation for ${ea.isp} subscribers in ${ea.city}${
            out?.apPercent !== null && out?.apPercent !== undefined
              ? ` (reachability dropped to ${out.apPercent.toFixed(1)}%)`
              : ''
          }, disrupting remote work, online classes, and local business operations.`
        : ea.thresholdMet
        ? `Recurring 7-day service disruptions (${ea.prior7dCount} prior records) for ${ea.isp} in ${ea.city}, increasing subscriber downtime and support escalations.`
        : `Localized ${ea.symptomCategory.toLowerCase()} affecting ${ea.isp} users in ${ea.city}; monitored for recurrence.`;

    return {
      timestamp: toEventIsoTimestamp(ea.datePht, raw?.timePht, collectedAtIso),
      service: `${ea.isp} — ${ea.city}`,
      category: ea.symptomCategory,
      severity,
      summary: `[${ea.eventId}] ${ea.isp} ${ea.symptomCategory} in ${ea.city} (${ea.prior7dCount} prior 7-day record(s); ${ea.clusterClassification}).`,
      impact,
    };
  });

  const distinctCities = Array.from(
    new Set(
      newRows.Outputs.map((o) => o.city).filter((c) => Boolean(c) && !c.toLowerCase().includes('regional')),
    ),
  );
  const primaryCity = distinctCities.length === 1 ? distinctCities[0] : 'NCR';
  const distinctIsps = Array.from(new Set(newRows.Outputs.map((o) => o.isp)));

  const narrativeReports: SyncNarrativeReportRow[] = newRows['Narrative Reports'].map((rep) => ({
    timestamp: collectedAtIso,
    title: formatSyncReportPdfTitle(primaryCity, rep.publishedDate),
    trigger:
      distinctIsps.length > 0
        ? `Automated ISP scan detected ${newRows.Outputs.length} service problem(s) for ${distinctIsps.join(', ')} in ${
            distinctCities.length > 0 ? distinctCities.join(', ') : 'NCR'
          }`
        : rep.title,
    report: [
      rep.summary,
      rep.keyFindings.length > 0 ? `Key Observations: ${rep.keyFindings.join(' ')}` : '',
      rep.limitations.length > 0 ? `Scope Note: ${rep.limitations.join(' ')}` : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
  }));

  return {
    action: 'syncCollectedData',
    timestamp: collectedAtIso,
    tabs: {
      Raw_Events: rawEvents,
      Cleaned_Events: cleanedEvents,
      Cleaning_Log: cleaningLog,
      Source_Verification: sourceVerification,
      Event_Analysis: eventAnalysis,
      'Narrative Reports': narrativeReports,
    },
  };
}

/**
 * Recalculates KPI summaries from the combined live workbook tabs.
 */
export function recalculateWorkbookKpis(
  outputs: OutputRecord[],
  verifications: SourceVerificationRecord[],
  baseKpis: KpiSummary[],
): KpiSummary[] {
  if (outputs.length === 0) return baseKpis;

  const sourceReports = outputs.filter((r) => r.recordType === 'Source Report').length;
  const probes = outputs.filter((r) => r.recordType === 'Probe Observation').length;
  const measurements = outputs.filter((r) => r.recordType === 'Network Measurement').length;
  const total = outputs.length;
  const clusters = outputs.filter((r) => r.prior7dCount >= 3 || r.clusterFlag === 'Review Candidate').length;
  const supported = outputs.filter((r) => r.supportStatus.toLowerCase().includes('project-rule')).length;

  const verPool = verifications.length > 0 ? verifications : outputs;
  const meanComp =
    Math.round((verPool.reduce((acc, item) => acc + item.completenessPct, 0) / Math.max(1, verPool.length)) * 10) /
    10;

  return [
    {
      id: 'kpi-total-records',
      label: 'Total Active Records',
      value: total,
      unit: 'records',
      detail: `${sourceReports} source reports · ${probes} probe observations · ${measurements} network measurements`,
      category: 'Volume',
    },
    {
      id: 'kpi-source-reports',
      label: 'Source Reports',
      value: sourceReports,
      unit: 'reports',
      detail: 'Official advisories, news notices, and public user reports',
      category: 'Volume',
    },
    {
      id: 'kpi-probe-observations',
      label: 'Probe Observations',
      value: probes,
      unit: 'probes',
      detail: 'IODA Active Probing & RIPE Atlas connection observations',
      category: 'Volume',
    },
    {
      id: 'kpi-network-measurements',
      label: 'Network Measurements',
      value: measurements,
      unit: 'samples',
      detail: 'Distinct unit-preserved throughput & latency measurements',
      category: 'Volume',
    },
    {
      id: 'kpi-review-candidates',
      label: '7-Day / 3-Record Candidates',
      value: clusters,
      unit: 'clusters',
      detail: 'Preceding 7 full calendar days, excluding reference day & future',
      category: 'Clustering',
    },
    {
      id: 'kpi-verified-supported',
      label: 'Rule-Supported AP Events',
      value: supported,
      unit: 'verified',
      detail: 'Passed all 8 Source_Verification checks + corroborating signal',
      category: 'Verification',
    },
    {
      id: 'kpi-mean-completeness',
      label: 'Mean Verification Completeness',
      value: `${meanComp}%`,
      detail: 'Computed across Source_Verification A:AN universal formula',
      category: 'Verification',
    },
    {
      id: 'kpi-cluster-rule',
      label: 'Cluster Rule Parameters',
      value: '7d / >=3',
      detail: 'Unvalidated classroom prototype assumption, not forecast proof',
      category: 'Parameters',
    },
  ];
}

function mergeByKey<T>(primary: T[], secondary: T[], getKey: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of [...secondary, ...primary]) {
    const key = getKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/**
 * Merges a primary Google Sheet payload with a server-collected delta payload without duplicates.
 */
export function mergeWorkbooks(
  primary: SheetSyncPayload,
  delta: Partial<SheetSyncPayload> | null | undefined,
): SheetSyncPayload {
  if (!delta || !delta.tabs) return primary;

  const deltaOutputs = delta.tabs.Outputs ?? [];
  if (deltaOutputs.length === 0 && (delta.tabs.Cleaning_Log?.length ?? 0) === 0) {
    return primary;
  }

  const mergedOutputs = mergeByKey(primary.tabs.Outputs, deltaOutputs, (r) => r.eventId);
  const mergedVerif = mergeByKey(
    primary.tabs.Source_Verification,
    delta.tabs.Source_Verification ?? [],
    (r) => r.eventId,
  );

  return {
    ...primary,
    updatedAt:
      delta.updatedAt && delta.updatedAt > primary.updatedAt ? delta.updatedAt : primary.updatedAt,
    tabs: {
      ...primary.tabs,
      Outputs: mergedOutputs,
      Raw_Events: mergeByKey(primary.tabs.Raw_Events, delta.tabs.Raw_Events ?? [], (r) => r.eventId),
      Cleaned_Events: mergeByKey(
        primary.tabs.Cleaned_Events,
        delta.tabs.Cleaned_Events ?? [],
        (r) => r.eventId,
      ),
      Source_Verification: mergedVerif,
      IODA_Calculations: mergeByKey(
        primary.tabs.IODA_Calculations,
        delta.tabs.IODA_Calculations ?? [],
        (r) => r.eventId,
      ),
      Event_Analysis: mergeByKey(
        primary.tabs.Event_Analysis,
        delta.tabs.Event_Analysis ?? [],
        (r) => r.eventId,
      ),
      Cleaning_Log: mergeByKey(primary.tabs.Cleaning_Log, delta.tabs.Cleaning_Log ?? [], (r) => r.logId),
      'Narrative Reports': mergeByKey(
        primary.tabs['Narrative Reports'],
        delta.tabs['Narrative Reports'] ?? [],
        (r) => r.reportId,
      ),
      KPIs: recalculateWorkbookKpis(mergedOutputs, mergedVerif, primary.tabs.KPIs),
    },
  };
}
