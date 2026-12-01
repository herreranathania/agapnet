export type IspName = 'Globe' | 'PLDT' | 'Converge';

export type RecordKind = 'Source Report' | 'Probe Observation' | 'Network Measurement';

export type SourceProfile =
  | 'IODA_AP'
  | 'COMPARABLE_AP'
  | 'RIPE_ATLAS_CONNECTION'
  | 'OTHER_MEASUREMENT'
  | 'PROVIDER_ADVISORY'
  | 'NEWS_REPORT'
  | 'USER_REPORT'
  | 'UNCLASSIFIED';

export type SeverityBand = 'Critical' | 'Major' | 'Minor' | 'Normal' | 'Unspecified';

export interface KpiSummary {
  id: string;
  label: string;
  value: number | string;
  unit?: string;
  detail: string;
  category: 'Volume' | 'Clustering' | 'Verification' | 'Parameters';
}

export interface RawEventRecord {
  eventId: string;
  datePht: string;
  timePht: string;
  ispRaw: string;
  areaRaw: string;
  connectionType: 'Wired' | 'Wireless' | 'Unspecified';
  recordType: RecordKind;
  sourceId: string;
  sourceProfile: SourceProfile;
  symptomRaw: string;
  notes: string;
}

export interface CleanedEventRecord {
  eventId: string;
  timestampPht: string;
  isp: IspName;
  city: string;
  cityStatus: 'Verified NCR City' | 'Flagged Conflict' | 'Regional Context';
  recordType: RecordKind;
  symptomCategory: 'Complete Outage' | 'Slow / Intermittent' | 'Packet / Latency' | 'Restoration Notice' | 'Probe Dip' | 'Unspecified';
  qualityCheck: 'Pass' | 'Flagged';
  notesSummary: string;
}

export interface EventAnalysisRecord {
  eventId: string;
  datePht: string;
  isp: IspName;
  city: string;
  prior7dCount: number;
  thresholdMet: boolean;
  clusterClassification: 'Review Candidate' | 'Baseline Observation' | 'Regional Context';
  symptomCategory: string;
  limitationNote: string;
}

export interface OutputRecord {
  eventId: string;
  datePht: string;
  isp: IspName;
  city: string;
  recordType: RecordKind;
  sourceProfile: SourceProfile;
  symptomCategory: string;
  prior7dCount: number;
  clusterFlag: 'Review Candidate' | 'Single / Below Threshold';
  severityBand: SeverityBand;
  apPercent: number | null;
  verificationScore: number; // AM pass count out of 8
  completenessPct: number; // AN completeness %
  supportStatus: string;
  notes: string;
}

export interface SourceVerificationRecord {
  eventId: string;
  isp: IspName;
  city: string;
  sourceProfile: SourceProfile;
  checks: {
    identityReviewed: 'Yes' | 'No' | 'Unknown' | 'N/A';
    sourceReviewed: 'Yes' | 'No' | 'Unknown' | 'N/A';
    ispMatch: 'Yes' | 'No' | 'Unknown' | 'N/A';
    cityMatch: 'Yes' | 'No' | 'Unknown' | 'N/A';
    scopeTimeMatch: 'Yes' | 'No' | 'Unknown' | 'N/A';
    continuityOk: 'Yes' | 'No' | 'Unknown' | 'N/A';
    corroborated: 'Yes' | 'No' | 'Unknown' | 'N/A';
    timePrecisionOk: 'Yes' | 'No' | 'Unknown' | 'N/A';
  };
  passCount: number; // AM: 0-8
  completenessPct: number; // AN: 0-100
  supportOutcome: 'Project-rule supported' | 'AP signature only - review' | 'Documented report' | 'Documented probe event' | 'Insufficient evidence';
  missingEvidence: string;
}

export interface IodaCalculationRecord {
  eventId: string;
  dateUtc: string;
  datePht: string;
  isp: IspName;
  city: string;
  baselinePct: number | null;
  apPct: number | null;
  dropPoints: number | null; // 100 - apPct
  severityBand: SeverityBand;
  cliffWindowMin: number | null;
  persistenceMin: number | null;
  consecutiveIntervals: number | null;
  hasIodaAlert: boolean;
  hasCorroboration: boolean;
  assessmentStatus: 'Project-rule supported' | 'AP signature only - review' | 'Not assessable';
  formulaNote: string;
}

export interface CleaningLogEntry {
  logId: string;
  dateLogged: string;
  affectedRange: string;
  actionType: 'Standardization' | 'Exclusion Audit' | 'Conflict Flag' | 'Archive Preservation';
  analyst: string;
  decision: string;
  rationale: string;
}

export interface SourceLogEntry {
  sourceId: string;
  publisher: string;
  platform: 'Facebook' | 'X' | 'Official Site' | 'Telemetry / IODA' | 'RIPE Atlas' | 'News';
  ispScope: string;
  url: string;
  dateAccessed: string;
  reliability: 'Primary Telemetry' | 'Official Provider' | 'Public News' | 'Community / Secondary';
  permissionStatus: string;
  status: 'Active' | 'Historical Reference';
}

export interface NarrativeReport {
  reportId: string;
  title: string;
  publishedDate: string;
  authorLead: string;
  scopeWindow: string;
  category: 'Advisory Collection' | 'Probing Extension' | 'Verification Safeguard' | 'Prototype Summary';
  summary: string;
  keyFindings: string[];
  limitations: string[];
}

export interface WorkbookTabs {
  KPIs: KpiSummary[];
  IODA_Calculations: IodaCalculationRecord[];
  Outputs: OutputRecord[];
  Source_Verification: SourceVerificationRecord[];
  Event_Analysis: EventAnalysisRecord[];
  Cleaned_Events: CleanedEventRecord[];
  Raw_Events: RawEventRecord[];
  Cleaning_Log: CleaningLogEntry[];
  Source_Log: SourceLogEntry[];
  'Narrative Reports': NarrativeReport[];
}

export interface SheetSyncPayload {
  updatedAt: string;
  workbookTitle: string;
  periodCovered: string;
  areaCovered: string;
  ispsCovered: string[];
  tabs: WorkbookTabs;
}
