import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, test } from 'vitest';
import { AuthContext } from '../src/context/authState';
import { ProtectedRoute } from '../src/components/ProtectedRoute';

function open(path, user) {
  render(<AuthContext.Provider value={{ user, isAdmin: user?.role === 'admin', isAuthenticated: Boolean(user), isLoading: false }}>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>Login</p>} />
        <Route path="/pos" element={<p>Checkout</p>} />
        <Route path="/admin/dashboard" element={<p>Overview</p>} />
        <Route element={<ProtectedRoute requireHeadOffice />}>
          <Route path="/admin/users" element={<p>Head Office users</p>} />
        </Route>
        <Route element={<ProtectedRoute requireStoreAdmin />}>
          <Route path="/admin/staff" element={<p>Store cashiers</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  </AuthContext.Provider>);
}

test.each([
  ['/admin/users', null, 'Login'],
  ['/admin/users', { role:'admin', storeId:1 }, 'Overview'],
  ['/admin/users', { role:'admin', isSuperuser:true }, 'Head Office users'],
  ['/admin/staff', { role:'admin', isSuperuser:true }, 'Overview'],
  ['/admin/staff', { role:'admin', storeId:1 }, 'Store cashiers'],
  ['/admin/staff', { role:'cashier', storeId:1 }, 'Checkout'],
])('%s routes the authenticated role to its allowed workspace', (path,user,expected) => {
  open(path,user);
  expect(screen.getByText(expected)).toBeTruthy();
});
