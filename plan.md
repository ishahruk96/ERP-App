# ERP Sales Module implementation

The Expo Router app keeps the existing login/session flow and uses `http://erp.byteheart.com` with the bearer token saved during login. The Sales module is split into separate Account-style pages: Customer Groups, Customers, Products, Price Rules, Salespersons, Quotations, Sales Orders, Deliveries, Invoices, Payments, Returns/Credit Notes, Commissions, and Reports/Dashboard.

Every page uses the shared `components/Sales/SalesPage.tsx` presentation pattern: blue page header, search toolbar, Add/action buttons, refresh control, paginated list, empty/error/loading states, details modal, and request form modal. Page wrappers under `app/(tabs)/Sales/` provide independent Expo Router routes and each selects its own Postman endpoint configuration from `lib/salesApi.ts`.
