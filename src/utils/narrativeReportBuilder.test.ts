import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_WORKBOOK } from '../data/seedWorkbook';
import {
  buildEnrichedNarrativeReports,
  filterEnrichedNarrativeReports,
  formatPdfReportTitle,
} from './narrativeReportBuilder';

test('formatPdfReportTitle outputs strict City_Month_Date_Year format', () => {
  assert.equal(formatPdfReportTitle('Quezon City', '2026-11-04'), 'Quezon_City_November_04_2026');
  assert.equal(formatPdfReportTitle('Taguig', '2026-10-29'), 'Taguig_October_29_2026');
  assert.equal(formatPdfReportTitle('Las Piñas', '2026-09-14'), 'Las_Pinas_September_14_2026');
  assert.equal(formatPdfReportTitle('NCR Regional', '2026-11-12'), 'NCR_November_12_2026');
});

test('buildEnrichedNarrativeReports focuses on ISP & NCR city service problems with visuals and recommendations', () => {
  const reports = buildEnrichedNarrativeReports(SEED_WORKBOOK);
  assert.ok(reports.length >= 9);

  for (const r of reports) {
    assert.match(
      r.pdfTitle,
      /^[A-Za-z0-9_]+_(January|February|March|April|May|June|July|August|September|October|November|December)_\d{2}_\d{4}$/,
      `Expected strict City_Month_Date_Year format, got ${r.pdfTitle}`,
    );
    assert.equal(
      r.summary.toLowerCase().includes('a:an'),
      false,
      `Expected ISP/city narrative summary rather than spreadsheet column jargon in ${r.pdfTitle}`,
    );
  }

  assert.equal(
    reports.some((r) => r.pdfTitle === 'Manila_City_November_12_2026'),
    false,
    'Regional reports mentioning Manila City as an example should stay under NCR_November_12_2026',
  );

  const qcReport = reports.find((r) => r.pdfTitle === 'Quezon_City_November_05_2026');
  assert.ok(qcReport, 'Expected Quezon_City_November_05_2026 narrative report');
  assert.equal(qcReport.ispCounts.length, 3);
  assert.ok(qcReport.symptomCounts.length >= 1);
  assert.equal(qcReport.impactAssessment.length, 3);
  assert.equal(qcReport.impactAssessment[0].dimension, 'Subscriber & Daily Connectivity Impact');
  assert.ok(qcReport.ispRecommendations.length >= 1);
  assert.ok(qcReport.kpiMetrics.totalRecords >= 1);
});

test('filterEnrichedNarrativeReports matches specific NCR cities and months accurately', () => {
  const reports = buildEnrichedNarrativeReports(SEED_WORKBOOK);
  const taguigNov = filterEnrichedNarrativeReports(reports, 'Taguig', 'November');
  assert.ok(taguigNov.some((r) => r.pdfTitle.startsWith('Taguig_City_November_')));

  const emptyFuture = filterEnrichedNarrativeReports(reports, 'Pasay', 'November');
  assert.equal(emptyFuture.length, 0);
});
