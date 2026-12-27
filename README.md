# Ooredoo POS Client — Store & Point of Sale Management System

A comprehensive, role-based Point of Sale (POS) and retail management web application built with **React** and **Vite**. Designed specifically for telecom retail operations (Ooredoo), this client application streamlines daily cashier transactions—such as SIM card activations, "Storm" top-ups/recharges, USSD terminal flows, and accessory sales—while providing store administrators with full control over inventory, customer KYC validation, financial ledgers, expenses, and employee payroll.

## 🌟 Key Features

### 🛒 Cashier Portal (Point of Sale)

* **Telecom & Retail Sales:** Dedicated workflows for selling **SIM Cards** (`SimSaleModal`), **Storm Recharges & Offers** (`StormSaleModal`), and **Store Accessories** (`AccessorySaleModal`).

* **Integrated USSD Terminal:** Built-in USSD flow automation (`UssdTerminalModal` & `Ussdflow.js`) to execute and track telecom operations directly from the POS interface, complete with quick access to recently used phone numbers (`RecentNumbers`).

* **Flexible Payment Processing:** Support for cash, card payments (`CardPaymentModal`), and customer credit/debt tracking (`DebtModal`), paired with instant receipt generation (`ReceiptModal`).

* **Customer KYC & Corrections:** Real-time alerts (`CorrectionBanner`) when customer registration records require document or data corrections (`CustomerCorrectionForm`).

* **Cashier Self-Service:** Cashiers can log register expenses (`RegisterExpenseModal`), request or view salary advances (`CashierAdvancePanel`), and review their personal transaction ledgers and date-range performance reports.

### 🛡️ Admin Portal (Back-Office & Management)

* **Analytics & Reporting:** Real-time metrics via `AdminDashboard`, granular `DailyReports`, customizable `DateRangeReports`, and long-term `MonthlyTrends`.

* **Inventory & Catalog Management:** Full CRUD operations for physical products/accessories (`ManageProducts`), SIM card stock (`ManageSimStock`), and telecom promotional plans (`ManageOffers`).

* **Custom Barcode Printing:** Visual layout configuration and thermal label printing for product barcodes (`BarcodeSettings`, `barcodeLayout.js`, `barcodePrint.js`).

* **Customer Validation & Loyalty:** Centralized customer database (`ManageCustomers`), KYC compliance review (`CustomerValidation`), and configurable loyalty rewards (`LoyaltySettings`).

* **Financial & Cash Management:** Complete oversight of store cash flow (`CashManagement`), automated register ledgers (`RegisterLedger`), manual ledger adjustments (`ManualLedgerHistory`), and store-wide expense approvals (`AdminExpenses`).

* **HR & Payroll:** Manage staff accounts (`ManageUsers`), audit individual cashier activity (`CashierHistory`), oversee staff advances (`AdminAdvances`), and calculate employee compensation (`PayrollSection` & `Payrollsettings`).

* **Security & Auditing:** Multi-Factor Authentication (`MfaChallenge`), Role-Based Access Control (`ProtectedRoute`), and a comprehensive system `AuditLog` tracking sensitive actions.

### 🌐 System-Wide Capabilities

* **Multi-Language Support (i18n):** Built-in internationalization context and translation utilities (`LanguageContext`, `i18n.js`, `translations.js`).

* **Offline Resilience:** Automatic network status detection (`useOnlineStatus`) with visual warnings (`OfflineBanner`) when connectivity drops.

## 📁 Repository Structure & File Guide

Below is a complete breakdown of the repository structure and what each file does:

