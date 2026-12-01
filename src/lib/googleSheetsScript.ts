// Universal Google Apps Script for Empire Skills India Real-Time Google Sheets Sync
// Works for BOTH Main Admin Master Sheet (separate tab per franchise) AND Franchise Sheets (2 tabs: Students & Fees + Admin Royalty Ledger)

export const EMPIRE_GOOGLE_APPS_SCRIPT = `/**
 * Empire Skills India — Real-Time Google Sheets Sync Webhook
 * Setup: Extensions -> Apps Script -> Paste -> Deploy -> New Deployment -> Web App
 * Execute as: Me | Who has access: Anyone
 */

var STUDENT_HEADERS = [
  'App ID',
  'Enrollment No.',
  'Serial No.',
  'Student Name',
  'Father Name',
  'DOB',
  'Mobile',
  'Email',
  'Course',
  'Session',
  'Mode',
  'Admission Status',
  'Total Course Fee (₹)',
  'Fee Paid by Student (₹)',
  'Student Pending Fee (₹)',
  'Payment Status',
  'Applied Date',
  'Last Updated'
];

var ROYALTY_HEADERS = [
  'App ID',
  'Enrollment No.',
  'Serial No.',
  'Student Name',
  'Father Name',
  'Mobile',
  'Course',
  'Session',
  'Admission Status',
  'Total Course Fee (₹)',
  'Admin Share Total (₹500+15%)',
  'Paid to Main Admin (₹)',
  'Pending to Main Admin (₹)',
  'Admin Payment Status',
  'Forward UTR',
  'Applied Date',
  'Last Updated'
];

function studentRowToArray(r) {
  return [
    r.appId || '',
    r.enrollmentNumber || '',
    r.serialNumber || '',
    r.studentName || '',
    r.fatherName || '',
    r.dob || '',
    r.mobile || '',
    r.email || '',
    r.courseName || '',
    r.session || '',
    r.studyMode || 'Regular',
    r.admissionStatus || '',
    Number(r.totalCourseFee || 0),
    Number(r.studentFeePaid || 0),
    Number(r.studentFeePending || 0),
    r.paymentStatus || '',
    r.appliedDate || '',
    r.lastUpdated || ''
  ];
}

function royaltyRowToArray(r) {
  return [
    r.appId || '',
    r.enrollmentNumber || '',
    r.serialNumber || '',
    r.studentName || '',
    r.fatherName || '',
    r.mobile || '',
    r.courseName || '',
    r.session || '',
    r.admissionStatus || '',
    Number(r.totalCourseFee || 0),
    Number(r.adminShareTotal || 0),
    Number(r.paidToMainAdmin || 0),
    Number(r.pendingToAdmin || 0),
    r.settlementStatus || '',
    r.forwardUtr || '',
    r.appliedDate || '',
    r.lastUpdated || ''
  ];
}

function sanitizeTabName(name) {
  return String(name || 'Students')
    .replace(/[:\\\\/?*\\[\\]]+/g, ' ')
    .trim()
    .slice(0, 95) || 'Students';
}

function ensureSheet(ss, tabName, headers) {
  var safe = sanitizeTabName(tabName);
  var sheet = ss.getSheetByName(safe);
  if (!sheet) {
    sheet = ss.insertSheet(safe);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground('#0B3D62')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.hideColumns(1); // Hide internal App ID column cleanly
  }
  return sheet;
}

function upsertRow(sheet, headers, values) {
  var appId = String(values[0] || '');
  var lastRow = sheet.getLastRow();
  var targetRow = -1;
  if (lastRow > 1 && appId) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === appId) {
        targetRow = i + 2;
        break;
      }
    }
  }
  if (targetRow === -1) {
    targetRow = lastRow + 1;
  }
  sheet.getRange(targetRow, 1, 1, headers.length).setValues([values]);
}

function replaceAllRows(sheet, headers, rowsArray) {
  sheet.clearContents();
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length)
    .setBackground('#0B3D62')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold');
  sheet.setFrozenRows(1);
  if (rowsArray.length > 0) {
    sheet.getRange(2, 1, rowsArray.length, headers.length).setValues(rowsArray);
  }
  try { sheet.hideColumns(1); } catch (e) {}
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var mode = data.mode || '';

    if (mode === 'upsert_admin') {
      var headers = data.isMainCenter ? STUDENT_HEADERS : ROYALTY_HEADERS;
      var arr = data.isMainCenter ? studentRowToArray(data.row) : royaltyRowToArray(data.row);
      var sh = ensureSheet(ss, data.tabName, headers);
      upsertRow(sh, headers, arr);
    } else if (mode === 'full_sync_admin') {
      var centers = data.centers || [];
      for (var c = 0; c < centers.length; c++) {
        var ctr = centers[c];
        var h = ctr.isMainCenter ? STUDENT_HEADERS : ROYALTY_HEADERS;
        var s = ensureSheet(ss, ctr.tabName, h);
        var mapped = (ctr.rows || []).map(function (r) {
          return ctr.isMainCenter ? studentRowToArray(r) : royaltyRowToArray(r);
        });
        replaceAllRows(s, h, mapped);
      }
    } else if (mode === 'upsert_franchise') {
      if (data.studentRow) {
        var sh1 = ensureSheet(ss, 'Students & Fees', STUDENT_HEADERS);
        upsertRow(sh1, STUDENT_HEADERS, studentRowToArray(data.studentRow));
      }
      if (!data.isMainCenter && data.royaltyRow) {
        var sh2 = ensureSheet(ss, 'Admin Royalty Ledger', ROYALTY_HEADERS);
        upsertRow(sh2, ROYALTY_HEADERS, royaltyRowToArray(data.royaltyRow));
      }
    } else if (mode === 'full_sync_franchise') {
      var s1 = ensureSheet(ss, 'Students & Fees', STUDENT_HEADERS);
      replaceAllRows(s1, STUDENT_HEADERS, (data.studentRows || []).map(studentRowToArray));
      if (!data.isMainCenter) {
        var s2 = ensureSheet(ss, 'Admin Royalty Ledger', ROYALTY_HEADERS);
        replaceAllRows(s2, ROYALTY_HEADERS, (data.royaltyRows || []).map(royaltyRowToArray));
      }
    } else {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Unknown sync mode' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, service: 'Empire Skills India Google Sheet Webhook Active' }))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
