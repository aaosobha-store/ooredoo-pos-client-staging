// Compare production builds using the same machine and a fresh browser context per navigation.
// Only loopback assets and in-memory API fixtures are used. Never contact a configured backend.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const builds = process.argv.slice(2);
if (!builds.length) builds.push('dist');
const rounds = Number(process.env.POS_PERF_RUNS || 7);
assert(Number.isSafeInteger(rounds) && rounds > 0);
const profile = { offline: false, latency: 80, downloadThroughput: 1_250_000, uploadThroughput: 250_000 };
const slowdown = 4;
const product = { id: 14, name: 'Fixture cable', price: 200, real_price: 100, stock_quantity: 3, is_active: true };
const receipt = { id: 5, ticket_id: 'TEST-5', type: 'accessory', description: product.name,
  amount: 200, created_at: '2026-12-26T10:00:00Z' };

async function serve(dir) {
  const headers = Object.fromEntries(readFileSync(resolve(dir, '_headers'), 'utf8').split('\n')
    .filter(line => line.startsWith('  ')).map(line => { const i=line.indexOf(':'); return [line.slice(2,i),line.slice(i+1).trim()]; }));
  const files = new Map();
  for (const name of ['index.html', ...readdirSync(resolve(dir, 'assets')).map(f => 'assets/' + f)]) {
    const type = { js: 'text/javascript', css: 'text/css', html: 'text/html' }[name.split('.').pop()];
    if (type) files.set('/' + name, { type, bytes: gzipSync(readFileSync(resolve(dir, name))) });
  }
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = files.get(['/pos', '/admin/reports/range'].includes(path) ? '/index.html' : path);
    if (!file) return res.writeHead(404).end();
    res.writeHead(200, { ...headers, 'Content-Type': file.type, 'Content-Encoding': 'gzip',
      'Content-Length': file.bytes.length, 'Cache-Control': 'no-store' });
    res.end(file.bytes);
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
  return { server, origin: 'http://127.0.0.1:' + server.address().port };
}

