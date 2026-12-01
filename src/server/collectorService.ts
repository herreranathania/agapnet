import { GoogleGenAI, Type } from '@google/genai';
import { SEED_WORKBOOK } from '../data/seedWorkbook';
import type {
  CleaningLogEntry,
  IspName,
  SheetSyncPayload,
  SourceLogEntry,
  SourceProfile,
} from '../types/workbook';
import {
  buildSyncCollectedDataPayload,
  buildWorkbookRecordsFromCandidates,
  EXPECTED_WORKBOOK_TABS,
  extractSourceLogHosts,
  extractUrlsFromCell,
  ISP_ASNS,
  NCR_CITIES,
  parseIodaApiResponse,
  parseRipeAtlasResponse,
  stripHtmlToReadableText,
  toPhtParts,
  validateSafePublicUrl,
  type CollectedCandidate,
  type SyncCollectedDataPayload,
} from '../utils/collectorEngine';
import { normalizeSheetSyncPayload, parseSyncIntervalMs } from '../utils/sheetParser';

export interface CollectorRunSummary {
  lastRunAt: string | null;
  nextRunAt: string | null;
  intervalMs: number;
  sourcesChecked: number;
  sourcesSkipped: number;
  newRecordsCollected: number;
  sheetWriteStatus: 'not_configured' | 'pushed' | 'skipped_no_new' | 'error';
  sheetWriteMessage: string;
  lastError: string | null;
}

const DEFAULT_COLLECT_INTERVAL_MS = 300_000; // 5 minutes

export function parseCollectIntervalMs(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num < 30_000) {
    return DEFAULT_COLLECT_INTERVAL_MS;
  }
  return Math.round(num);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 8000,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reads initial workbook state via GET from SHEET_WRITE_URL, automatically following
 * HTTP redirects, and expects { updatedAt, tabs } matching all 10 exact workbook tab names.
 */
export async function fetchInitialSheetState(
  sheetUrl: string,
  timeoutMs = 10_000,
  fetchImpl: typeof fetch = fetch,
): Promise<SheetSyncPayload | null> {
  const resp = await fetchWithTimeout(
    sheetUrl,
    {
      method: 'GET',
      redirect: 'follow',
      headers: { Accept: 'application/json' },
    },
    timeoutMs,
    fetchImpl,
  );
  if (!resp.ok) return null;

  const json: unknown = await resp.json();
  if (!json || typeof json !== 'object') return null;

  const obj = json as Record<string, unknown>;
  const rawTabs = obj.tabs && typeof obj.tabs === 'object' ? (obj.tabs as Record<string, unknown>) : null;
  if (!rawTabs) {
    return normalizeSheetSyncPayload(json);
  }

  // Ensure all 10 exact workbook tab keys are preserved when forwarding to normalization
  const structuredTabs: Record<string, unknown> = {};
  for (const tabName of EXPECTED_WORKBOOK_TABS) {
    if (tabName in rawTabs) {
      structuredTabs[tabName] = rawTabs[tabName];
    }
  }

  return normalizeSheetSyncPayload({
    ...obj,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    tabs: structuredTabs,
  });
}

/**
 * Sends the collected cycle payload via POST with Content-Type: application/json to SHEET_WRITE_URL,
 * automatically following HTTP redirects (e.g. Google Apps Script 302 -> script.googleusercontent.com
 * or 307/308 redirects).
 */
