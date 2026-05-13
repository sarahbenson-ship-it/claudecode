var SPREADSHEET_ID = '15VAI7_oAHv96ajv0skw0hIxklAWSHVG1rGnZ2eZEUPA';

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Dashboard')
    .setTitle('OKR Pacing Dashboard')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function getAllSheetData() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sheets = ss.getSheets();
  var result = [];

  sheets.forEach(function(sheet) {
    var name = sheet.getName();
    // Skip hidden sheets
    if (sheet.isSheetHidden()) return;

    var data = sheet.getDataRange().getValues();
    if (data.length < 2) return;

    result.push({
      name: name,
      sheetId: sheet.getSheetId(),
      data: data
    });
  });

  return result;
}

function getOKRData() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sheets = ss.getSheets();
  var dashboardData = {
    tabs: [],
    summary: { total: 0, onTrack: 0, atRisk: 0, offTrack: 0, completed: 0 }
  };

  sheets.forEach(function(sheet) {
    if (sheet.isSheetHidden()) return;

    var name = sheet.getName();
    var data = sheet.getDataRange().getValues();
    if (data.length < 2) return;

    var headers = data[0].map(function(h) { return String(h).trim().toLowerCase(); });
    var colMap = detectColumns(headers);

    var okrs = [];
    var currentObjective = null;

    for (var i = 1; i < data.length; i++) {
      var row = data[i];
      var rowEmpty = row.every(function(cell) { return cell === '' || cell === null; });
      if (rowEmpty) continue;

      var item = buildOKRItem(row, headers, colMap);
      if (!item) continue;

      // Detect if this row is an Objective or Key Result
      if (item.type === 'objective' || (colMap.objective >= 0 && row[colMap.objective] !== '')) {
        currentObjective = item;
        currentObjective.keyResults = [];
        okrs.push(currentObjective);
      } else if (currentObjective && item.label) {
        currentObjective.keyResults = currentObjective.keyResults || [];
        currentObjective.keyResults.push(item);
      } else if (item.label) {
        // Flat structure - treat every row as an item
        okrs.push(item);
      }

      // Tally summary
      var status = item.status ? item.status.toLowerCase() : '';
      if (status.includes('on track') || status.includes('green')) dashboardData.summary.onTrack++;
      else if (status.includes('at risk') || status.includes('yellow')) dashboardData.summary.atRisk++;
      else if (status.includes('off track') || status.includes('behind') || status.includes('red')) dashboardData.summary.offTrack++;
      else if (status.includes('complete') || status.includes('done')) dashboardData.summary.completed++;
      dashboardData.summary.total++;
    }

    if (okrs.length > 0) {
      dashboardData.tabs.push({ name: name, okrs: okrs });
    }
  });

  return dashboardData;
}

function detectColumns(headers) {
  var map = {
    objective: -1,
    keyResult: -1,
    owner: -1,
    target: -1,
    current: -1,
    progress: -1,
    status: -1,
    dueDate: -1,
    notes: -1,
    label: -1,
    quarter: -1
  };

  headers.forEach(function(h, i) {
    if (/^objective|^okr\b|^goal/.test(h)) map.objective = i;
    else if (/key result|kr\b|key_result/.test(h)) map.keyResult = i;
    else if (/owner|dri|responsible|assigned/.test(h)) map.owner = i;
    else if (/target|goal value|goal$/.test(h)) map.target = i;
    else if (/current|actual|value|result$/.test(h)) map.current = i;
    else if (/progress|%|percent|completion/.test(h)) map.progress = i;
    else if (/status|health|rag|track/.test(h)) map.status = i;
    else if (/due|date|deadline|end/.test(h)) map.dueDate = i;
    else if (/note|comment|description|detail/.test(h)) map.notes = i;
    else if (/quarter|q[1-4]/.test(h)) map.quarter = i;

    // Fallback: first non-empty text column is the label
    if (map.label === -1 && /name|title|item|objective|kr|key/.test(h)) map.label = i;
  });

  // If no label column found, use first column
  if (map.label === -1) map.label = 0;

  return map;
}

function buildOKRItem(row, headers, colMap) {
  var label = colMap.label >= 0 ? String(row[colMap.label] || '').trim() : '';
  if (!label) return null;

  var progress = 0;
  var target = null;
  var current = null;

  if (colMap.progress >= 0 && row[colMap.progress] !== '') {
    var rawProgress = row[colMap.progress];
    if (typeof rawProgress === 'number') {
      progress = rawProgress <= 1 ? rawProgress * 100 : rawProgress;
    } else {
      progress = parseFloat(String(rawProgress).replace('%', '')) || 0;
    }
  } else if (colMap.target >= 0 && colMap.current >= 0) {
    target = parseFloat(row[colMap.target]) || null;
    current = parseFloat(row[colMap.current]) || null;
    if (target && current !== null) {
      progress = Math.min(100, (current / target) * 100);
    }
  }

  var status = colMap.status >= 0 ? String(row[colMap.status] || '').trim() : inferStatus(progress);
  var owner = colMap.owner >= 0 ? String(row[colMap.owner] || '').trim() : '';
  var notes = colMap.notes >= 0 ? String(row[colMap.notes] || '').trim() : '';
  var dueDate = colMap.dueDate >= 0 ? formatDate(row[colMap.dueDate]) : '';

  // Detect type: if the objective column is filled but kr column is empty, it's an objective
  var type = 'item';
  if (colMap.objective >= 0 && row[colMap.objective] !== '') {
    if (colMap.keyResult >= 0 && row[colMap.keyResult] === '') type = 'objective';
    else if (colMap.keyResult < 0) type = 'objective';
  }
  if (colMap.keyResult >= 0 && row[colMap.keyResult] !== '') {
    type = 'keyResult';
    label = String(row[colMap.keyResult]).trim() || label;
  }

  return {
    label: label,
    type: type,
    progress: Math.round(progress * 10) / 10,
    target: target,
    current: current,
    status: status || inferStatus(progress),
    owner: owner,
    notes: notes,
    dueDate: dueDate,
    keyResults: []
  };
}

