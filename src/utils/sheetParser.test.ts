import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyApSeverity,
  computeCityBreakdown,
  computeIspBreakdown,
  computeTimelineSeries,
  filterNarrativeReports,
  filterOutputs,
  formatSyncTime,
  normalizeSheetSyncPayload,
  parseSyncIntervalMs,
} from './sheetParser';
import { SEED_WORKBOOK } from '../data/seedWorkbook';

test('parseSyncIntervalMs defaults to 30000 and enforces safe minimum', () => {
  assert.equal(parseSyncIntervalMs(undefined), 30000);
  assert.equal(parseSyncIntervalMs('abc'), 30000);
  assert.equal(parseSyncIntervalMs(1000), 30000);
  assert.equal(parseSyncIntervalMs('45000'), 45000);
  assert.equal(parseSyncIntervalMs(15000), 15000);
});

test('classifyApSeverity assigns project AP bands accurately', () => {
  assert.equal(classifyApSeverity(28.4), 'Critical');
  assert.equal(classifyApSeverity(39.99), 'Critical');
  assert.equal(classifyApSeverity(40), 'Major');
  assert.equal(classifyApSeverity(64.9), 'Major');
  assert.equal(classifyApSeverity(65), 'Minor');
  assert.equal(classifyApSeverity(79.9), 'Minor');
  assert.equal(classifyApSeverity(80), 'Normal');
  assert.equal(classifyApSeverity(100), 'Normal');
  assert.equal(classifyApSeverity(null), 'Unspecified');
});

test('normalizeSheetSyncPayload handles nested tabs and flat fallback payloads', () => {
  const normalized = normalizeSheetSyncPayload({
    updatedAt: '2026-11-30T10:00:00Z',
    tabs: {
      KPIs: [{ id: 'k1', label: 'Custom KPI', value: 200, detail: 'Live', category: 'Volume' }],
    },
  });
  assert.equal(normalized.updatedAt, '2026-11-30T10:00:00Z');
  assert.equal(normalized.tabs.KPIs[0].value, 200);
  assert.equal(normalized.tabs.Outputs.length, SEED_WORKBOOK.tabs.Outputs.length);
  assert.equal(normalized.tabs['Narrative Reports'].length, SEED_WORKBOOK.tabs['Narrative Reports'].length);

  const fromInvalid = normalizeSheetSyncPayload(null);
  assert.equal(fromInvalid.tabs.Outputs.length, SEED_WORKBOOK.tabs.Outputs.length);
});

test('filterOutputs filters by ISP, severity, city, and search text', () => {
  const outputs = SEED_WORKBOOK.tabs.Outputs;
  const pldtOnly = filterOutputs(outputs, {
    search: '',
    isp: 'PLDT',
    severity: 'All',
    city: 'All',
  });
  assert.ok(pldtOnly.length > 0);
  assert.ok(pldtOnly.every((r) => r.isp === 'PLDT'));

  const pldtQc = filterOutputs(outputs, {
    search: 'EVENTS-001',
    isp: 'PLDT',
    severity: 'All',
    city: 'Quezon City',
  });
  assert.equal(pldtQc.length, 1);
  assert.equal(pldtQc[0].eventId, 'EVENTS-001');
  assert.equal(outputs.length, 174);
});

test('computeCityBreakdown and computeIspBreakdown calculate shares accurately', () => {
  const breakdown = computeCityBreakdown(SEED_WORKBOOK.tabs.Outputs);
  const qc = breakdown.find((c) => c.city === 'Quezon City');
  assert.ok(qc);
  assert.equal(qc.total, qc.Globe + qc.PLDT + qc.Converge);
  assert.ok(qc.sharePct > 0);

  const isps = computeIspBreakdown(SEED_WORKBOOK.tabs.Outputs);
  assert.equal(isps.length, 3);
  assert.equal(
    isps.reduce((sum, item) => sum + item.count, 0),
    SEED_WORKBOOK.tabs.Outputs.length,
  );
});

