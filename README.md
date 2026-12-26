# New Office Tracker

A small web app for tracking the new office setup: vendors, jobs, quotations, payments, purchases, snags and milestones. Partners open the shared link, type the team passcode, and everyone sees the same live data.

Built with Next.js 16. Data is saved in Upstash Redis, which you add from inside your Vercel project.

## What's in it

| Page | What it tracks |
| --- | --- |
| **Overview** | Overall progress, days to move-in, budget left, paid vs owed, what's overdue or due within 14 days, jobs by status, committed spend by category, milestones and recent activity |
| **Jobs & Tasks** | Job, area, category, vendor, ARx PIC, dates, status, progress %, priority, notes. Overdue jobs are flagged in red |
| **Vendors** | Contact person, role/service, phone (with a WhatsApp button), email, status, company, invoice/quotation files, priority, SSM no., address. A vendor can have several statuses at once, such as *Advance Payment Paid* + *Pending Tenancy Agreement*. On an empty Vendors page, **Import the 10 vendors from your list** loads your starting list |
| **Quotations** | Quote no, vendor, scope, category, amount, validity, status, quotation file. *Approved* quotes count as committed spend |
| **Payments** | Deposit / progress / final / retention payments, invoice no, due and paid dates, invoice/receipt files |
| **Purchases** | Furniture, IT, appliances and so on, with qty × unit price = total, supplier, ETA and status |
| **Snags** | Defects found during handover, with area, responsible vendor, priority, status and photos |
| **Milestones** | Key dates. A suggested list of 12 can be loaded with one click |

Each list has search, status filters, column sorting, a running total and **Export CSV**. Each change records who made it (from the name each person sets) and when. The app reloads data every 30 seconds and whenever someone comes back to the tab, so partners see each other's edits.

## Deploy to Vercel (about 5 minutes)

1. **Put the code on GitHub.** Create a new private repo and push this folder to it:
   ```bash
   git init && git add . && git commit -m "New office tracker"
   git remote add origin https://github.com/<you>/new-office-tracker.git
   git push -u origin main
   ```
2. **Import the repo in Vercel.** Go to vercel.com → **Add New… → Project**, pick the repo and click **Deploy**. The defaults are fine. The first deploy works, but shows a "No database connected" banner.
3. **Add the database.** In the project, open **Storage → Create Database → Upstash for Redis** (the free plan is plenty), then connect it to this project. Vercel adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` for you.
4. **Add file storage (for invoices and quotations).** In **Storage → Create Database → Blob**, choose **Private** access and connect it to this project. Vercel adds `BLOB_READ_WRITE_TOKEN` for you. Files are private: they open only through the app, for signed-in people.
5. **Set the passcode.** Open **Settings → Environment Variables** and add:
   - `APP_PASSCODE`: the passcode your partners will type (opens every tab)
   - `PURCHASES_PASSCODE` (optional): a second passcode that opens only the **Purchases** tab, to view and edit
   - `AUTH_SECRET` (optional, recommended): any long random string
6. **Redeploy.** Go to **Deployments → ⋯ → Redeploy**.
7. **Share it.** Send partners the URL (or use **Copy share link** in the sidebar) together with the passcode.

Alternatively, run `npx vercel` from this folder, then do steps 3–6 in the dashboard.

### Custom domain
In **Settings → Domains** you can add something like `office.arxmedia.co`.

## Run locally

```bash
npm install
cp .env.example .env.local   # set APP_PASSCODE; add the KV_* values to use the real database
npm run dev
```
Without the `KV_*` values, data is kept in memory and lost on restart. Without `APP_PASSCODE`, the app is open with no login, which is only meant for local testing.

## Files
- PDFs, images, Word, Excel and CSV files can be dragged onto an entry or chosen from your device.
- Size limit: if the project has a `BLOB_READ_WRITE_TOKEN` environment variable, files go straight from the browser to Blob and can be up to 25 MB. With Vercel's newer OIDC connection (only `BLOB_STORE_ID` is set), files pass through the app's server, which Vercel limits to 4 MB per file. To allow bigger files, copy the read-write token from the Blob store's settings, if it shows one, into `BLOB_READ_WRITE_TOKEN`.
- Removing a file from an entry, or deleting the entry, also deletes the file from storage when you save.
- Without a Blob store connected, everything else works and the upload box says file storage isn't connected yet.

## Security notes
- Everyone with the main passcode can view, edit and delete everything. The Purchases passcode can view, edit and delete purchases only; other tabs, the Overview, settings and other lists' files are blocked on the server, not just hidden. To remove someone's access, change `APP_PASSCODE` and redeploy. This signs everyone out.
- The login cookie is httpOnly and lasts 90 days.
- Pages are marked `noindex`, so search engines won't list them.

## Changing the lists
All lists, fields and dropdown options are defined in `lib/schema.ts`. For example, to add a trade, edit `TRADES`; to add a field, add one line to that list's `fields`. The table, form and CSV export pick up the change automatically.

## Data layout (Redis)
- `office:<list>`: one hash per list, where each field is a record id and each value is JSON
- `office:settings`: budget, move-in date and office name

To run a second tracker on the same database, set `DATA_PREFIX` (for example `branch2`).
