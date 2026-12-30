import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'node:path';
import process from 'node:process';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, resolve('.'), ['VITE_', 'POS_']);
  const target = new URL(env.VITE_API_URL || 'http://localhost:3001/api');
  if (mode === 'release' && (
    target.protocol !== 'https:' || target.origin !== env.POS_APPROVED_API_ORIGIN ||
    target.username || target.password || target.search || target.hash ||
    Object.keys(env).some(name => name.startsWith('VITE_') && name !== 'VITE_API_URL')
  )) throw new Error('A release needs one public VITE_API_URL matching POS_APPROVED_API_ORIGIN over HTTPS.');
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': `default-src 'self'; connect-src 'self' ${target.origin}; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`,
  };
  return {
    // Cache the framework and the complete offline language catalog separately
    // from the frequently changed cashier view. Vite preloads both in parallel.
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'framework', test: /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/ },
              { name: 'translations', test: /[\\/]src[\\/]utils[\\/]translations\.js$/ },
            ],
          },
        },
      },
    },
    preview: { headers },
    plugins: [react(), tailwindcss(), {
      name: 'pos-static-headers',
      transformIndexHtml() {
        return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy',
          content: headers['Content-Security-Policy'].replace("frame-ancestors 'none'; ", '') }, injectTo: 'head-prepend' }];
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'release.json', source: JSON.stringify({
          revision: process.env.RENDER_GIT_COMMIT || null, enhancements: true,
        }) });
        this.emitFile({ type: 'asset', fileName: '_headers',
          source: '/*\n' + Object.entries(headers).map(([name, value]) => '  ' + name + ': ' + value).join('\n') + '\n' });
      },
    }],
    test: { environment: 'jsdom', setupFiles: ['./tests/setup.js'], restoreMocks: true, maxWorkers: 2 },
    server: { host: '127.0.0.1', strictPort: true },
  };
});
