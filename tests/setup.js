import { changeOperator } from '../src/api/axios';
import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  changeOperator();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  const held = new Set();
  vi.stubGlobal('navigator', new Proxy(navigator, {
    get(target, key) {
      if (key === 'locks') return {
        async request(name, _options, work) {
          if (held.has(name)) return work(null);
          held.add(name);
          try { return await work({ name }); }
          finally { held.delete(name); }
        },
      };
      return Reflect.get(target, key, target);
    },
  }));
});