function inferStatus(progress) {
  // Simple pacing: assume linear progress needed by today within the year
  var now = new Date();
  var startOfYear = new Date(now.getFullYear(), 0, 1);
  var endOfYear = new Date(now.getFullYear(), 11, 31);
  var yearProgress = (now - startOfYear) / (endOfYear - startOfYear) * 100;

  var delta = progress - yearProgress;
  if (progress >= 100) return 'Completed';
  if (delta >= -5) return 'On Track';
  if (delta >= -20) return 'At Risk';
  return 'Off Track';
}

function formatDate(val) {
  if (!val) return '';
  if (val instanceof Date) return Utilities.formatDate(val, Session.getScriptTimeZone(), 'MMM d, yyyy');
  return String(val);
}

// Called from client-side JS
function getSpreadsheetName() {
  return SpreadsheetApp.openById(SPREADSHEET_ID).getName();
}

// ── Salesforce Integration ────────────────────────────────────────────────────
// Requires Script Properties: SALESFORCE_CLIENT_ID, SALESFORCE_CLIENT_SECRET
// Optional: SALESFORCE_LOGIN_URL (defaults to https://login.salesforce.com)

function getSalesforceConfigured_() {
  var props = PropertiesService.getScriptProperties();
  return !!(props.getProperty('SALESFORCE_CLIENT_ID') && props.getProperty('SALESFORCE_CLIENT_SECRET'));
}

function getSalesforceService_() {
  var props = PropertiesService.getScriptProperties();
  var loginUrl = props.getProperty('SALESFORCE_LOGIN_URL') || 'https://login.salesforce.com';
  return OAuth2.createService('salesforce')
    .setAuthorizationBaseUrl(loginUrl + '/services/oauth2/authorize')
    .setTokenUrl(loginUrl + '/services/oauth2/token')
    .setClientId(props.getProperty('SALESFORCE_CLIENT_ID'))
    .setClientSecret(props.getProperty('SALESFORCE_CLIENT_SECRET'))
    .setCallbackFunction('authCallbackSalesforce')
    .setPropertyStore(PropertiesService.getUserProperties())
    .setScope('api refresh_token');
}

function authCallbackSalesforce(request) {
  var authorized = getSalesforceService_().handleCallback(request);
  return HtmlService.createHtmlOutput(
    authorized
      ? '<p style="font-family:sans-serif;padding:24px">Salesforce connected! You can close this window and refresh the dashboard.</p>'
      : '<p style="font-family:sans-serif;color:red;padding:24px">Authorization failed. Please try again.</p>'
  );
}

function getSalesforceData() {
  if (!getSalesforceConfigured_()) {
    return { connected: false, notConfigured: true };
  }

  var service = getSalesforceService_();
  if (!service.hasAccess()) {
    return { connected: false, authUrl: service.getAuthorizationUrl() };
  }

  var tokenData = service.getToken();
  var instanceUrl = tokenData.instance_url;
  if (!instanceUrl) {
    service.reset();
    return { connected: false, authUrl: getSalesforceService_().getAuthorizationUrl() };
  }

  var soql = 'SELECT Id,Name,Amount,StageName,CloseDate,Probability,' +
             'Owner.Name,Account.Name FROM Opportunity WHERE IsClosed=false ' +
             'ORDER BY CloseDate ASC LIMIT 200';

  var resp = UrlFetchApp.fetch(
    instanceUrl + '/services/data/v59.0/query?q=' + encodeURIComponent(soql),
    { headers: { Authorization: 'Bearer ' + service.getAccessToken() }, muteHttpExceptions: true }
  );

  if (resp.getResponseCode() === 401) {
    service.reset();
    return { connected: false, authUrl: getSalesforceService_().getAuthorizationUrl() };
  }
  if (resp.getResponseCode() !== 200) {
    return { connected: true, error: 'Salesforce API error (' + resp.getResponseCode() + '): ' + resp.getContentText().substring(0, 200) };
  }

  var records = JSON.parse(resp.getContentText()).records || [];
  var opps = records.map(function(r) {
    return {
      name: r.Name,
      account: r.Account ? r.Account.Name : '',
      amount: r.Amount || 0,
      stage: r.StageName,
      closeDate: r.CloseDate || '',
      owner: r.Owner ? r.Owner.Name : '',
      probability: r.Probability || 0
    };
  });

  var totalPipeline = 0, weightedPipeline = 0, byStage = {};
  opps.forEach(function(o) {
    totalPipeline += o.amount;
    weightedPipeline += o.amount * o.probability / 100;
    if (!byStage[o.stage]) byStage[o.stage] = { count: 0, amount: 0 };
    byStage[o.stage].count++;
    byStage[o.stage].amount += o.amount;
  });

  return {
    connected: true,
    opportunities: opps,
    summary: {
      totalOpportunities: opps.length,
      totalPipeline: totalPipeline,
      weightedPipeline: weightedPipeline,
      byStage: byStage
    }
  };
}

function disconnectSalesforce() {
  if (getSalesforceConfigured_()) getSalesforceService_().reset();
}
