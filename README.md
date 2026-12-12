# DashGen · private self-hosted development edition

A local Next.js and FastAPI dashboard studio with a persistent SQLite database. No paid service, cloud account, model, credit card or Power BI installation is required. This is a development build. Keep it on loopback and use non-sensitive data.

## Start on Windows

Use Python 3.11 x64 and Node 22. Dependencies are installed in this workspace. On a fresh copy run **install_windows.bat** once with internet access. Run **start_windows.bat** and open [DashGen](http://127.0.0.1:3000). Use the numeric address consistently for session cookies. The launcher starts two local servers. Close both terminal windows to stop. Changes to environment variables require a restart.

1. Choose **Get started**, enter an email and a password of 12–128 characters. The local build allows unverified personal workspaces.
2. Select **Create dashboard**, preview a design and download the sample workbook. Choose **Use demo dataset** for the original 192-row sample, or import your own file. The public gallery shows illustrative sample values.
3. Review the worksheet, header, duplicate rows, missing cells and suggested mappings. Explicitly approve any trimming or deduplication. Use **Confirm & generate**. Missing numeric inputs are skipped. Verify types and totals before relying on a result.
4. In **Builder**, edit measures, style, and title. Drag using a dotted handle or resize a card from its edge. The first measure drives the chart. Use **Apply & save**. Choosing a group or clicking a chart group also applies changes. **+ Page** creates a copy. Switching pages makes the selected page the primary one. Saved calculation templates require matching source columns.
5. Choose **Unlock export**, then simulate success, failure or cancellation. Success enables **Download XLSX** for that project. The workbook contains KPI and breakdown sheets per page. Excel uses a line, pie or bar chart depending on the selected design. This is an aggregate report, not a pixel-identical rendering or a native PBIX file. The simulator never charges money. The default price is a configurable example.
6. **Orders** shows local receipts, **History** shows account events or workspace downloads, and **Support** opens tickets. **Teams** lets an owner create a shared workspace and add other verified users. Members can read, edit, export and delete shared projects. Personal projects are separate. Saved templates and tickets are personal. Publishing a template exposes its configuration, including any field names and filter values, to visitors.

## Create the first administrator

From the dashgen3 directory run the following in a terminal. Use a new email. No default administrator or password is installed.

```powershell
.\.venv\Scripts\python.exe .\backend\accounts.py
```

Sign in as that super administrator and use **Admin** to assign roles. Customers create reports and save private designs. Creators can publish. Support staff reply to tickets. Finance staff see orders. Administrators manage regular accounts, publishing, tickets and orders. Only super administrators assign roles. Administrator access does not grant project file access.

## Optional services and configuration

Set environment variables before launching. No .env loader is included.

| Setting | Local behavior |
|---|---|
| PRICE_INR | Positive whole rupees per project, default 499 |
| PAYMENT_PROVIDER | Defaults to simulator on the supported loopback origin. Set disabled to block simulated checkout and exports. Never reuse simulation data for live sales. |
| CLAMSCAN | Absolute path to a ClamAV clamscan executable with current definitions. Scans via stdin before parsing. Configuration errors or detections block ingestion. Unset means no antivirus scan. |
| OLLAMA_MODEL | Disabled when unset. Choose an installed model after reviewing its exact model license. No model is bundled. |
| OLLAMA_URL | Local HTTP endpoint, default http://127.0.0.1:11435. The analyst sends profiles, current plan including filter values and the question. |
| DASHGEN_SOURCES | Absolute path to an operator-owned JSON configuration outside the repository |
| APP_ORIGIN | Default http://127.0.0.1:3000. API accepts this exact browser origin. |
| NEXT_PUBLIC_API | Browser API origin, default http://127.0.0.1:8000. Set before building. |

For email tests run a trusted local SMTP test inbox such as Mailpit bound to 127.0.0.1 on port 1025. Verification and password reset codes expire in 15 minutes. A shared development inbox exposes all codes, so never expose it publicly. Enable TOTP under **Account** by providing your password, copying the setup key into an authenticator and confirming the current code. No recovery codes yet.

Example operator file for trusted, read-only snapshots. A personal workspace uses the positive user ID. Organization 3 uses -3. Find the IDs in the local database. Never point a source at the application database. Use only administrator-controlled files and tables. The browser receives the selected rows as JSON for inspection and import.

```json
{
  "sales": {"workspace": 1, "type": "sqlite", "path": "C:/data/sales.db", "table": "sales"},
  "stock": {"workspace": -3, "type": "duckdb", "path": "C:/data/stock.duckdb", "table": "inventory"}
}
```

## Limits and data

Uploaded source bytes, TOTP keys, user records and plans live in backend/dashgen.sqlite3. Protect the database and backups with operating-system permissions and encrypted storage. Stop the server before copying a backup. There is no automatic upgrade path for intermediate development schemas. Deletion affects the active database, not old backups. No application source has been published.

Files support 15 MB, 200,000 rows, 100 columns, 80 MB expanded XLSX, 30 projects per workspace. JSON must be an array of flat objects. Date grouping requires a parseable column. Monthly growth compares the same calendar series one or twelve months back. Baseline zero yields a blank. Running totals follow sorted groups. Ordinary charts show up to 20 groups by absolute first measure, period series up to 120. Field matching scores are string similarities, not probabilities. Quality is completeness multiplied by the proportion of nonduplicate rows. Pandas inference may interpret dates, blanks, numeric IDs and floating point amounts differently from a workbook. No financial accuracy guarantee.

## Verification

```powershell
.\.venv\Scripts\python.exe inventory.py
Set-Location backend
..\.venv\Scripts\python.exe -m unittest -v
Set-Location ..\frontend
npm.cmd run build
node smoke.mjs
```

The browser check uses Windows Edge and Node 22 with a temporary profile and database. Stop existing servers on 3000, 8000 and 9337 first. See [the checklist](CHECKLIST.md), [architecture](ARCHITECTURE.md), [implementation plan](IMPLEMENTATION_PLAN.md), [license metadata](THIRD_PARTY_LICENSES.md) and [CycloneDX SBOM](sbom.cdx.json).