```
aaosobha-store-ooredoo-pos-client/
├── public/
│   ├── favicon.svg                  # Application favicon
│   └── icons.svg                    # Shared SVG icon sprite
├── src/
│   ├── api/                         # Backend API communication layer
│   │   ├── axios.js                 # Configured Axios instance (uses VITE_API_URL & auth interceptors)
│   │   ├── Financesapi.js           # API calls for ledgers, cash management, expenses, and payroll
│   │   └── Reportsapi.js            # API calls for daily, date-range, and monthly analytics
│   │
│   ├── assets/                      # Static images and branding assets
│   │   ├── hero.png
│   │   ├── react.svg
│   │   └── vite.svg
│   │
│   ├── components/                  # Reusable UI components & transaction modals
│   │   ├── AccessorySaleModal.jsx   # Modal for ringing up physical accessories & products
│   │   ├── CardPaymentModal.jsx     # Electronic/card payment processing interface
│   │   ├── CashierAdvancePanel.jsx  # Panel for cashiers to view/request salary advances
│   │   ├── CorrectionBanner.jsx     # Alert banner notifying cashiers of pending KYC corrections
│   │   ├── CustomerBrowser.jsx      # Full directory modal to browse and filter customers
│   │   ├── CustomerCorrectionForm.jsx # Form to submit updated customer KYC details
│   │   ├── CustomerEditModal.jsx    # Modal for modifying existing customer profiles
│   │   ├── CustomerPicker.jsx       # Quick-select component to attach a customer to a sale
│   │   ├── CustomerSearchInput.jsx  # Autocomplete search bar for finding customers
│   │   ├── DateRangePicker.jsx      # Reusable calendar date-range selector for reports
│   │   ├── DebtModal.jsx            # Modal for recording partial payments and customer debt
│   │   ├── Layout.jsx               # Main application shell (sidebar, navigation, header)
│   │   ├── MfaChallenge.jsx         # Two-factor / Multi-factor authentication verification screen
│   │   ├── OfflineBanner.jsx        # Top warning bar displayed when internet connection is lost
│   │   ├── ProtectedRoute.jsx       # Route guard enforcing authentication and user roles
│   │   ├── ReceiptModal.jsx         # Printable transaction receipt preview
│   │   ├── RecentNumbers.jsx        # Quick-select list of recently recharged phone numbers
│   │   ├── RegisterExpenseModal.jsx # Modal for cashiers to log drawer payouts/expenses
│   │   ├── SimSaleModal.jsx         # Workflow modal for selling and registering new SIM cards
│   │   ├── StormSaleModal.jsx       # Workflow modal for Ooredoo Storm top-ups and bundle activations
│   │   └── UssdTerminalModal.jsx    # Interactive USSD command runner and response viewer
│   │
│   ├── context/                     # React Context providers for global state
│   │   ├── AdminDataContext.jsx     # Caches and shares administrative data across admin views
│   │   ├── AuthContext.jsx          # Manages user sessions, JWT tokens, MFA state, and roles
│   │   └── LanguageContext.jsx      # Manages active locale and UI direction (LTR/RTL)
│   │
│   ├── hooks/                       # Custom React hooks
│   │   ├── useAuth.js               # Shortcut hook to consume AuthContext
│   │   ├── useCorrectionAlerts.js   # Polls/fetches pending customer validation corrections
│   │   └── useOnlineStatus.js       # Listens to browser online/offline network events
│   │
│   ├── pages/                       # Application views & route targets
│   │   ├── Login.jsx                # Staff authentication login page
│   │   ├── ChangePassword.jsx       # Account password update page
│   │   │
│   │   ├── cashier/                 # Cashier-specific workspace pages
│   │   │   ├── POSDashboard.jsx     # Primary POS register screen for daily sales
│   │   │   ├── Customers.jsx        # Cashier view for managing customer records and debts
│   │   │   ├── TransactionLedger.jsx# Chronological log of the cashier's shift transactions
│   │   │   └── CashierDateRangeReport.jsx # Cashier's personal sales summary over a date range
│   │   │
│   │   └── admin/                   # Administrator back-office pages
│   │       ├── AdminDashboard.jsx   # Executive overview of store revenue, stock, and alerts
│   │       ├── AdminAdvances.jsx    # Review and approve/reject employee salary advances
│   │       ├── AdminExpenses.jsx    # Track, categorize, and audit store operational expenses
│   │       ├── AuditLog.jsx         # Immutable security log of system-wide user actions
│   │       ├── BarcodeSettings.jsx  # Customize barcode sticker dimensions and print layouts
│   │       ├── CashManagement.jsx   # Reconcile physical cash drawers and safe balances
│   │       ├── CashierHistory.jsx   # Inspect historical shift performance per cashier
│   │       ├── CustomerValidation.jsx # Approve or flag customer SIM registration documents
│   │       ├── DailyReports.jsx     # End-of-day financial and sales breakdown
│   │       ├── DateRangeReports.jsx # Custom period financial analytics and exportable reports
│   │       ├── LoyaltySettings.jsx  # Configure points, tiers, and customer loyalty rules
│   │       ├── ManageCustomers.jsx  # Master customer database administration
│   │       ├── ManageOffers.jsx     # Configure Ooredoo plans, bundles, and pricing
│   │       ├── ManageProducts.jsx   # Inventory management for phones, cases, and accessories
│   │       ├── ManageSimStock.jsx   # Track available, sold, and damaged SIM card serials (ICCID)
│   │       ├── ManageUsers.jsx      # Create and manage cashier/admin accounts and permissions
│   │       ├── ManualLedgerHistory.jsx # Audit trail of manual balance adjustments
│   │       ├── MonthlyTrends.jsx    # Visual charts comparing month-over-month store growth
│   │       ├── PayrollSection.jsx   # Calculate salaries, commissions, deductions, and payouts
│   │       ├── Payrollsettings.jsx  # Configure base pay rates, commission rules, and shifts
│   │       └── RegisterLedger.jsx   # Master financial ledger for all POS registers
│   │
│   ├── utils/                       # Helper functions and business logic utilities
│   │   ├── barcodeLayout.js         # Calculates coordinates and styling for barcode labels
│   │   ├── barcodePrint.js          # Triggers browser/thermal print jobs for generated barcodes
│   │   ├── i18n.js                  # Translation lookup helper functions
│   │   ├── recentNumbers.js         # LocalStorage manager for caching recent customer phone numbers
│   │   ├── translations.js          # Dictionary of UI strings across supported languages
│   │   └── Ussdflow.js              # State machine and string builder for telecom USSD codes
│   │
│   ├── App.jsx                      # Root component defining application routing
│   ├── main.jsx                     # React DOM entry point wrapping global providers
│   └── index.css                    # Global stylesheet and design tokens
│
├── .env                             # Environment variables (API endpoint configuration)
├── .gitignore                       # Git ignored files and folders
├── .vercelignore                    # Vercel deployment ignore rules
├── eslint.config.js                 # ESLint code quality configuration
├── index.html                       # HTML entry template
├── package.json                     # Project dependencies and npm scripts
└── vite.config.js                   # Vite bundler configuration

```

