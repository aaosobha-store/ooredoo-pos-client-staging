import { lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AdminDataProvider } from './context/AdminDataProvider';
import { LanguageProvider } from './context/LanguageProvider';
import { ProtectedRoute } from './components/ProtectedRoute';
import Layout from './components/Layout';
import Login from './pages/Login';
import POSDashboard from './pages/cashier/POSDashboard';
import { StoreOverview, StoreStaff, StoreAudit } from './pages/admin/StoreWorkspace';

// Keep checkout and receipt printing available without another route download.
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const ManageUsers = lazy(() => import('./pages/admin/ManageUsers'));
const ManageOffers = lazy(() => import('./pages/admin/ManageOffers'));
const CashierCustomers = lazy(() => import('./pages/cashier/Customers'));
const CashManagement = lazy(() => import('./pages/admin/CashManagement'));
const StoreAhlaBalances = lazy(() => import('./pages/admin/StoreAhlaBalances'));
const DailyReports = lazy(() => import('./pages/admin/DailyReports'));
const ManageProducts = lazy(() => import('./pages/admin/ManageProducts'));
const ManageCustomers = lazy(() => import('./pages/admin/ManageCustomers'));
const AdminAdvances = lazy(() => import('./pages/admin/AdminAdvances'));
const AdminExpenses = lazy(() => import('./pages/admin/AdminExpenses'));
const DateRangeReports = lazy(() => import('./pages/admin/DateRangeReports'));
const AuditLog = lazy(() => import('./pages/admin/AuditLog'));
const CashierHistory = lazy(() => import('./pages/admin/CashierHistory'));
const MonthlyTrends = lazy(() => import('./pages/admin/MonthlyTrends'));
const LoyaltySettings = lazy(() => import('./pages/admin/LoyaltySettings'));
const ManageSimStock = lazy(() => import('./pages/admin/ManageSimStock'));
const BarcodeSettings = lazy(() => import('./pages/admin/BarcodeSettings'));
const ReceiptSettings = lazy(() => import('./pages/admin/ReceiptSettings'));
const RegisterLedger = lazy(() => import('./pages/admin/RegisterLedger'));
const CustomerValidation = lazy(() => import('./pages/admin/CustomerValidation'));
const ChangePassword = lazy(() => import('./pages/ChangePassword'));
const Suppliers = lazy(() => import('./pages/admin/Suppliers'));
const Purchases = lazy(() => import('./pages/admin/Purchases'));
const StockManagement = lazy(() => import('./pages/admin/StockManagement'));

function App() {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <AuthProvider>
          <AdminDataProvider>
            <Routes>
              {/* Public Route */}
              <Route path="/login" element={<Login />} />

              {/* Protected Routes (Wrapped in Layout) */}
              <Route element={<ProtectedRoute />}>
                <Route element={<Layout />}>
                  
                  {/* Any logged-in user: change own password (SMS + authenticator) */}
                  <Route path="/account/password" element={<ChangePassword />} />

                  {/* Cashier-Only Routes */}
                  <Route element={<ProtectedRoute requireCashier={true} />}>
                    <Route path="/pos" element={<POSDashboard />} />
                    <Route path="/cashier/customers" element={<CashierCustomers />} />
                  </Route>

                  {/* Admin-Only Routes */}
                  <Route element={<ProtectedRoute requireAdmin={true} />}>
                    <Route path="/admin/dashboard" element={<StoreOverview />} />
                    <Route element={<ProtectedRoute requireHeadOffice />}>
                      <Route path="/admin/stores" element={<StoreOverview key="manage-stores" manage />} />
                      <Route path="/admin/users" element={<ManageUsers />} />
                      <Route path="/admin/platform" element={<AdminDashboard />} />
                    </Route>
                    <Route element={<ProtectedRoute requireStoreAdmin />}>
                      <Route path="/admin/ahla" element={<StoreAhlaBalances />} />
                      <Route path="/admin/staff" element={<StoreStaff />} />
                      <Route path="/admin/store-audit" element={<StoreAudit />} />
                    </Route>
                    <Route path="/admin/customers" element={<ManageCustomers />} />
                    <Route path="/admin/products" element={<ManageProducts />} />
                    <Route path="/admin/loyalty" element={<LoyaltySettings />} />
                    <Route path="/admin/purchases" element={<Purchases />} />
                    <Route path="/admin/stock-management" element={<StockManagement />} />
                    <Route element={<ProtectedRoute requireHeadOffice />}>
                    <Route path="/admin/offers" element={<ManageOffers />} />
                    <Route path="/admin/finances" element={<CashManagement />} />
                    <Route path="/admin/advances" element={<AdminAdvances />} />
                    <Route path="/admin/expenses" element={<AdminExpenses />} />
                    <Route path="/admin/reports" element={<DailyReports />} />
                    <Route path="/admin/reports/range" element={<DateRangeReports />} />
                    <Route path="/admin/reports/trends" element={<MonthlyTrends />} />
                    <Route path="/admin/reports/cashier" element={<CashierHistory />} />
                    <Route path="/admin/audit" element={<AuditLog />} />
                    <Route path="/admin/stock" element={<ManageSimStock />} />
                    <Route path="/admin/barcode-settings" element={<BarcodeSettings />} />
                    <Route path="/admin/receipt-settings" element={<ReceiptSettings />} />
                    <Route path="/admin/suppliers" element={<Suppliers />} />
                    <Route path="/admin/register-ledger" element={<RegisterLedger />} />
                    <Route path="/admin/customer-validation" element={<CustomerValidation />} />
                    </Route>
                  </Route>

                </Route>
              </Route>

              {/* Catch-all redirect */}
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </AdminDataProvider>
        </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
  );
}

export default App;
