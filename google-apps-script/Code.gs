/**
 * AgapNet Google Apps Script Bridge (doGet + doPost)
 *
 * Paste this into Extensions -> Apps Script in your Google Sheets workbook,
 * then deploy as a Web App (Execute as: Me, Who has access: Anyone).
 * Copy the /exec Web App URL into SHEET_WRITE_URL (and optionally VITE_SHEET_SYNC_URL).
 */

var TAB_NAMES = [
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
];

function doGet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tabs = {};

  for (var i = 0; i < TAB_NAMES.length; i++) {
    var name = TAB_NAMES[i];
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      tabs[name] = [];
      continue;
    }
    var values = sheet.getDataRange().getValues();
    if (!values || values.length === 0) {
      tabs[name] = [];
      continue;
    }
    var headers = values[0];
    var rows = [];
    for (var r = 1; r < values.length; r++) {
      var obj = {};
      var hasValue = false;
      for (var c = 0; c < headers.length; c++) {
        var key = String(headers[c] || 'Col_' + (c + 1)).trim();
        var cell = values[r][c];
        if (cell !== '' && cell !== null && cell !== undefined) {
          hasValue = true;
        }
        obj[key] = cell;
      }
      if (hasValue) rows.push(obj);
    }
    tabs[name] = rows;
  }

  var payload = {
    updatedAt: new Date().toISOString(),
    tabs: tabs,
  };

  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

