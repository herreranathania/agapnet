import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_WORKBOOK } from '../data/seedWorkbook';
import {
  buildSyncCollectedDataPayload,
  buildWorkbookRecordsFromCandidates,
  countPrior7dRecords,
  EXPECTED_WORKBOOK_TABS,
  mergeWorkbooks,
  normalizeNcrCity,
  parseIodaApiResponse,
  parseRipeAtlasResponse,
  stripHtmlToReadableText,
  validateSafePublicUrl,
  type CollectedCandidate,
} from './collectorEngine';

test('validateSafePublicUrl rejects non-http, loopback, private IPs, and non-allowlisted hosts', () => {
  assert.equal(validateSafePublicUrl('https://ioda.inetintel.cc.gatech.edu/').ok, true);
  assert.equal(validateSafePublicUrl('https://www.globe.com.ph/help/service-advisories').ok, true);
  assert.equal(validateSafePublicUrl('http://127.0.0.1:3000/api').ok, false);
  assert.equal(validateSafePublicUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateSafePublicUrl('http://192.168.1.10/admin').ok, false);
  assert.equal(validateSafePublicUrl('javascript:alert(1)').ok, false);
  assert.equal(validateSafePublicUrl('https://untrusted-domain.example.com/feed').ok, false);
  assert.equal(
    validateSafePublicUrl('https://custom-isp.example.ph/status', ['custom-isp.example.ph']).ok,
    true,
  );
});

test('normalizeNcrCity enforces NCR city list, excludes Pateros, and flags Novaliches/Project 4', () => {
  assert.deepEqual(normalizeNcrCity('BGC, Taguig'), {
    city: 'Taguig',
    cityStatus: 'Verified NCR City',
    cityMatch: 'Yes',
  });
  assert.deepEqual(normalizeNcrCity('Pateros, Metro Manila'), {
    city: 'NCR Regional',
    cityStatus: 'Regional Context',
    cityMatch: 'No',
  });
  const conflict = normalizeNcrCity('Novaliches, Quezon City');
  assert.equal(conflict.city, 'Quezon City');
  assert.equal(conflict.cityStatus, 'Flagged Conflict');
  assert.equal(normalizeNcrCity('PLDT Nationwide Advisory').city, 'NCR Regional');
});

test('stripHtmlToReadableText removes scripts, styles, and tags cleanly', () => {
  const html =
    '<html><head><style>body{color:red}</style><script>alert("x")</script></head><body><h1>Globe Advisory</h1><p>Pasig City fiber restoration.</p></body></html>';
  const text = stripHtmlToReadableText(html);
  assert.match(text, /Globe Advisory/);
  assert.match(text, /Pasig City fiber restoration/);
  assert.equal(text.includes('alert'), false);
  assert.equal(text.includes('color:red'), false);
});

test('parseIodaApiResponse extracts outage events for Philippine ISP ASNs', () => {
  const sample = {
    data: [
      {
        start: Math.floor(Date.parse('2026-11-29T04:00:00Z') / 1000),
        duration: 1800,
        score: 4.5,
        datasource: 'bgp,ping-slash24',
      },
    ],
  };
  const parsed = parseIodaApiResponse(sample, 'PLDT', '9299', 'S11');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].isp, 'PLDT');
  assert.equal(parsed[0].datePht, '2026-11-29');
  assert.equal(parsed[0].sourceProfile, 'IODA_AP');
  assert.equal(parsed[0].hasCorroboration, true);
  assert.equal(parsed[0].persistenceMin, 30);
});

test('parseRipeAtlasResponse groups recent disconnected NCR probes by ISP and city', () => {
  const recentSec = Math.floor(Date.now() / 1000) - 3600;
  const sample = {
    results: [
      {
        id: 1001,
        asn_v4: 4775,
        description: 'Makati City Fiber Anchor',
        status: { name: 'Disconnected', since: recentSec },
      },
      {
        id: 1002,
        asn_v4: 4775,
        description: 'Makati CBD Probe',
        status: { name: 'Disconnected', since: recentSec + 60 },
      },
      {
        id: 1003,
        asn_v4: 99999,
        description: 'Unrelated ASN',
        status: { name: 'Disconnected', since: recentSec },
      },
    ],
  };
  const parsed = parseRipeAtlasResponse(sample, 'S12');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].isp, 'Globe');
  assert.equal(parsed[0].areaRaw, 'Makati');
  assert.equal(parsed[0].hasCorroboration, true);
});

