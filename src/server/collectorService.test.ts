import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fetchInitialSheetState, sendSyncCollectedDataPost } from './collectorService';
import type { SyncCollectedDataPayload } from '../utils/collectorEngine';

test('fetchInitialSheetState follows HTTP redirects and parses all 10 workbook tabs', async () => {
  let getRedirectHit = false;

  const server = http.createServer((req, res) => {
    if (req.url === '/exec' && req.method === 'GET') {
      getRedirectHit = true;
      res.writeHead(302, { Location: '/final-get' });
      res.end();
      return;
    }
    if (req.url === '/final-get' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          updatedAt: '2026-11-30T15:00:00.000Z',
          tabs: {
            Source_Log: [],
            Raw_Events: [
              {
                timestamp: '2026-11-30T14:00:00+08:00',
                source: 'S11 (IODA_AP)',
                url: 'https://ioda.inetintel.cc.gatech.edu/asn/9299',
                raw: '[EVENTS-201] PLDT | Quezon City | IODA drop | note',
                status: 'Collected (Probe Observation)',
              },
            ],
            Cleaned_Events: [
              {
                timestamp: '2026-11-30T14:00:00+08:00',
                source: 'S11',
                service: 'PLDT — Quezon City',
                category: 'Probe Dip',
                cleaned: '[EVENTS-201] PLDT in Quezon City: Reachability drop',
                severity: 'Critical',
              },
            ],
            Cleaning_Log: [
              {
                timestamp: '2026-11-30T14:00:00+08:00',
                source: 'Automated Cycle',
                action: 'Standardization',
                original: 'QC',
                cleaned: 'Quezon City',
                status: 'Completed',
              },
            ],
            Source_Verification: [
              {
                timestamp: '2026-11-30T14:00:00+08:00',
                source: 'IODA_AP (S11)',
                url: 'https://ioda.inetintel.cc.gatech.edu/asn/9299',
                event: 'EVENTS-201 — PLDT (Quezon City)',
                status: 'Project-rule supported (8/8, 100%)',
                notes: 'None',
              },
            ],
            Event_Analysis: [
              {
                timestamp: '2026-11-30T14:00:00+08:00',
                service: 'PLDT — Quezon City',
                category: 'Probe Dip',
                severity: 'Critical',
                summary: '[EVENTS-201] PLDT Probe Dip in Quezon City (4 prior 7-day record(s); Review Candidate).',
                impact: 'Severe connectivity degradation for PLDT subscribers in Quezon City.',
              },
            ],
            KPIs: [],
            Outputs: [],
            'Narrative Reports': [
              {
                timestamp: '2026-11-30T14:05:00+08:00',
                title: 'Quezon_City_November_30_2026',
                trigger: 'Automated ISP scan detected 1 service problem for PLDT in Quezon City',
                report: 'PLDT subscribers in Quezon City experienced a Critical reachability drop.',
              },
            ],
            IODA_Calculations: [],
          },
        }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const state = await fetchInitialSheetState(`${baseUrl}/exec`);
    assert.equal(getRedirectHit, true);
    assert.ok(state);
    assert.equal(state.updatedAt, '2026-11-30T15:00:00.000Z');
    assert.equal(state.tabs.Raw_Events[0].eventId, 'EVENTS-201');
    assert.equal(state.tabs.Cleaned_Events[0].city, 'Quezon City');
    assert.equal(state.tabs.Source_Verification[0].completenessPct, 100);
    assert.equal(state.tabs.Event_Analysis[0].prior7dCount, 4);
    assert.equal(state.tabs['Narrative Reports'][0].title, 'Quezon_City_November_30_2026');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('sendSyncCollectedDataPost sends Content-Type: application/json with exact schema and follows 302 redirect', async () => {
  let receivedContentType = '';
  let receivedBody = '';
  let redirectFollowed = false;

  const server = http.createServer((req, res) => {
    if (req.url === '/exec' && req.method === 'POST') {
      receivedContentType = String(req.headers['content-type'] ?? '');
      let chunks = '';
      req.on('data', (c) => {
        chunks += c;
      });
      req.on('end', () => {
        receivedBody = chunks;
        // Mimic Google Apps Script Web App 302 redirect to echo URL
        res.writeHead(302, { Location: '/echo' });
        res.end();
      });
      return;
    }
    if (req.url === '/echo' && req.method === 'GET') {
      redirectFollowed = true;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, action: 'syncCollectedData' }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const payload: SyncCollectedDataPayload = {
    action: 'syncCollectedData',
    timestamp: '2026-11-30T15:10:00.000Z',
    tabs: {
      Raw_Events: [{ timestamp: '2026-11-30T15:00:00+08:00', source: 'S11', url: 'https://ioda.inetintel.cc.gatech.edu/', raw: 'raw sample', status: 'Collected' }],
      Cleaned_Events: [{ timestamp: '2026-11-30T15:00:00+08:00', source: 'S11', service: 'PLDT — Quezon City', category: 'Probe Dip', cleaned: 'cleaned sample', severity: 'Critical' }],
      Cleaning_Log: [{ timestamp: '2026-11-30T15:00:00+08:00', source: 'S11', action: 'Standardization', original: 'QC', cleaned: 'Quezon City', status: 'Completed' }],
      Source_Verification: [{ timestamp: '2026-11-30T15:00:00+08:00', source: 'S11', url: 'https://ioda.inetintel.cc.gatech.edu/', event: 'EVENTS-201', status: 'Project-rule supported', notes: 'None' }],
      Event_Analysis: [{ timestamp: '2026-11-30T15:00:00+08:00', service: 'PLDT — Quezon City', category: 'Probe Dip', severity: 'Critical', summary: 'Summary', impact: 'Impact' }],
      'Narrative Reports': [{ timestamp: '2026-11-30T15:10:00.000Z', title: 'Quezon_City_November_30_2026', trigger: 'Automated scan', report: 'Narrative report body' }],
    },
  };

  try {
    const resp = await sendSyncCollectedDataPost(`${baseUrl}/exec`, payload);
    assert.equal(resp.ok, true);
    assert.equal(redirectFollowed, true);
    assert.match(receivedContentType, /application\/json/i);
    assert.deepEqual(JSON.parse(receivedBody), payload);
    const json = (await resp.json()) as { ok: boolean };
    assert.equal(json.ok, true);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
