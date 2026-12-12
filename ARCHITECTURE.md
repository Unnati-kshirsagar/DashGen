# Architecture

A browser talks to Next.js on loopback port 3000 and a FastAPI process on 8000. The API owns authentication, project records, uploaded bytes, validated calculations, order state and export authorization. The browser is untrusted. A local SQLite file is the development persistence boundary. Personal records use positive user IDs. Shared project, order and event scopes use negative organization IDs. For every scoped request the API derives the principal from an opaque session cookie and checks X-Organization against the membership table before assigning the owner. The header alone does not grant access. Shared members have equal project permissions. Membership management is owner-only. Shared database deployments should move to explicit tenant keys and PostgreSQL row-level policies with regression tests.

Only explicit fields and predefined operations flow from templates to pandas. UI data is rendered through React text nodes. Do not render template HTML or accept user supplied query text. The optional local model proposes a plan subject to the same calculation checks. Downloads must use server-side records and authenticated ownership. Visible previews can still be copied or captured.

## Deployment boundary

Run locally on a trusted computer. Restrict database and backup permissions to the service account. Use disk encryption. Before public hosting, add TLS, same-origin reverse proxy with body and request limits, signed releases, isolated parser processes with memory and time limits, mandatory malware scanning, secret rotation, email delivery, monitoring, restore drills, legal review and independent security testing. Move shared state and rate limits out of the process before scaling. Do not enable simulated payments in a public environment. Microsoft Graph and Power BI are proprietary optional services which may require accounts and licenses. Never fetch arbitrary submitted URLs.

## Modules

- accounts.py owns Argon2id credentials, hashed session tokens, suspension and schema initialization. Session duration is eight hours. The request guard in main.py checks the client header, origin, request size, authentication and membership. The per-process throttle applies to login, registration and security actions.
- portal.py owns role changes, SMTP codes, authenticator enrollment, organizations, favorites, tickets, reviews and activity. Templates remain user-owned across workspace switches.
- projects.py validates designs and sources, profiles mappings and stores the original file and transformation settings. Versioned personal templates can be promoted to a public catalog by an authorized creator. connectors.py scopes predefined snapshots and keeps paths off the client. schemas.py defines the calculation language.
- main.py recomputes from the stored source on each operation. Only allowlisted metric handlers can run. GridStack positions and chart settings are serialized as data. React and ECharts render the preview. The server constructs Excel reports from stored records after entitlement checks. Preview data can be copied.
- Order creation reuses a pending order. Simulation resolves it inside a database transaction. Repeating the same outcome is idempotent, a conflicting replay fails. Only success sets the project flag. A live provider must use independently verified settlement, currency, amount, owner and order checks, dedicated provider IDs, replay protection and revocation. Never accept a customer submitted success string for real money.

See [OWASP file upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) and [session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) for deployment review.