test('buildWorkbookRecordsFromCandidates creates synchronized tab rows, avoids duplicates, and computes 7-day clusters', () => {
  const candidate: CollectedCandidate = {
    datePht: '2026-11-05',
    timePht: '14:30 PHT',
    dateUtc: '2026-11-05T06:30:00Z',
    isp: 'PLDT',
    ispRaw: 'PLDT Home Fiber',
    areaRaw: 'Quezon City',
    connectionType: 'Wired',
    recordType: 'Probe Observation',
    sourceId: 'S11',
    sourceProfile: 'IODA_AP',
    sourceUrl: 'https://ioda.inetintel.cc.gatech.edu/asn/9299',
    symptomCategory: 'Probe Dip',
    symptomRaw: 'IODA active probing drop to 36.2%',
    apPercent: 36.2,
    baselinePct: 96.0,
    cliffWindowMin: 15,
    persistenceMin: 25,
    consecutiveIntervals: 5,
    hasIodaAlert: true,
    hasCorroboration: true,
    timePrecisionOk: 'Yes',
    notes: 'AUTO_TEST_PLDT_QC_2026_11_05',
  };

  const firstRun = buildWorkbookRecordsFromCandidates(SEED_WORKBOOK, [candidate]);
  assert.equal(firstRun.newRows.Outputs.length, 1);
  assert.equal(firstRun.newRows.Raw_Events.length, 1);
  assert.equal(firstRun.newRows.Cleaned_Events.length, 1);
  assert.equal(firstRun.newRows.Source_Verification.length, 1);
  assert.equal(firstRun.newRows.IODA_Calculations.length, 1);
  assert.equal(firstRun.newRows.Event_Analysis.length, 1);
  assert.equal(firstRun.newRows['Narrative Reports'].length, 1);
  assert.equal(firstRun.newRows.Outputs[0].eventId, 'EVENTS-184');
  assert.equal(firstRun.newRows.Outputs[0].severityBand, 'Critical');
  assert.equal(firstRun.newRows.Outputs[0].verificationScore, 8);
  assert.equal(firstRun.newRows.Outputs[0].completenessPct, 100);

  // Deduplication prevents repeating the same candidate on the next cycle
  const secondRun = buildWorkbookRecordsFromCandidates(firstRun.updatedWorkbook, [candidate]);
  assert.equal(secondRun.newRows.Outputs.length, 0);

  // Merge combines base sheet with delta cleanly
  const merged = mergeWorkbooks(SEED_WORKBOOK, {
    updatedAt: firstRun.updatedWorkbook.updatedAt,
    tabs: {
      ...SEED_WORKBOOK.tabs,
      Outputs: firstRun.newRows.Outputs,
      Raw_Events: firstRun.newRows.Raw_Events,
      Cleaned_Events: firstRun.newRows.Cleaned_Events,
      Source_Verification: firstRun.newRows.Source_Verification,
      IODA_Calculations: firstRun.newRows.IODA_Calculations,
      Event_Analysis: firstRun.newRows.Event_Analysis,
      Cleaning_Log: firstRun.newRows.Cleaning_Log,
      'Narrative Reports': firstRun.newRows['Narrative Reports'],
    },
  });
  assert.equal(merged.tabs.Outputs.length, SEED_WORKBOOK.tabs.Outputs.length + 1);
});

test('countPrior7dRecords counts only strictly preceding 7 days for matching ISP and city', () => {
  const pool = [
    { datePht: '2026-10-29', isp: 'Globe' as const, city: 'Taguig' },
    { datePht: '2026-10-31', isp: 'Globe' as const, city: 'Taguig' },
    { datePht: '2026-11-03', isp: 'Globe' as const, city: 'Taguig' },
    { datePht: '2026-11-04', isp: 'Globe' as const, city: 'Taguig' }, // reference day excluded
    { datePht: '2026-10-25', isp: 'Globe' as const, city: 'Taguig' }, // >7d excluded
    { datePht: '2026-11-01', isp: 'PLDT' as const, city: 'Taguig' },  // different ISP excluded
  ];
  assert.equal(countPrior7dRecords('2026-11-04', 'Globe', 'Taguig', pool), 3);
});