export async function sendSyncCollectedDataPost(
  sheetWriteUrl: string,
  payload: SyncCollectedDataPayload,
  timeoutMs = 12_000,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  return fetchWithTimeout(
    sheetWriteUrl,
    {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    },
    timeoutMs,
    fetchImpl,
  );
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractWebCandidatesDeterministically(
  source: SourceLogEntry,
  readableText: string,
): CollectedCandidate[] {
  if (!readableText || readableText.length < 80) return [];
  const text = readableText.replace(/\s+/g, ' ').trim();
  const dateMatch = text.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/);
  if (!dateMatch) return [];
  const datePht = `${dateMatch[1]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[3].padStart(2, '0')}`;
  const lower = text.toLowerCase();
  const isps: Array<{ name: IspName; terms: string[] }> = [
    { name: 'PLDT', terms: ['pldt', 'smart broadband'] },
    { name: 'Globe', terms: ['globe at home', 'globe telecom', 'globe'] },
    { name: 'Converge', terms: ['converge ict', 'converge'] },
  ];
  const isp = isps.find((candidate) => candidate.terms.some((term) => lower.includes(term)))?.name;
  if (!isp) return [];
  const city = NCR_CITIES.find((candidate) => lower.includes(candidate.toLowerCase()))
    ?? (/\b(ncr|metro manila|national capital region)\b/i.test(text) ? 'NCR Regional' : null);
  if (!city) return [];
  const restoration = /restor(ed|ation)|services? (are )?back|normaliz(ed|ing)/i.test(text);
  const latency = /latency|packet loss|slow|intermit|degrad(ed|ation)/i.test(text);
  const outage = /outage|no internet|service interruption|unavailable|down/i.test(text);
  const symptomCategory = restoration
    ? 'Restoration Notice'
    : outage
      ? 'Complete Outage'
      : latency
        ? 'Slow / Intermittent'
        : 'Unspecified';
  if (!restoration && !outage && !latency) return [];
  const sentence = text.split(/(?<=[.!?])\s+/).find((part) => {
    const partLower = part.toLowerCase();
    return partLower.includes(isp.toLowerCase()) && (
      /outage|internet|service|latency|packet|slow|intermit|restor/i.test(partLower)
    );
  }) ?? text.slice(0, 360);
  const sourceProfile: SourceProfile = source.platform === 'News'
    ? 'NEWS_REPORT'
    : source.reliability === 'Official Provider'
      ? 'PROVIDER_ADVISORY'
      : 'USER_REPORT';
  return [{
    datePht,
    timePht: 'Date Only',
    isp,
    ispRaw: isp,
    areaRaw: city,
    connectionType: 'Unspecified',
    recordType: 'Source Report',
    sourceId: source.sourceId,
    sourceProfile,
    sourceUrl: source.url,
    symptomCategory,
    symptomRaw: sentence.trim().slice(0, 500),
    apPercent: null,
    baselinePct: null,
    cliffWindowMin: null,
    persistenceMin: null,
    consecutiveIntervals: null,
    hasIodaAlert: false,
    hasCorroboration: false,
    timePrecisionOk: 'Unknown',
    notes: 'Deterministic extraction fallback; grounded in fetched source text because GEMINI_API_KEY was unavailable.',
  }];
}

