# ERP mobile module status

The mobile drawer now keeps each module and page on its own Expo Router screen.

## API-backed pages

Existing dedicated screens remain in place for Account, HR, Payroll, Sales, CRM User Management, and the existing Transaction Approval page. Additional dedicated API-backed screens were added for:

- HR: Interviews (`/api/hr/interviews`)
- Reports: Income Statement, Balance Sheet, Cash Flow Report, Trial Balance, General Ledger, Journal Entries, and AR Aging (`/api/report/...`)
- Transactions: Transactions, Approvals, and Adjustments (`/api/transaction/...`)

The existing Account Head, Organization, Project, Account Type, and Accounts pages continue to use their own page-specific APIs and CRUD flows; they are not merged into a generic screen.

## Coming soon pages

The MVC source does not expose a dedicated API endpoint for these pages, so each has a separate screen that displays its own page name and `Coming soon`:

- Account: Posting Setup
- HR: Leave Requests, Attendance
- Inventory, Purchase, Projects
- Security: My Profile, User List, Roles & Permissions, Audit Logs

This status is based on the API controllers present in `ERP-Website/ERP.Web/Controllers/API`, not guessed functionality. When a corresponding MVC API is added, the dedicated route can be upgraded without changing unrelated pages.

## Verification

- `npx tsc --noEmit` passes.
- `npm run lint` completes with 0 errors; the repository still contains existing warnings in legacy screens.