## 🚀 Getting Started

### Prerequisites

* **Node.js** (v24.x)

* **npm** (v9.x or higher)

* Access to the running backend POS API server.

### 1. Clone the Repository

```
git clone <your-repository-url>
cd aaosobha-store-ooredoo-pos-client

```

### 2. Install Dependencies

```
npm ci

```

### 3. Configure Environment Variables

Create or update the `.env` file in the root directory so the client knows where to send API requests:

```
VITE_API_URL=https://your-backend-api-domain.com/api

```

### 4. Run the Development Server

```
npm run dev

```

For everyday use, open `http://127.0.0.1:5173`. The server binds only to loopback and stops if the port is occupied.

Use `npm run dev:lan` only for an approved device test on a private network. It binds all IPv4 interfaces. Restrict access to the test device, use synthetic records, and set `VITE_API_URL` to a test API reachable by the device. Configure the matching test origin in the API. Use a trusted HTTPS origin for secure browser features such as checkout UUID generation. Stop the process when testing is complete.

For product imports, enter a unique delivery reference and reuse it when retrying. A new reference means a new delivery, even for identical items. Leaving it blank deduplicates by file contents. Keep the same choice on retry. Use at most 500 data rows and check accepted, skipped and rejected counts before proceeding.

### 5. Test and build

