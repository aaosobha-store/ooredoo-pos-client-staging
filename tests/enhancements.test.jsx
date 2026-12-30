import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { visiblePoll } from '../src/hooks/visiblePoll';
import { canUseGlobalFinance } from '../src/utils/capabilities';
import { AuthContext } from '../src/context/authState';
import { useCorrectionAlerts } from '../src/hooks/useCorrectionAlerts';
import { LanguageProvider } from '../src/context/LanguageProvider';
import PendingRecharges from '../src/components/PendingRecharges';
import api, { getAccessToken, setAccessToken } from '../src/api/axios';
import { moneyPost } from '../src/api/operations';
import AccessorySaleModal from '../src/components/AccessorySaleModal';
import { translations } from '../src/utils/translations';

test('finance controls deny visitors and store scope, including scoped superusers', () => {
  for (const user of [null,{}, {role:'cashier',storeId:1},{role:'admin',storeId:1},{isSuperuser:true,storeId:1}]) {
    expect(canUseGlobalFinance(user)).toBe(false);
  }
  expect(canUseGlobalFinance({isSuperuser:true,storeId:null})).toBe(true);
});

test('tokens remain in memory and remove the legacy stored key', () => {
  localStorage.setItem('accessToken','legacy');
  setAccessToken('memory-only');
  expect(getAccessToken()).toBe('memory-only');
  expect(localStorage.getItem('accessToken')).toBeNull();
});

test('polls every 30 seconds and pauses in hidden tabs', async () => {
  vi.useFakeTimers();
  let visibility='visible';
  const visibilitySpy=vi.spyOn(document,'visibilityState','get').mockImplementation(()=>visibility);
  const work=vi.fn().mockResolvedValue(undefined);
  const stop=visiblePoll(work);
  await vi.advanceTimersByTimeAsync(29000);expect(work).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1000);expect(work).toHaveBeenCalledTimes(2);
  visibility='hidden';document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(90000);expect(work).toHaveBeenCalledTimes(2);
  visibility='visible';document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(0);expect(work).toHaveBeenCalledTimes(3);
  stop();visibilitySpy.mockRestore();vi.useRealTimers();
});

test('store accounts never request blocked alerts', async () => {
  const get=vi.spyOn(api,'get');
  function Alerts(){useCorrectionAlerts();return null;}
  render(<AuthContext.Provider value={{user:{role:'cashier',storeId:1}}}><Alerts /></AuthContext.Provider>);
  await act(async()=>{});
  expect(get).not.toHaveBeenCalled();
});

test('uncertain money action is recovered using its original ticket', async () => {
  setAccessToken('x.'+btoa(JSON.stringify({sub:12}))+'.x');
  const post=vi.spyOn(api,'post').mockRejectedValueOnce(new Error('Timeout'));
  await expect(moneyPost('/finances/expenses',{amount:10})).rejects.toThrow('Timeout');
  const key=post.mock.calls[0][2].headers['Idempotency-Key'];
  const get=vi.spyOn(api,'get').mockResolvedValue({data:{kind:'expense',result:{id:7,amount:10}}});
  expect((await moneyPost('/finances/expenses',{amount:10})).data.data.id).toBe(7);
  expect(get).toHaveBeenCalledWith('/sales/operations/'+key);
  expect(post).toHaveBeenCalledTimes(1);
});

test('recovery retains the server recharge reference when adding to the basket', async () => {
  vi.spyOn(api,'get').mockResolvedValue({data:{data:[{id:'recharge-id',session_id:4,amount:100,target_number:'0555000000'}]}});
  const recover=vi.fn();
  render(<LanguageProvider><PendingRecharges sessionId={4} onRecover={recover} /></LanguageProvider>);
  fireEvent.click(await screen.findByRole('button',{name:'Add to basket'}));
  await waitFor(()=>expect(recover).toHaveBeenCalledWith(expect.objectContaining({pending_recharge_id:'recharge-id',amount:100,type:'storm'})));
});

test('Arabic product search is labeled, focused and Escape closes it', async () => {
  localStorage.setItem('pos_language','ar');
  const close=vi.fn();
  vi.spyOn(api,'get').mockResolvedValue({data:{data:{}}});
  render(<AuthContext.Provider value={{user:{role:'cashier',storeId:1}}}><LanguageProvider>
    <AccessorySaleModal sessionId={4} catalog={{products:[{id:1,name:'Synthetic cable',price:100,stock_quantity:3}]}}
      onClose={close} onComplete={vi.fn()} onAddToCart={vi.fn()} sharedCustomer={{loyaltySettings:{}}} />
  </LanguageProvider></AuthContext.Provider>);
  const search=screen.getByLabelText(translations.ar['modal.scan_search']);
  await waitFor(()=>expect(document.activeElement).toBe(search));
  expect(document.documentElement.dir).toBe('rtl');
  expect(screen.getByText(translations.ar['counter.stock']+': 3')).toBeTruthy();
  fireEvent.keyDown(document,{key:'Escape'});expect(close).toHaveBeenCalledOnce();
});