/**
 * Receives syncCollectedData payloads from AgapNet's automated server-side collector:
 * {
 *   "action": "syncCollectedData",
 *   "timestamp": "ISO-8601 string",
 *   "tabs": {
 *     "Raw_Events": [ { "timestamp": "", "source": "", "url": "", "raw": "", "status": "" } ],
 *     "Cleaned_Events": [ { "timestamp": "", "source": "", "service": "", "category": "", "cleaned": "", "severity": "" } ],
 *     "Cleaning_Log": [ { "timestamp": "", "source": "", "action": "", "original": "", "cleaned": "", "status": "" } ],
 *     "Source_Verification": [ { "timestamp": "", "source": "", "url": "", "event": "", "status": "", "notes": "" } ],
 *     "Event_Analysis": [ { "timestamp": "", "service": "", "category": "", "severity": "", "summary": "", "impact": "" } ],
 *     "Narrative Reports": [ { "timestamp": "", "title": "", "trigger": "", "report": "" } ]
 *   }
 * }
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = String(body.action || '');
    var tabs = body.tabs || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var appendedCounts = {};

    appendedCounts.Raw_Events = appendSchemaRows_(
      ss,
      'Raw_Events',
      tabs.Raw_Events || [],
      ['timestamp', 'source', 'url', 'raw', 'status'],
      {
        Event_ID: '__eventId',
        ISP: '__isp',
        Area: '__city',
        Recorded_DateTime: 'timestamp',
        Source_Name: 'source',
        Source_URL: 'url',
        Notes: 'raw',
        Record_Class: 'status',
      },
    );

    appendedCounts.Cleaned_Events = appendSchemaRows_(
      ss,
      'Cleaned_Events',
      tabs.Cleaned_Events || [],
      ['timestamp', 'source', 'service', 'category', 'cleaned', 'severity'],
      {
        Event_ID: '__eventId',
        Recorded_DateTime: 'timestamp',
        Source_Name: 'source',
        ISP_Std: '__isp',
        Area_Std: '__city',
        Reported_Service_Type: 'category',
        Classification_Basis: 'cleaned',
        Data_Check: 'severity',
      },
    );

    appendedCounts.Cleaning_Log = appendSchemaRows_(
      ss,
      'Cleaning_Log',
      tabs.Cleaning_Log || [],
      ['timestamp', 'source', 'action', 'original', 'cleaned', 'status'],
      {
        Date: 'timestamp',
        Sheet: 'source',
        'Action taken': 'action',
        Original: 'original',
        Reason: 'cleaned',
        Status: 'status',
      },
    );

    appendedCounts.Source_Verification = appendSchemaRows_(
      ss,
      'Source_Verification',
      tabs.Source_Verification || [],
      ['timestamp', 'source', 'url', 'event', 'status', 'notes'],
      {
        Event_ID: '__eventId',
        ISP: '__isp',
        Reported_City: '__city',
        Recorded_DateTime: 'timestamp',
        Source_Type: 'source',
        Source_URL: 'url',
        Verification_Status: 'status',
        Missing_Requirements: 'notes',
      },
    );

    appendedCounts.Event_Analysis = appendSchemaRows_(
      ss,
      'Event_Analysis',
      tabs.Event_Analysis || [],
      ['timestamp', 'service', 'category', 'severity', 'summary', 'impact'],
      {
        Event_ID: '__eventId',
        ISP: '__isp',
        Area: '__city',
        Recorded_DateTime: 'timestamp',
        Reported_Service_Type: 'category',
        Severity: 'severity',
        Classification_Basis: 'summary',
        Impact: 'impact',
      },
    );

    appendedCounts['Narrative Reports'] = appendSchemaRows_(
      ss,
      'Narrative Reports',
      tabs['Narrative Reports'] || [],
      ['timestamp', 'title', 'trigger', 'report'],
      {
        Date: 'timestamp',
        Title: 'title',
        Trigger: 'trigger',
        Report: 'report',
      },
    );

    return ContentService.createTextOutput(
      JSON.stringify({
        ok: true,
        action: action || 'syncCollectedData',
        updatedAt: body.timestamp || new Date().toISOString(),
        appended: appendedCounts,
      }),
    ).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function appendSchemaRows_(ss, sheetName, records, defaultColumns, legacyHeaderMap) {
  if (!records || !records.length) return 0;
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.appendRow(defaultColumns);
  }

  var values = sheet.getDataRange().getValues();
  if (!values || values.length === 0) {
    sheet.appendRow(defaultColumns);
    values = [defaultColumns];
  }

  var headerRowIdx = 0;
  for (var r = 0; r < Math.min(values.length, 6); r++) {
    var rowText = values[r].join('|').toLowerCase();
    if (
      rowText.indexOf('timestamp') !== -1 ||
      rowText.indexOf('event_id') !== -1 ||
      rowText.indexOf('log_id') !== -1 ||
      rowText.indexOf('title') !== -1
    ) {
      headerRowIdx = r;
      break;
    }
  }

  var headers = values[headerRowIdx] || defaultColumns;
  var existingSignatures = {};
  for (var i = headerRowIdx + 1; i < values.length; i++) {
    var sig = values[i].map(function (v) { return String(v || '').trim(); }).join('|');
    if (sig) existingSignatures[sig] = true;
  }

  var rowsToAppend = [];
  for (var j = 0; j < records.length; j++) {
    var rec = records[j] || {};
    var textPool = String(rec.raw || rec.cleaned || rec.summary || rec.event || '');
    var idMatch = textPool.match(/EVENTS-\d+/i);
    var derivedEventId = idMatch ? idMatch[0].toUpperCase() : '';
    var serviceParts = String(rec.service || rec.event || '').split(/[—-]/);
    var derivedIsp = serviceParts[0] ? String(serviceParts[0]).replace(/EVENTS-\d+/i, '').trim() : '';
    var derivedCity = serviceParts[1] ? String(serviceParts[1]).replace(/[()]/g, '').trim() : '';
    var derived = {
      __eventId: derivedEventId,
      __isp: derivedIsp || String(rec.service || ''),
      __city: derivedCity || 'Metro Manila (NCR)',
    };

    var outRow = [];
    for (var c = 0; c < headers.length; c++) {
      var colName = String(headers[c] || '').trim();
      var lowerCol = colName.toLowerCase();
      var val;
      if (rec[colName] !== undefined) {
        val = rec[colName];
      } else if (rec[lowerCol] !== undefined) {
        val = rec[lowerCol];
      } else if (legacyHeaderMap[colName]) {
        var mappedKey = legacyHeaderMap[colName];
        val = derived[mappedKey] !== undefined ? derived[mappedKey] : rec[mappedKey];
      } else {
        val = '';
      }
      outRow.push(val === undefined || val === null ? '' : val);
    }
    var rowSig = outRow.map(function (v) { return String(v || '').trim(); }).join('|');
    if (!rowSig || existingSignatures[rowSig]) continue;
    existingSignatures[rowSig] = true;
    rowsToAppend.push(outRow);
  }

  if (rowsToAppend.length > 0) {
    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, rowsToAppend.length, headers.length).setValues(rowsToAppend);
  }
  return rowsToAppend.length;
}