async function extractWebCandidatesWithGemini(
  ai: GoogleGenAI,
  source: SourceLogEntry,
  readableText: string,
): Promise<CollectedCandidate[]> {
  if (!readableText || readableText.length < 120) return [];

  const todayPht = toPhtParts(new Date()).datePht;
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      `Source ID: ${source.sourceId}`,
      `Publisher: ${source.publisher}`,
      `Platform: ${source.platform}`,
      `ISP Scope: ${source.ispScope}`,
      `URL: ${source.url}`,
      `Current Date (PHT): ${todayPht}`,
      '',
      'Extract ONLY verified, concrete internet outage, service interruption, latency/packet issue, or service restoration notices from the text below that mention PLDT, Globe, or Converge.',
      'Strict rules:',
      `- Valid NCR cities only: ${NCR_CITIES.join(', ')}. Use "NCR Regional" if nationwide/Metro Manila/unspecified. NEVER include Pateros.`,
      '- Exclude electric power advisories (e.g. Meralco) unless an ISP outage is explicitly stated.',
      '- Never invent timestamps, dates, or cities not present in the source text. Use YYYY-MM-DD for datePht.',
      '- If no qualifying ISP service problem or restoration notice appears in the text, return an empty array [].',
      '',
      'Fetched Page Text:',
      readableText,
    ].join('\n'),
    config: {
      systemInstruction:
        'You extract structured Philippine telecommunications service outage and restoration notices strictly from fetched source text. Output valid JSON matching the schema and return [] when no verified ISP outage/restoration item exists.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            datePht: {
              type: Type.STRING,
              description: 'YYYY-MM-DD in Asia/Manila time as explicitly stated or inferred from publication date.',
            },
            timePht: {
              type: Type.STRING,
              description: 'HH:mm PHT or "Date Only" if no clock time was stated.',
            },
            isp: {
              type: Type.STRING,
              description: 'Must be exactly one of: PLDT, Globe, Converge.',
            },
            areaRaw: {
              type: Type.STRING,
              description: 'Exact city/area mentioned in text, or NCR Regional.',
            },
            connectionType: {
              type: Type.STRING,
              description: 'One of: Wired, Wireless, Unspecified.',
            },
            symptomCategory: {
              type: Type.STRING,
              description:
                'One of: Complete Outage, Slow / Intermittent, Packet / Latency, Restoration Notice, Unspecified.',
            },
            symptomRaw: {
              type: Type.STRING,
              description: 'Concise factual summary of the advisory or report.',
            },
          },
          required: ['datePht', 'timePht', 'isp', 'areaRaw', 'symptomCategory', 'symptomRaw'],
        },
      },
    },
  });

  const rawText = (response.text ?? '[]').trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const sourceProfile: SourceProfile =
    source.platform === 'News'
      ? 'NEWS_REPORT'
      : source.reliability === 'Official Provider'
      ? 'PROVIDER_ADVISORY'
      : 'USER_REPORT';

  const candidates: CollectedCandidate[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const ispStr = String(row.isp ?? '').trim();
    const isp: IspName | null =
      ispStr === 'Globe' ? 'Globe' : ispStr === 'PLDT' ? 'PLDT' : ispStr === 'Converge' ? 'Converge' : null;
    if (!isp) continue;

    const datePht = String(row.datePht ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePht)) continue;

    const timePht = String(row.timePht ?? 'Date Only').trim() || 'Date Only';
    const areaRaw = String(row.areaRaw ?? 'NCR Regional').trim() || 'NCR Regional';
    const connRaw = String(row.connectionType ?? 'Unspecified');
    const connectionType: CollectedCandidate['connectionType'] =
      connRaw === 'Wired' || connRaw === 'Wireless' ? connRaw : 'Unspecified';

    const symRaw = String(row.symptomCategory ?? 'Unspecified');
    const validSymptoms = new Set([
      'Complete Outage',
      'Slow / Intermittent',
      'Packet / Latency',
      'Restoration Notice',
      'Probe Dip',
      'Unspecified',
    ]);
    const symptomCategory = (
      validSymptoms.has(symRaw) ? symRaw : 'Unspecified'
    ) as CollectedCandidate['symptomCategory'];

    const symptomRaw = String(row.symptomRaw ?? '').trim();
    if (!symptomRaw) continue;

    candidates.push({
      datePht,
      timePht,
      isp,
      ispRaw: isp,
      areaRaw,
      connectionType,
      recordType: 'Source Report',
      sourceId: source.sourceId,
      sourceProfile,
      sourceUrl: source.url,
      symptomCategory,
      symptomRaw,
      apPercent: null,
      baselinePct: null,
      cliffWindowMin: null,
      persistenceMin: null,
      consecutiveIntervals: null,
      hasIodaAlert: false,
      hasCorroboration: sourceProfile === 'PROVIDER_ADVISORY',
      timePrecisionOk: timePht !== 'Date Only' ? 'Yes' : 'Unknown',
      notes: `EVIDENCE_METHOD=${sourceProfile}; SOURCE_URL=${source.url}; AUTO_COLLECTED=Yes.`,
    });
  }

  return candidates;
}

export class AutomatedCollectorService {
  private liveWorkbook: SheetSyncPayload = SEED_WORKBOOK;
  private deltaWorkbook: Partial<SheetSyncPayload> = {
    updatedAt: SEED_WORKBOOK.updatedAt,
    tabs: {
      ...SEED_WORKBOOK.tabs,
      Outputs: [],
      Raw_Events: [],
      Cleaned_Events: [],
      Source_Verification: [],
      IODA_Calculations: [],
      Event_Analysis: [],
      Cleaning_Log: [],
      'Narrative Reports': [],
    },
  };
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;
  private summary: CollectorRunSummary = {
    lastRunAt: null,
    nextRunAt: null,
    intervalMs: parseCollectIntervalMs(process.env.COLLECT_INTERVAL_MS),
    sourcesChecked: 0,
    sourcesSkipped: 0,
    newRecordsCollected: 0,
    sheetWriteStatus: 'not_configured',
    sheetWriteMessage: 'Waiting for first automated collection cycle',
    lastError: null,
  };