test('buildSyncCollectedDataPayload produces the exact syncCollectedData JSON schema', () => {
  const candidate: CollectedCandidate = {
    datePht: '2026-11-05',
    timePht: '14:30 PHT',
    dateUtc: '2026-11-05T06:30:00Z',
    isp: 'PLDT',
    ispRaw: 'PLDT Home Fiber',
    areaRaw: 'Quezon City',
    connectionType: 'Wired',
    recordType: 'Probe Observation',
    sourceId: 'S11',
    sourceProfile: 'IODA_AP',
    sourceUrl: 'https://ioda.inetintel.cc.gatech.edu/asn/9299',
    symptomCategory: 'Probe Dip',
    symptomRaw: 'IODA active probing drop to 36.2%',
    apPercent: 36.2,
    baselinePct: 96.0,
    cliffWindowMin: 15,
    persistenceMin: 25,
    consecutiveIntervals: 5,
    hasIodaAlert: true,
    hasCorroboration: true,
    timePrecisionOk: 'Yes',
    notes: 'AUTO_SCHEMA_TEST_2026_11_05',
  };

  const built = buildWorkbookRecordsFromCandidates(
    SEED_WORKBOOK,
    [candidate],
    [
      {
        logId: 'CL-AUTO-TEST',
        dateLogged: '2026-11-05',
        affectedRange: 'Automated Source_Log Cycle',
        actionType: 'Exclusion Audit',
        analyst: 'Automated Collector',
        decision: 'Skipped 1 login-gated URL',
        rationale: 'Unauthenticated request skipped cleanly',
      },
    ],
    '2026-11-05T06:35:00.000Z',
  );

  const payload = buildSyncCollectedDataPayload(built, '2026-11-05T06:35:00.000Z');
  assert.equal(payload.action, 'syncCollectedData');
  assert.equal(payload.timestamp, '2026-11-05T06:35:00.000Z');
  assert.deepEqual(Object.keys(payload.tabs), [
    'Raw_Events',
    'Cleaned_Events',
    'Cleaning_Log',
    'Source_Verification',
    'Event_Analysis',
    'Narrative Reports',
  ]);

  assert.deepEqual(Object.keys(payload.tabs.Raw_Events[0]), ['timestamp', 'source', 'url', 'raw', 'status']);
  assert.equal(payload.tabs.Raw_Events[0].url, 'https://ioda.inetintel.cc.gatech.edu/asn/9299');

  assert.deepEqual(Object.keys(payload.tabs.Cleaned_Events[0]), [
    'timestamp',
    'source',
    'service',
    'category',
    'cleaned',
    'severity',
  ]);
  assert.equal(payload.tabs.Cleaned_Events[0].service, 'PLDT — Quezon City');
  assert.equal(payload.tabs.Cleaned_Events[0].severity, 'Critical');

  assert.deepEqual(Object.keys(payload.tabs.Cleaning_Log[0]), [
    'timestamp',
    'source',
    'action',
    'original',
    'cleaned',
    'status',
  ]);

  assert.deepEqual(Object.keys(payload.tabs.Source_Verification[0]), [
    'timestamp',
    'source',
    'url',
    'event',
    'status',
    'notes',
  ]);
  assert.equal(payload.tabs.Source_Verification[0].url, 'https://ioda.inetintel.cc.gatech.edu/asn/9299');

  assert.deepEqual(Object.keys(payload.tabs.Event_Analysis[0]), [
    'timestamp',
    'service',
    'category',
    'severity',
    'summary',
    'impact',
  ]);

  assert.deepEqual(Object.keys(payload.tabs['Narrative Reports'][0]), [
    'timestamp',
    'title',
    'trigger',
    'report',
  ]);
  assert.match(payload.tabs['Narrative Reports'][0].title, /^Quezon_City_November_05_2026$/);

  assert.deepEqual([...EXPECTED_WORKBOOK_TABS], [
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
  ]);
});
