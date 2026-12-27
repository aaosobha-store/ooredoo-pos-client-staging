import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { StrictMode, useState } from 'react';
import { LanguageProvider } from '../src/context/LanguageProvider';
import { AdminDataContext } from '../src/context/AdminDataContext';
import { AuthContext } from '../src/context/authState';
import AdminAdvances from '../src/pages/admin/AdminAdvances';
import ManageProducts from '../src/pages/admin/ManageProducts';
import StockDocuments from '../src/pages/admin/StockDocuments';
import CustomerSearchInput from '../src/components/CustomerSearchInput';
import { ReceiptContent } from '../src/components/ReceiptModal';
import { safeCsvCell } from '../src/utils/csv';
import { importResult } from '../src/utils/importResult';
import api from '../src/api/axios';

function Lookup() {
  const [phone, setPhone] = useState('');
  return <>
    <CustomerSearchInput value={phone} onPhoneChange={setPhone} placeholder="Buyer" />
    <button onClick={() => setPhone('0000000000')}>Recent</button>
    <button onClick={() => setPhone('')}>Clear</button>
  </>;
}

it('discards old search matches and reflects externally selected and cleared phone numbers', async () => {
  vi.spyOn(api,'get').mockResolvedValue({data:{data:[{ id:1, phone_number:'0000000000', first_name:'Sample', last_name:'Buyer' }]}});
  render(<LanguageProvider><Lookup /></LanguageProvider>);
  const box = screen.getByPlaceholderText('Buyer');
  fireEvent.change(box,{target:{value:'Sam'}});
  await screen.findByText('Sample Buyer');
  fireEvent.change(box,{target:{value:'S'}});
  expect(screen.queryByText('Sample Buyer')).toBeNull();
  fireEvent.click(screen.getByText('Recent'));
  expect(box.value).toBe('0000000000');
  fireEvent.click(screen.getByText('Clear'));
  expect(box.value).toBe('');
});

it('loads payroll once during StrictMode remount and refreshes only on request', async () => {
  const get = vi.spyOn(api,'get').mockResolvedValue({data:{data:{items:[]}}});
  render(<StrictMode><LanguageProvider><AdminAdvances /></LanguageProvider></StrictMode>);
  const calls = () => get.mock.calls.filter(([url])=>url==='/advances/salary').length;
  await waitFor(()=>expect(calls()).toBe(1));
  fireEvent.click(screen.getByRole('button',{name:/^refresh$/i}));
  await waitFor(()=>expect(calls()).toBe(2));
});

it('shows a stable placeholder when a receipt has no ticket identifier', () => {
  const receipt = <ReceiptContent transaction={{amount:10,created_at:'2026-12-26'}}
    settings={{show_ticket_id:true}} t={key=>key} />;
  const view = render(receipt);
  expect(screen.getByText('#—')).toBeTruthy();
  view.rerender(receipt);
  expect(screen.getByText('#—')).toBeTruthy();
});

it('passes the delivery reference through the real upload form and respects cancel', async () => {
  vi.spyOn(api,'get').mockResolvedValue({data:{data:[]}});
  const post = vi.spyOn(api,'post').mockResolvedValue({data:{message:'Accepted 1, skipped 0, rejected 0.'}});
  const prompt = vi.spyOn(window,'prompt').mockReturnValueOnce(null).mockReturnValueOnce('  store-2026-1 ');
  const alert = vi.spyOn(window,'alert').mockImplementation(()=>{});
  const refreshAdminData = vi.fn();
  const {container} = render(<MemoryRouter><LanguageProvider>
    <AuthContext.Provider value={{user:{isSuperuser:true,storeId:null}}}>
    <AdminDataContext.Provider value={{adminData:{},refreshAdminData}}>
      <ManageProducts />
    </AdminDataContext.Provider>
    </AuthContext.Provider>
  </LanguageProvider></MemoryRouter>);
  const file = new File(['Name,Stock\nCable,1'],'sample.csv');
  const select = () => fireEvent.change(container.querySelector('input[type=file]'),{target:{files:[file]}});
  select();
  expect(post).not.toHaveBeenCalled();
  select();
  await waitFor(()=>expect(refreshAdminData).toHaveBeenCalledOnce());
  expect(prompt).toHaveBeenCalledTimes(2);
  expect(post.mock.calls[0][0]).toBe('/products/bulk-upload');
  expect(post.mock.calls[0][1].get('delivery_reference')).toBe('store-2026-1');
  expect(alert).toHaveBeenCalledWith('Accepted 1, skipped 0, rejected 0.');
});