Run `npm test -- --run` and `npm run lint` under Node 24. The terminal and handover tests use jsdom, a simulated API, and synthetic data. Closing a shift leaves the operator signed in. Use **Logout** before changing cashiers.

Use **Check result** after an uncertain checkout. Do not repeat a telecom charge. If there is no recoverable response, have a supervisor match the reference with provider and sales records before acknowledging reconciliation. Only opaque operation references are kept for retries in this browser profile. Checkout requires Web Locks on a secure origin. Tabs of the same profile and origin share references and cannot run the same shift operation concurrently. Do not clear site data or switch profiles during reconciliation. If the reference is unavailable, a supervisor must match the original request against provider and sales records before anyone resubmits. The terminal requires batch checkout and operation lookup. Pause checkout, settle in-flight payments, update the API and reload the updated POS before resuming.

### 6. Build for deployment

To create an optimized production build inside the `dist/` folder:

```
npm run build

```

The ordinary build is for local checks. For a release, set `VITE_API_URL` to the approved HTTPS API URL including the API path and `POS_APPROVED_API_ORIGIN` to its exact origin (scheme, host and optional port). Run `npm run build:release`. Keep all secrets out of the client. No other `VITE_*` variables are accepted for a release. The POS workflow reads these two settings from repository variables and labels the release artifact with the checkout SHA.

Verify `dist/_headers` on both the home page and a nested route on the destination host. Check barcode display, receipt printing and report-only CSP messages on a real terminal before enforcing a stricter policy.

To preview the release build locally, keep the same environment and pass `-- --mode release` to the preview command.

```
npm run preview

```

### 7. Measure cold startup and checkout

Use Node 24 and an installed Google Chrome. `playwright-core` is a development dependency and uses the installed browser. Run the production build before measuring.

```bash
npm run build
npm run test:perf
```

To compare a saved baseline and candidate on the same machine, run `npm run test:perf -- path/to/baseline dist`. Supply directories containing local production builds with the default API URL. The runner serves each build on loopback, intercepts API requests with synthetic data and blocks other external requests. It alternates build order over seven rounds by default. Set `POS_PERF_RUNS` to a different positive integer to change the number of rounds.

Each round opens `/pos` in a fresh Chrome context with cache disabled, a 1366 × 768 viewport, 4× CPU slowdown, 80 ms network latency and 10 Mbps down / 2 Mbps up. The timer starts at navigation with a synthetic signed-in cashier. Startup ends at the first visible, enabled accessory sale button. Checkout readiness ends at the enabled confirmation button after selecting a fixture product. The runner reports medians and compressed JavaScript bytes actually transferred. It also checks one sale per checkout, receipt display, the print action, print-to-PDF output and direct admin navigation to `/admin/reports/range`.

Use the same build mode and network profile on both sides. Keep the previous build outside `dist` because Vite replaces that directory. Hardware, printer output and real API latency require separate device checks. For deployment, serve split assets from `/assets/` and retain the previous hashed assets while older tabs are active.

## 🛠️ Tech Stack

* **Framework:** React (with Hooks & Context API)

* **Build Tool:** Vite

* **HTTP Client:** Axios

* **Routing & Protection:** Custom Role-Based Route Guards (`ProtectedRoute.jsx`)

* **Styling:** Custom CSS (`index.css`)

* **Hosting** — The included Wrangler configuration serves the `dist` directory with SPA fallback.

## Dependency review

The proposed lockfile reviewer is `@aaosobha-store`, the repository owner. The local CODEOWNERS file covers the manifest, lockfile and workflows. Dependabot configuration requests npm and GitHub Actions updates on Mondays. The first scheduled manual review is **28 December 2026**. For each deferred update, record the package, installed and proposed versions, reason, owner and next review date. No package upgrade was selected for deferral in this pass.

Before publishing, verify that Dependabot alerts reach the designated reviewer and confirm the required checks on `main` in GitHub branch rules. Check account notification preferences separately. After any change to staff workflows, rerun the cashier/admin and cross-store scenarios and have the access matrix reviewed. Require the client job, including lint with zero warnings, tests and build.
