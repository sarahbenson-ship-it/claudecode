# OKR Pacing Dashboard — Google Apps Script

A web dashboard for visualizing OKR pacing data from your Google Spreadsheet.

## Files

| File | Purpose |
|------|---------|
| `Code.gs` | Server-side Apps Script: reads spreadsheet, parses OKR data, serves the web app |
| `Dashboard.html` | Client-side HTML/CSS/JS dashboard UI |
| `appsscript.json` | Apps Script project manifest |

## Setup Instructions

### 1. Open Google Apps Script

Go to [script.google.com](https://script.google.com) and click **New project**.

### 2. Add the files

- Rename the default `Code.gs` and paste in the contents of `Code.gs`
- Create a new HTML file named `Dashboard` (not `Dashboard.html`) and paste in the contents of `Dashboard.html`
- Replace the contents of `appsscript.json` (via Project Settings → Show appsscript.json)

### 3. Verify the Spreadsheet ID

In `Code.gs`, confirm the `SPREADSHEET_ID` at the top matches your spreadsheet:

```js
var SPREADSHEET_ID = '15VAI7_oAHv96ajv0skw0hIxklAWSHVG1rGnZ2eZEUPA';
```

### 4. Deploy as Web App

1. Click **Deploy → New deployment**
2. Select type: **Web app**
3. Set:
   - **Execute as**: Me (or User accessing the web app)
   - **Who has access**: Anyone with Google Account (or Anyone, for public)
4. Click **Deploy** and authorize permissions
5. Copy the Web App URL

### 5. Open the Dashboard

Visit the Web App URL in any browser. It will load all non-hidden sheets and display OKR pacing data with:

- Summary cards (On Track / At Risk / Off Track / Completed)
- Per-tab navigation
- Status donut chart + progress distribution bar chart
- Objective cards with nested Key Results
- Progress bars with year-pacing indicator
- Owner, due date, and notes metadata

## How Column Detection Works

The script auto-detects columns by matching header names to these patterns:

| Column | Detected by header containing |
|--------|-------------------------------|
| Objective | `objective`, `okr`, `goal` |
| Key Result | `key result`, `kr` |
| Owner | `owner`, `dri`, `responsible`, `assigned` |
| Target | `target`, `goal value` |
| Current | `current`, `actual`, `value` |
| Progress | `progress`, `%`, `percent`, `completion` |
| Status | `status`, `health`, `rag`, `track` |
| Due Date | `due`, `date`, `deadline`, `end` |
| Notes | `note`, `comment`, `description` |

If no progress column is found, it computes progress as `current / target × 100`.
If no status column is found, it infers status from progress vs. year pacing.

## Status Color Coding

| Status | Color |
|--------|-------|
| On Track / Green | Green |
| At Risk / Yellow | Amber |
| Off Track / Behind / Red | Red |
| Completed / Done | Blue |