it('edits a store listing without writing the shared product or resending an unchanged stock count', async () => {
  const product = {id:7,name:'Cable',sku:'CABLE',price:125,real_price:80,commission_amount:5,stock_quantity:3,is_active:true};
  const refreshAdminData = vi.fn();
  const put = vi.spyOn(api,'put').mockResolvedValue({data:{data:product}});
  render(<MemoryRouter><LanguageProvider>
    <AuthContext.Provider value={{user:{storeId:2,storeName:'Shop B'}}}>
      <AdminDataContext.Provider value={{adminData:{products:[product]},refreshAdminData}}>
        <ManageProducts />
      </AdminDataContext.Provider>
    </AuthContext.Provider>
  </LanguageProvider></MemoryRouter>);
  expect(screen.getByRole('heading',{name:/Shop B/})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:/^edit$/i}));
  fireEvent.change(screen.getByLabelText('Sale price'),{target:{value:'175'}});
  fireEvent.click(screen.getByRole('button',{name:/^save$/i}));
  await waitFor(()=>expect(refreshAdminData).toHaveBeenCalledOnce());
  expect(put).toHaveBeenCalledWith('/products/7/store-listing',
    {price:'175',real_price:80,commission_amount:5,is_active:true});
});

it('keeps the selected source store and offers only admin destinations for transfers', async () => {
  const resources = {
    '/inventory/transfers': [],
    '/stores': [{id:2,name:'Source',role:'admin'},{id:3,name:'Destination',role:'admin'},{id:4,name:'Cashier only',role:'cashier'}],
    '/products': [{id:7,name:'Cable',sku:'CABLE'}],
  };
  vi.spyOn(api,'get').mockImplementation(async url => ({data:{data:resources[url]}}));
  const post = vi.spyOn(api,'post').mockResolvedValue({data:{data:{id:1}}});
  render(<LanguageProvider>
    <AuthContext.Provider value={{user:{storeId:2,isSuperuser:false}}}>
      <StockDocuments transfer />
    </AuthContext.Provider>
  </LanguageProvider>);
  const destination = screen.getByLabelText('Destination store');
  await within(destination).findByRole('option',{name:'Destination'});
  expect(screen.getByLabelText('Source store').disabled).toBe(true);
  expect(within(destination).queryByRole('option',{name:'Cashier only'})).toBeNull();
  fireEvent.change(destination,{target:{value:'3'}});
  fireEvent.change(screen.getByLabelText('Product'),{target:{value:'7'}});
  fireEvent.click(screen.getByRole('button',{name:/^save$/i}));
  await waitFor(()=>expect(post).toHaveBeenCalledWith('/inventory/transfers',expect.objectContaining({
    from_store_id:2,to_store_id:3,items:[{product_id:7,quantity:1}],
  })));
});

it('guards customer CSV text and renders rejected batch totals', () => {
  expect(safeCsvCell('  =1+2')).toBe('"\'=1+2"');
  expect(safeCsvCell('00123')).toBe('"\'00123"');
  expect(safeCsvCell('Buyer; "A"')).toBe('"Buyer; ""A"""');
  expect(importResult({ message:'Invalid Stock.',accepted:0,skipped:1,rejected:2 }))
    .toBe('Invalid Stock. Accepted 0, skipped 1, rejected 2.');
});