  public getWorkbook(): SheetSyncPayload {
    return this.liveWorkbook;
  }

  public getDeltaWorkbook(): Partial<SheetSyncPayload> {
    return this.deltaWorkbook;
  }

  public getStatus(): CollectorRunSummary {
    return this.summary;
  }

  public start(): void {
    if (this.timer) return;
    const intervalMs = this.summary.intervalMs;
    this.summary.nextRunAt = new Date(Date.now() + 500).toISOString();

    // Run initial collection right after boot without blocking Express listen
    setTimeout(() => {
      void this.runCycle();
    }, 500);

    this.timer = setInterval(() => {
      void this.runCycle();
    }, intervalMs);
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private resolveConfiguredSheetUrl(raw: string | undefined): string | null {
    const trimmed = raw?.trim() || '';
    if (!trimmed || trimmed.startsWith('/')) return null;
    let configuredHost = '';
    try {
      configuredHost = new URL(trimmed).hostname.toLowerCase();
    } catch {
      return null;
    }
    const check = validateSafePublicUrl(trimmed, [
      'script.google.com',
      'script.googleusercontent.com',
      ...(configuredHost ? [configuredHost] : []),
    ]);
    return check.ok ? check.url.toString() : null;
  }

  private resolveSheetWriteUrl(): string | null {
    return (
      this.resolveConfiguredSheetUrl(process.env.SHEET_WRITE_URL) ??
      this.resolveConfiguredSheetUrl(process.env.VITE_SHEET_SYNC_URL)
    );
  }

  private async fetchBaselineWorkbook(): Promise<SheetSyncPayload> {
    const readUrl = this.resolveSheetWriteUrl();
    if (!readUrl) {
      return this.liveWorkbook;
    }
    try {
      const fetched = await fetchInitialSheetState(readUrl, 10_000);
      return fetched ?? this.liveWorkbook;
    } catch {
      return this.liveWorkbook;
    }
  }

  public async runCycle(): Promise<CollectorRunSummary> {
    if (this.isRunning) return this.summary;
    this.isRunning = true;

    const now = new Date();
    const nowIso = now.toISOString();
    const todayPht = toPhtParts(now).datePht;
    let sourcesChecked = 0;
    let sourcesSkipped = 0;
    const collected: CollectedCandidate[] = [];
    const auditLogs: CleaningLogEntry[] = [];

    try {
      const baseline = await this.fetchBaselineWorkbook();
      const activeSources = baseline.tabs.Source_Log.filter((s) => s.status === 'Active');
      const allowedHosts = extractSourceLogHosts(activeSources);
      const ai = getGeminiClient();

      const tasks: Array<Promise<void>> = [];

      // 1. Collect real IODA telemetry for PLDT, Globe, and Converge ASNs when an IODA source is active
      const iodaSource = activeSources.find(
        (s) => s.platform === 'Telemetry / IODA' || s.url.toLowerCase().includes('ioda.inetintel.cc.gatech.edu'),
      );
      if (iodaSource) {
        const untilSec = Math.floor(now.getTime() / 1000);
        const fromSec = untilSec - 6 * 3600;
        for (const entry of ISP_ASNS) {
          const iodaApiUrl = `https://api.ioda.inetintel.cc.gatech.edu/v2/outages/events?entityType=asn&entityCode=${entry.asn}&from=${fromSec}&until=${untilSec}`;
          const valid = validateSafePublicUrl(iodaApiUrl, allowedHosts);
          if (!valid.ok) continue;
          sourcesChecked += 1;
          tasks.push(
            (async () => {
              try {
                const resp = await fetchWithTimeout(valid.url.toString(), { method: 'GET' }, 4500);
                if (resp.ok) {
                  const json = await resp.json();
                  collected.push(...parseIodaApiResponse(json, entry.isp, entry.asn, iodaSource.sourceId, now));
                } else {
                  sourcesSkipped += 1;
                }
              } catch {
                sourcesSkipped += 1;
              }
            })(),
          );
        }
      }

      // 2. Collect real RIPE Atlas Philippine probe disconnect observations when a RIPE Atlas source is active
      const ripeSource = activeSources.find(
        (s) => s.platform === 'RIPE Atlas' || s.url.toLowerCase().includes('atlas.ripe.net'),
      );
      if (ripeSource) {
        const ripeUrl = 'https://atlas.ripe.net/api/v2/probes/?country_code=PH&status=2&page_size=50';
        const valid = validateSafePublicUrl(ripeUrl, allowedHosts);
        if (valid.ok) {
          sourcesChecked += 1;
          tasks.push(
            (async () => {
              try {
                const resp = await fetchWithTimeout(valid.url.toString(), { method: 'GET' }, 4500);
                if (resp.ok) {
                  const json = await resp.json();
                  collected.push(...parseRipeAtlasResponse(json, ripeSource.sourceId));
                } else {
                  sourcesSkipped += 1;
                }
              } catch {
                sourcesSkipped += 1;
              }
            })(),
          );
        }
      }

      // 3. Visit public web/advisory/news URLs from Source_Log (supporting multi-URL cells) and extract via server-side Gemini
      for (const source of activeSources) {
        if (source.platform === 'Telemetry / IODA' || source.platform === 'RIPE Atlas') {
          continue;
        }
        const sourceUrls = extractUrlsFromCell(source.url);
        if (sourceUrls.length === 0) {
          sourcesSkipped += 1;
          continue;
        }

        for (const targetUrl of sourceUrls) {
          if (source.platform === 'Facebook' || targetUrl.toLowerCase().includes('facebook.com')) {
            sourcesSkipped += 1;
            continue;
          }

          const urlCheck = validateSafePublicUrl(targetUrl, allowedHosts);
          if (!urlCheck.ok) {
            sourcesSkipped += 1;
            continue;
          }

          sourcesChecked += 1;
          const perUrlSource: SourceLogEntry = { ...source, url: urlCheck.url.toString() };
          tasks.push(
            (async () => {
              try {
                let resp = await fetchWithTimeout(
                  urlCheck.url.toString(),
                  {
                    method: 'GET',
                    redirect: 'manual',
                    headers: {
                      'User-Agent': 'AgapNet-Monitor/1.0 (+public-advisory-collector)',
                      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    },
                  },
                  4500,
                );

                if (resp.status >= 300 && resp.status < 400) {
                  const location = resp.headers.get('location');
                  if (location) {
                    const resolvedTarget = new URL(location, urlCheck.url).toString();
                    const targetCheck = validateSafePublicUrl(resolvedTarget, allowedHosts);
                    if (targetCheck.ok) {
                      resp = await fetchWithTimeout(
                        targetCheck.url.toString(),
                        {
                          method: 'GET',
                          redirect: 'manual',
                          headers: {
                            'User-Agent': 'AgapNet-Monitor/1.0 (+public-advisory-collector)',
                            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                          },
                        },
                        4500,
                      );
                    }
                  }
                }

                if (!resp.ok) {
                  sourcesSkipped += 1;
                  return;
                }

                const html = (await resp.text()).slice(0, 200_000);
                const readable = stripHtmlToReadableText(html, 12_000);
                if (readable.length >= 120) {
                  const extracted = ai
                    ? await extractWebCandidatesWithGemini(ai, perUrlSource, readable)
                    : extractWebCandidatesDeterministically(perUrlSource, readable);
                  collected.push(...extracted);
                }
              } catch {
                sourcesSkipped += 1;
              }
            })(),
          );
        }
      }

      await Promise.allSettled(tasks);

      if (sourcesSkipped > 0 && collected.length > 0) {
        auditLogs.push({
          logId: `CL-AUTO-${todayPht.replace(/-/g, '')}`,
          dateLogged: todayPht,
          affectedRange: 'Automated Source_Log Cycle',
          actionType: 'Exclusion Audit',
          analyst: 'Automated Collector',
          decision: `Skipped ${sourcesSkipped} login-gated or unreachable source URL(s); ingested ${collected.length} candidate observation(s)`,
          rationale:
            'Unauthenticated requests to login-gated social URLs are skipped cleanly without fabricating entries.',
        });
      }

      const built = buildWorkbookRecordsFromCandidates(baseline, collected, auditLogs, nowIso);
      this.liveWorkbook = built.updatedWorkbook;

      // Accumulate server delta for hybrid merge when VITE_SHEET_SYNC_URL is an external Apps Script URL
      if (built.newRows.Outputs.length > 0) {
        const prevTabs = this.deltaWorkbook.tabs ?? SEED_WORKBOOK.tabs;
        this.deltaWorkbook = {
          updatedAt: nowIso,
          tabs: {
            ...prevTabs,
            Outputs: [...built.newRows.Outputs, ...(prevTabs.Outputs ?? [])].slice(0, 120),
            Raw_Events: [...built.newRows.Raw_Events, ...(prevTabs.Raw_Events ?? [])].slice(0, 120),
            Cleaned_Events: [...built.newRows.Cleaned_Events, ...(prevTabs.Cleaned_Events ?? [])].slice(
              0,
              120,
            ),
            Source_Verification: [
              ...built.newRows.Source_Verification,
              ...(prevTabs.Source_Verification ?? []),
            ].slice(0, 120),
            IODA_Calculations: [
              ...built.newRows.IODA_Calculations,
              ...(prevTabs.IODA_Calculations ?? []),
            ].slice(0, 120),
            Event_Analysis: [...built.newRows.Event_Analysis, ...(prevTabs.Event_Analysis ?? [])].slice(
              0,
              120,
            ),
            Cleaning_Log: [...built.newRows.Cleaning_Log, ...(prevTabs.Cleaning_Log ?? [])].slice(0, 50),
            'Narrative Reports': [
              ...built.newRows['Narrative Reports'],
              ...(prevTabs['Narrative Reports'] ?? []),
            ].slice(0, 20),
          },
        };
      }

      // 4. Whenever active Source_Log scanning finishes, POST exact syncCollectedData JSON schema
      // to SHEET_WRITE_URL (with Content-Type: application/json and automatic redirect following)
      let sheetWriteStatus: CollectorRunSummary['sheetWriteStatus'] = 'not_configured';
      let sheetWriteMessage = 'SHEET_WRITE_URL not set; serving merged local workbook.';
      const writeUrl = this.resolveSheetWriteUrl();

      if (writeUrl) {
        try {
          const syncPayload = buildSyncCollectedDataPayload(built, nowIso);
          const pushResp = await sendSyncCollectedDataPost(writeUrl, syncPayload, 12_000);
          if (pushResp.ok) {
            sheetWriteStatus = 'pushed';
            sheetWriteMessage = `POST syncCollectedData succeeded (${syncPayload.tabs.Raw_Events.length} raw, ${syncPayload.tabs.Cleaned_Events.length} cleaned, ${syncPayload.tabs['Narrative Reports'].length} report(s)).`;
          } else {
            sheetWriteStatus = 'error';
            sheetWriteMessage = `SHEET_WRITE_URL returned HTTP ${pushResp.status}.`;
          }
        } catch (err) {
          sheetWriteStatus = 'error';
          sheetWriteMessage = `SHEET_WRITE_URL write-back failed: ${err instanceof Error ? err.message : 'Network timeout'}`;
        }
      }

      this.summary = {
        lastRunAt: nowIso,
        nextRunAt: new Date(Date.now() + this.summary.intervalMs).toISOString(),
        intervalMs: this.summary.intervalMs,
        sourcesChecked,
        sourcesSkipped,
        newRecordsCollected: built.newRows.Outputs.length,
        sheetWriteStatus,
        sheetWriteMessage,
        lastError: null,
      };
    } catch (err) {
      this.summary = {
        ...this.summary,
        lastRunAt: nowIso,
        nextRunAt: new Date(Date.now() + this.summary.intervalMs).toISOString(),
        sourcesChecked,
        sourcesSkipped,
        lastError: err instanceof Error ? err.message : 'Collection cycle failed',
      };
    } finally {
      this.isRunning = false;
    }

    return this.summary;
  }
}

export const collectorService = new AutomatedCollectorService();
export { parseSyncIntervalMs };
