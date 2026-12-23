import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.js';

export async function startServer(options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'jadwa-test-'));
  const dbUrl = options.dbUrl ?? `file:${join(dir, 'test.db')}`;
  const { app, db } = await createApp({ dbUrl, limits: options.limits });
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const request = async (path, { method = 'GET', body, cookie, headers = {}, form } = {}) => {
    const init = { method, headers: { ...headers }, redirect: 'manual' };
    if (cookie) init.headers.cookie = cookie;
    if (form) {
      init.headers['content-type'] = 'application/x-www-form-urlencoded';
      init.body = new URLSearchParams(form).toString();
    } else if (body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const response = await fetch(`${base}${path}`, init);
    const text = await response.text();
    const setCookie = response.headers.getSetCookie?.() ?? [];
    return { status: response.status, headers: response.headers, text, setCookie };
  };

  const close = async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  };

  return { base, request, close, db };
}

export function cookieJar(setCookieHeaders) {
  const jar = new Map();
  for (const header of setCookieHeaders) {
    const [pair] = header.split(';');
    const index = pair.indexOf('=');
    if (index === -1) continue;
    jar.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
  }
  return jar;
}

export const jarHeader = (jar) => [...jar.entries()].map(([name, value]) => `${name}=${value}`).join('; ');

export async function signup(request, { name = 'منى', email = 'mona@example.com', password = 'jadwa-test-2026' } = {}) {
  const page = await request('/signup');
  const jar = cookieJar(page.setCookie);
  const csrf = jar.get('csrf');
  const response = await request('/signup', {
    method: 'POST',
    cookie: jarHeader(jar),
    form: { _csrf: csrf, name, email, password },
  });
  for (const [cookieName, value] of cookieJar(response.setCookie)) jar.set(cookieName, value);
  return { jar, csrf: jar.get('csrf'), status: response.status };
}

export const sampleProject = {
  name: 'كشك قهوة',
  sector: 'أكل وشرب',
  note: 'أرقام مبنية على أسعار السوق',
  unitPrice: '25',
  unitCost: '10',
  expectedUnits: '600',
  growth: '0',
  capex: [
    { name: 'معدات', amount: '18000' },
    { name: 'ديكور', amount: '6000' },
  ],
  fixed: [{ name: 'إيجار', amount: '4000' }, { name: 'مرتب', amount: '2000' }],
};

export async function createProject(request, jar, csrf, overrides = {}) {
  const response = await request('/api/projects', {
    method: 'POST',
    cookie: jarHeader(jar),
    headers: { 'x-csrf-token': csrf },
    body: { ...sampleProject, ...overrides },
  });
  return { status: response.status, data: JSON.parse(response.text) };
}