async function measure(browser, origin, role, checkPrint) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
  try {
    const errors = [], orders = [];
    const cashier = role === 'cashier';
    const fixtures = {
      '/auth/me': { id: 44, role, full_name: 'Fixture operator', store_id: cashier ? 1 : null, isSuperuser: !cashier, store_name: 'Test' },
      '/auth/refresh': { accessToken: 'synthetic-token' },
      '/products': [product], '/sessions?status=open': [{ id: 8, opening_cash: 100 }],
      '/sessions/8/totals': { sales_cash: 0 }, '/card-payments/me': { total: 0 },
      '/settings/loyalty': {}, '/settings/receipt-print': {}, '/customers/pop-reminders': { customers: [] },
      '/customer-validation/alerts': {}, '/sales/batch': receipt,
    };
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === origin) return route.continue();
      if (!url.pathname.startsWith('/api/')) return route.abort();
      const path = url.pathname.slice(4);
      if (request.method() === 'POST') {
        if (!['/sales/batch', '/auth/refresh'].includes(path)) errors.push('Unexpected POST ' + path);
        else if (path === '/sales/batch') orders.push(request.postDataJSON());
      }
      const data = fixtures[path + url.search] ?? fixtures[path] ?? [];
      await route.fulfill({ status: path === '/sales/batch' ? 201 : 200,
        headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' },
        json: { success: true, data } });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', e => errors.push(e.message));
    const session = await context.newCDPSession(page);
    await session.send('Network.enable');
    await session.send('Network.setCacheDisabled', { cacheDisabled: true });
    await session.send('Network.emulateNetworkConditions', profile);
    await session.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
    await page.addInitScript(isCashier => {
      localStorage.removeItem('accessToken');
      window.cspViolations = [];
      document.addEventListener('securitypolicyviolation', event => window.cspViolations.push(event.violatedDirective));
      window.print = () => { window.printRequested = true; };
      const button = label => Array.from(document.querySelectorAll('button')).find(el =>
        !el.disabled && el.getClientRects().length && el.textContent.includes(label));
      function sample() {
        const now = performance.now();
        if (!isCashier) {
          if (Array.from(document.querySelectorAll('h1')).some(el => el.textContent.includes('Date-Range Reports'))) {
            window.result = { reportMs: now };
            return;
          }
        } else if (!window.readyAt) {
          const sell = button('Sell Accessory / Phone');
          if (sell) {
            window.readyAt = now;
            sell.click();
          }
        } else if (!window.pickedAt) {
          const pick = button('Fixture cable');
          if (pick) {
            window.pickedAt = now;
            pick.click();
          }
        } else if (button('Confirm & Charge')) {
          window.result = { startMs: window.readyAt, checkoutMs: now };
          return;
        }
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }, cashier);
    const pathname = cashier ? '/pos' : '/admin/reports/range';
    await page.goto(origin + pathname, { waitUntil: 'commit' });
    try {
      await page.waitForFunction(() => window.result);
    } catch {
      throw new Error(JSON.stringify({ role, errors, screen: (await page.locator('body').innerText()).slice(0, 300) }));
    }
    const stats = await page.evaluate(() => {
      const js = performance.getEntriesByType('resource').filter(entry => entry.name.endsWith('.js'));
      return { ...window.result, jsBytes: js.reduce((sum, e) => sum + e.encodedBodySize, 0),
        files: js.map(e => e.name.split('/').pop()) };
    });
    assert(stats.jsBytes > 0);
    assert.equal(new URL(page.url()).pathname, pathname);
    if (cashier) {
      await page.getByRole('button', { name: /Confirm & Charge/ }).click();
      const section = page.locator('#print-section');
      await section.waitFor({ state: 'visible' });
      assert.match(await section.innerText(), /Fixture cable/i);
      assert.equal(orders.length, 1);
      assert.equal(orders[0].items[0].product_id, product.id);
      if (checkPrint) {
        await page.getByRole('button', { name: 'Print Receipt' }).click();
        assert(await page.evaluate(() => window.printRequested));
        await page.emulateMedia({ media: 'print' });
        assert(await section.isVisible());
        const pdf = await page.pdf({ printBackground: true });
        assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
      }
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(await page.evaluate(() => window.cspViolations), []);
    assert.equal(await page.evaluate(() => localStorage.getItem('accessToken')), null);
    return stats;
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const servers = [];
try {
  for (const dir of builds) servers.push(await serve(dir));
  console.log(JSON.stringify({ chrome: browser.version(), rounds, profile, slowdown }));
  const records = builds.map(() => []);
  for (let run = 0; run < rounds; run++) {
    // Rotate order so the same build does not always run first.
    for (let offset = 0; offset < builds.length; offset++) {
      const i = (run + offset) % builds.length;
      const stats = await measure(browser, servers[i].origin, 'cashier', run === 0);
      records[i].push(stats);
      console.log(JSON.stringify({ build: i, run: run + 1, start: Math.round(stats.startMs), checkout: Math.round(stats.checkoutMs) }));
    }
  }
  for (const [i, rows] of records.entries()) {
    const median = name => {
      const times = rows.map(row => row[name]).sort((a, b) => a - b);
      return Math.round((times[Math.floor((rounds - 1) / 2)] + times[Math.floor(rounds / 2)]) / 2);
    };
    const admin = await measure(browser, servers[i].origin, 'admin', false);
    console.log(JSON.stringify({ build: i, startMs: median('startMs'), checkoutMs: median('checkoutMs'),
      gzipJS: rows[0].jsBytes, files: rows[0].files, directAdminMs: Math.round(admin.reportMs),
      checkoutAndPrint: 'passed' }));
  }
} finally {
  await browser.close();
  servers.forEach(({ server }) => server.close());
}
