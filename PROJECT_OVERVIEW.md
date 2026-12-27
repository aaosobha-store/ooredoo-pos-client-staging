# Ooredoo POS Client — Project Overview & Documentation

Welcome to the **Ooredoo POS Client** project. This document provides a complete guide to understanding the project purpose, architecture, core functionalities, technology stack, folder structure, and local development setup.

---

## 📌 1. Project Overview

The **Ooredoo POS Client** is a web-based, role-oriented Point of Sale (POS) and retail management application designed specifically for telecom retail environments (Ooredoo franchises / partner shops).

It streamlines everyday cashier operations while giving managers and administrators full control over inventory, customer verification (KYC), store finances, and staff operations:
- **Fast Daily Operations:** Cashiers can sell SIM cards, process telecom top-ups ("Storm" recharges/bundles), ring up physical accessories, and automate USSD commands.
- **Back-Office Management:** Administrators can monitor real-time sales, track financial cash drawers, manage product/SIM stocks, handle employee payroll/advances, and audit system activities.
- **Resilience & Localization:** Built-in multi-language (i18n) support, LTR/RTL layout switching, and offline connection alerts.

---

## 🚀 2. Technology Stack

- **Core Framework:** [React 19](https://react.dev/) + [Vite 8](https://vitejs.dev/)
- **Routing:** [React Router v7](https://reactrouter.com/)
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com/) with PostCSS & Autoprefixer
- **HTTP Client:** [Axios](https://axios-http.com/) (configured with auth interceptors and environment base URLs)
- **Icons & Visuals:** [Lucide React](https://lucide.dev/) & SVG sprites
- **Barcodes & QR Codes:** `jsbarcode` (product label generation) & `qrcode.react`
- **Linting & Code Quality:** ESLint 10

---

## 🔑 3. Key Functional Modules

### 🛒 Cashier Portal (Point of Sale)
1. **Telecom Sales:**
   - **SIM Sales (`SimSaleModal`):** Register customer details, assign ICCID/MSISDN, and complete sales.
   - **Storm Recharges & Offers (`StormSaleModal`):** Instant mobile balance recharges and bundle subscriptions.
   - **Accessory Sales (`AccessorySaleModal`):** Ring up physical store items with barcode scanning/search.
2. **Automated USSD Terminal:**
   - Embedded interactive USSD command execution and tracking (`UssdTerminalModal`, `Ussdflow.js`).
   - Quick recall of recently recharged numbers (`RecentNumbers`).
3. **Payment Flexibility & Receipts:**
   - Cash, electronic card payments (`CardPaymentModal`), partial payments, and customer debts (`DebtModal`).
   - Direct thermal receipt preview and printing (`ReceiptModal`).
4. **Customer KYC & Corrections:**
   - Proactive correction alert banner (`CorrectionBanner`) and customer KYC editing (`CustomerCorrectionForm`).
5. **Cashier Self-Service:**
   - Register cash-out / drawer expense logging (`RegisterExpenseModal`).
   - Salary advance requests and personal ledger history (`CashierAdvancePanel`).

### 🛡️ Admin Portal (Back-Office & Management)
1. **Analytics & Reports:**
   - Real-time KPIs (`AdminDashboard`), daily closure reports (`DailyReports`), custom date-range queries (`DateRangeReports`), and monthly trend visualizations (`MonthlyTrends`).
2. **Catalog & Inventory:**
   - Products and accessories management (`ManageProducts`).
   - SIM card batches and serial tracking (`ManageSimStock`).
   - Telecom plan and offer configurations (`ManageOffers`).
   - Custom thermal barcode label layout designer and printer (`BarcodeSettings`, `barcodeLayout.js`, `barcodePrint.js`).
3. **Customer Database & Loyalty:**
   - Central customer records (`ManageCustomers`), KYC compliance verification (`CustomerValidation`), and loyalty points management (`LoyaltySettings`).
4. **Financial Control & Cash Management:**
   - Comprehensive cash drawer management (`CashManagement`), register audit ledgers (`RegisterLedger`), manual ledger corrections (`ManualLedgerHistory`), and store expense approvals (`AdminExpenses`).
5. **HR & Staff Management:**
   - User account & role-based permissions (`ManageUsers`).
   - Cashier shift auditing (`CashierHistory`), staff advances (`AdminAdvances`), and automated payroll calculations (`PayrollSection`, `Payrollsettings`).
6. **Security & Governance:**
   - Multi-Factor Authentication (`MfaChallenge`), route protection (`ProtectedRoute`), and full audit trail (`AuditLog`).

---

## 📁 4. Architecture & Repository Structure

```text
ooredoo-pos-client/
├── public/                 # Static assets (favicons, icon sprites)
├── src/
│   ├── api/                # API communication layers
│   │   ├── axios.js        # Base Axios client with JWT interceptors
│   │   ├── Financesapi.js  # Finance, ledger, expense, and payroll endpoints
│   │   └── Reportsapi.js   # Analytics and reporting endpoints
│   ├── assets/             # Brand images and SVGs
│   ├── components/         # Reusable UI elements, modals, and route guards
│   │   ├── ...             # Transaction modals (Sim, Storm, Accessory, Debt, Receipt)
│   │   ├── Layout.jsx      # Navigation layout shell (Sidebar, Header)
│   │   └── ProtectedRoute.jsx # Authentication and role gate
│   ├── context/            # React Contexts
│   │   ├── AuthContext.jsx       # Auth state, user profile, tokens, MFA
│   │   ├── AdminDataContext.jsx  # Cached back-office store data
│   │   └── LanguageContext.jsx   # Locale and RTL/LTR switching
│   ├── hooks/              # Custom hooks (useAuth, useOnlineStatus, useCorrectionAlerts)
│   ├── pages/              # Application views
│   │   ├── Login.jsx             # Staff sign-in & MFA entry
│   │   ├── cashier/              # Cashier routes (POSDashboard, Customers, etc.)
│   │   └── admin/                # Admin routes (Dashboard, Stock, Ledgers, Reports, etc.)
│   ├── utils/              # Utility functions, barcode printing, i18n dictionaries
│   ├── App.jsx             # Root routing configuration
│   ├── index.css           # Global Tailwind CSS directives
│   └── main.jsx            # React root mount point
├── .env.example            # Environment variables template
├── package.json            # Project dependencies and run scripts
└── vite.config.js          # Vite build configuration
```

---

## ⚙️ 5. Getting Started & Development

### Prerequisites
- [Node.js](https://nodejs.org/) (version 24.x)
- `npm` or `yarn` / `pnpm`

### Installation
1. Clone the repository and navigate to the project directory:
   ```bash
   cd ooredoo-pos-client
   ```
2. Install package dependencies:
   ```bash
   npm ci
   ```

### Configuration
Create a `.env` file in the project root based on `.env.example`:
```env
VITE_API_URL=http://localhost:5000/api
```

### Available Scripts
- **Start Development Server:**
  ```bash
  npm run dev
  ```
  Runs Vite dev server with host exposure (accessible locally and over LAN).
- **Build for Production:**
  ```bash
  npm run build
  ```
  Generates production-ready static assets in the `dist/` directory.
- **Run Linter:**
  ```bash
  npm run lint
  ```
- **Preview Production Build:**
  ```bash
  npm run preview
  ```
- **Run Unit Tests:**
  ```bash
  npm run test
  ```

---

## 🔒 6. Authentication & Roles

The system operates on **Role-Based Access Control (RBAC)**:
- **Cashier (`cashier`):** Access to `POSDashboard`, customer lookups, sale modals, register expenses, and personal history.
- **Admin / Manager (`admin`):** Full access to back-office dashboards, stock management, financial ledgers, reports, user configuration, and system audit logs.
- Unauthenticated requests are redirected to `/login`, and protected routes are strictly verified via `ProtectedRoute.jsx` and JWT tokens managed in `AuthContext.jsx`.
