# Feature implementation and verification

Checked entries are available locally. Unchecked entries still require engineering or verification before a production launch.

## Platform and licensing
- [x] Keep Next.js, React, FastAPI, pandas and OpenPyXL. Add ECharts, GridStack, Argon2id, TOTP, RapidFuzz and DuckDB. No required vendor account.
- [x] Pin backend environment, npm lock and repeatable 131-component dependency metadata inventory.
- [ ] Audit nested precompiled code, produce distribution-specific notice bundles, evaluate exact model licenses and run vulnerability scans before release.
- [ ] Remove redundant Recharts packages on a future dependency refresh.

## Website and customer experience
- [x] In-app homepage, interactive demo, marketplace, pricing, features, instructions, about, FAQ, contact, privacy, terms, refunds, registration, login and recovery views. Responsive CSS and theme switch.
- [x] Personal and organization workspaces, project counts, uploaded file names, projects, saved designs, favorites, orders, simulation receipts, activity, security settings and support tickets.
- [ ] Deep links, browser navigation, keyboard-only layout editing, WCAG testing, independent file library, notification center, purchase filters, tax invoices, subscriptions and jurisdiction-specific reviewed public policies.

## Identity and authorization
- [x] Argon2id, expiring HttpOnly cookies, origin checks, local authentication throttling, successful login events, account suspension and deletion.
- [x] SMTP verification, single-use password reset tokens, TOTP enrollment and sign-in. Membership checks on each scoped request. Customers, creators, support, finance, administrators and super administrators.
- [ ] Production mail configuration, enforced verification policy, MFA recovery, secret encryption, distributed throttling, tenant-level roles, identity-provider integration and immutable audit trails.
- [ ] Replace development SQLite initialization with versioned migrations, database constraints, transactional revocation tests, backup recovery and PostgreSQL isolation.

## Marketplace and designer
- [x] Fifteen categories, interactive sample plots, sample workbook downloads, expected fields, category search, sorting, pagination, favorites, similar chart suggestions, ratings and reviews.
- [x] Version 1 JSON import and export, personal versions and creator publication. Predefined operations, plan validation, colors, fonts, grid positions, pages, filters and calculated measures.
- [x] Draggable resizable cards, editable KPIs, group and measure selection, exact filters, date range, chart click filtering, duplication, undo and redo, desktop and mobile preview.
- [x] Bar, column, line, area, pie, donut, category scatter, single-row heatmap, treemap, waterfall, funnel, gauge, cards and tables.
- [ ] Independent multiple charts per page, full XY scatter and 2D heatmaps, explicit axis configuration, pivot tables, licensed geographic data, drill-down hierarchies and configurable interaction rules.
- [ ] Dedicated preview images, distinct industry layouts and business formulas, per-template pricing, moderation, migration tests for future schema versions and portable remapping of saved calculation plans.

## Data and analytics
- [x] CSV, XLSX sheet selection, manual header override, JSON and Parquet. Administrator-configured SQLite and DuckDB table snapshots.
- [x] Size and expansion checks, optional ClamAV process, column profiles, missing and duplicate counts, completeness score, opt-in trimming and deduplication, normalized synonyms and fuzzy matching with review.
- [x] Sum, count, distinct count, average, min, max, median, difference, ratio, margin, absolute ranking, running totals, date grouping and month/year growth. Optional loopback Ollama plan generation.
- [ ] PostgreSQL, MySQL, approved REST and optional authorized Microsoft Graph connectors, encrypted credentials, isolated network policy and storage abstraction. SharePoint and OneDrive links are unsupported.
- [ ] Automatic header inference, robust date and invalid-value diagnostics, decimal-safe accounting, statistical mapping, downloadable validation reports, general transformation editor and resource-limited background processing.
- [ ] Mandatory production scanning, parser sandbox and query deadlines across every ingestion and analytics path.

## Commerce and operation
- [x] Unpaid preview indication, simulated order creation, pending order reuse, success, cancellation, failure and server-side gated workbook downloads. No money is accepted.
- [ ] Production provider interface and independently verified fulfillment, refunds, chargebacks, billing records, permanent invoice retention, subscriptions, native Power BI delivery, PDF and slide exports.
- [ ] Live HTTPS deployment, security headers, monitoring, redacted logs, backups, disaster recovery, load testing and independent security review.

## Checks performed
- [x] 14 unittest cases cover baseline metrics, access isolation, role and membership enforcement, session invalidation, mocked email, TOTP, publishing, mapping, workbook data, simulator replays, multi-page storage, scanner failure and local source reads.
- [x] Next production build. Headless Edge on Windows registered a temporary account, selected a template, rendered the demo chart, unlocked the export in simulation and saved a project.
- [ ] Full browser matrix, visual regression, real SMTP, running ClamAV, local model inference, independent SBOM validation and production infrastructure tests. The FastAPI test client emits an httpx deprecation warning.