test('computeTimelineSeries sorts chronologically and computes 3-point moving average', () => {
  const series = computeTimelineSeries(SEED_WORKBOOK.tabs.Outputs);
  assert.ok(series.length > 0);
  for (let i = 1; i < series.length; i += 1) {
    assert.ok(series[i].isoDate >= series[i - 1].isoDate);
  }
  assert.equal(series[0].movingAvg, series[0].count);
});

test('filterNarrativeReports filters by city keyword and month', () => {
  const reports = SEED_WORKBOOK.tabs['Narrative Reports'];
  const qc = filterNarrativeReports(reports, 'Quezon City', 'All Months');
  assert.ok(qc.length >= 1);
  const nov = filterNarrativeReports(reports, 'All Cities', 'November');
  assert.equal(nov.length, reports.length);
});

test('formatSyncTime handles valid ISO timestamps and invalid inputs', () => {
  assert.equal(formatSyncTime(null), '—');
  assert.equal(formatSyncTime('not-a-date'), '—');
  const formatted = formatSyncTime('2026-11-30T03:15:42Z');
  assert.match(formatted, /^\d{2}:\d{2}:\d{2}$/);
});

test('normalizeSheetSyncPayload parses real Google Apps Script banner + header-row tabs cleanly', () => {
  const appsScriptLike = {
    updatedAt: '2026-11-30T11:39:28.000Z',
    tabs: {
      Outputs: [
        { 'Outputs — Integrated Analysis Dashboard': 'Banner text' },
        {
          'Outputs — Integrated Analysis Dashboard': 'Event_ID',
          Col_2: 'ISP',
          Col_3: 'Reported_City',
          Col_4: 'Recorded_Date_PHT',
          Col_5: 'Reported_Problem',
          Col_6: 'Historical_Prior_Record_Count',
          Col_7: 'Historical_Record_Cluster',
          Col_8: 'Recorded_Class',
          Col_9: 'Source_Type',
          Col_10: 'Observed_Value',
          Col_11: 'Unit',
          Col_12: 'Evidence_Completeness_%',
          Col_13: 'Unified_Verification_Status',
          Col_14: 'Missing_Evidence',
          Col_15: 'Source_URL',
        },
        {
          'Outputs — Integrated Analysis Dashboard': 'EVENTS-001',
          Col_2: 'PLDT',
          Col_3: 'Quezon City',
          Col_4: '2026-11-06T01:00:00.000Z',
          Col_5: 'Complete outage',
          Col_6: 4,
          Col_7: 'Cluster flag',
          Col_8: 'Probe observation',
          Col_9: 'IODA_AP',
          Col_10: 31.2,
          Col_11: 'AP %',
          Col_12: 0.75,
          Col_13: 'AP signature only - review',
          Col_14: 'Needs independent corroboration',
          Col_15: 'https://ioda.inetintel.cc.gatech.edu',
        },
      ],
      'Narrative Reports': [],
    },
  };

  const normalized = normalizeSheetSyncPayload(appsScriptLike);
  assert.equal(normalized.tabs.Outputs.length, 1);
  assert.equal(normalized.tabs.Outputs[0].eventId, 'EVENTS-001');
  assert.equal(normalized.tabs.Outputs[0].datePht, '2026-11-06');
  assert.equal(normalized.tabs.Outputs[0].city, 'Quezon City');
  assert.equal(normalized.tabs.Outputs[0].completenessPct, 75);
  assert.equal(normalized.tabs.Outputs[0].severityBand, 'Critical');
  assert.equal(normalized.tabs.KPIs[0].value, 1);
  assert.equal(normalized.tabs['Narrative Reports'].length, SEED_WORKBOOK.tabs['Narrative Reports'].length);

  const series = computeTimelineSeries(normalized.tabs.Outputs);
  assert.equal(series.length, 1);
  assert.equal(series[0].isoDate, '2026-11-06');
});

