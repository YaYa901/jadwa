import express from 'express';
import { timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as store from './src/db.js';
import {
  hashPassword,
  verifyPassword,
  newToken,
  parseCookies,
  sessionCookie,
  clearCookie,
  validateSignup,
} from './src/auth.js';
import { landingPage, authPage, dashboardPage, projectPage, sharePage, privacyPage, notFoundPage } from './src/views.js';

const here = dirname(fileURLToPath(import.meta.url));
const MAX_MONEY_C = 10_000_000_000; // 100 مليون جنيه
const MAX_UNITS = 1_000_000;

function limiter({ limit = 60, windowMs = 60_000 } = {}) {
  const buckets = new Map();
  return (req, res, next) => {
    const key = req.ip || 'unknown';
    const stamp = Date.now();
    const bucket = buckets.get(key);
    if (!bucket || stamp - bucket.start > windowMs) {
      buckets.set(key, { start: stamp, count: 1 });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > limit) {
      if (req.originalUrl.startsWith('/api/')) {
        res.status(429).json({ ok: false, error: 'rate_limited', message: 'حاول تاني بعد شوية.' });
      } else {
        res.status(429).type('text').send('حاول تاني بعد شوية.');
      }
      return;
    }
    next();
  };
}

/** "12,500.5" → قروش، أو null. */
export function parseMoney(value, { allowZero = false } = {}) {
  if (value === null || value === undefined || value === '') return null;
  const text = String(value).trim().replace(/,/g, '');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text)) return null;
  const piasters = Math.round(Number(text) * 100);
  if (!Number.isSafeInteger(piasters) || piasters > MAX_MONEY_C) return null;
  if (piasters === 0 && !allowZero) return null;
  return piasters;
}

/** "1500" وحدة، أو null. */
export function parseUnits(value) {
  if (value === null || value === undefined || value === '') return null;
  const text = String(value).trim().replace(/,/g, '');
  if (!/^\d{1,7}$/.test(text)) return null;
  const units = Number(text);
  if (!Number.isSafeInteger(units) || units <= 0 || units > MAX_UNITS) return null;
  return units;
}

/** نسبة مئوية ("12.5" أو "-10") → أساس نقطة (1250 / -1000)، أو null. */
export function parsePercent(value, { min = -90, max = 90 } = {}) {
  if (value === null || value === undefined || value === '') return 0;
  const text = String(value).trim().replace(/%/g, '').replace(/,/g, '');
  if (!/^-?\d{1,2}(\.\d{1,2})?$/.test(text)) return null;
  const number = Number(text);
  if (!Number.isFinite(number) || number < min || number > max) return null;
  return Math.round(number * 100);
}

export function validateProjectInput({ name, sector, note, unitPrice, unitCost, expectedUnits, growth }) {
  const errors = [];
  const values = {
    name: String(name ?? '').trim(),
    sector: String(sector ?? '').trim(),
    note: String(note ?? '').trim(),
    unitPriceC: parseMoney(unitPrice),
    unitCostC: parseMoney(unitCost, { allowZero: true }),
    expectedUnits: parseUnits(expectedUnits),
    growthBp: parsePercent(growth, { min: -50, max: 50 }),
  };
  if (values.name.length < 2) errors.push('اكتب اسم المشروع.');
  if (values.name.length > 80) errors.push('اسم المشروع طويل أوي.');
  if (values.sector.length > 60) errors.push('اسم المجال طويل أوي.');
  if (values.note.length > 400) errors.push('الوصف طويل أوي (٤٠٠ حرف).');
  if (values.unitPriceC === null) errors.push('سعر البيع للوحدة لازم يكون رقم أكبر من صفر.');
  if (values.unitCostC === null) errors.push('التكلفة المتغيرة للوحدة لازم تكون رقم (ممكن صفر).');
  if (values.unitPriceC !== null && values.unitCostC !== null && values.unitCostC >= values.unitPriceC) {
    errors.push('تكلفة الوحدة لازم تكون أقل من سعر البيع، وإلا مفيش هامش.');
  }
  if (values.expectedUnits === null) errors.push('عدد الوحدات المتوقع في الشهر لازم يكون رقم صحيح أكبر من صفر.');
  if (values.growthBp === null) errors.push('نسبة النمو الشهرية لازم تكون بين -50% و50%.');
  return { errors, value: values };
}

export function validateItems(rawItems, { label, allowEmpty = true } = {}) {
  const errors = [];
  const items = [];
  const raw = Array.isArray(rawItems) ? rawItems : [];
  if (!allowEmpty && raw.length === 0) errors.push(`ضيف بند واحد على الأقل في ${label}.`);
  if (raw.length > 30) errors.push(`الحد الأقصى ٣٠ بند في ${label}.`);
  raw.forEach((item, index) => {
    const name = String(item?.name ?? '').trim();
    const amountC = parseMoney(item?.amount, { allowZero: true });
    if (name.length < 2) errors.push(`${label} ${index + 1}: اكتب اسم البند.`);
    else if (name.length > 60) errors.push(`${label} ${index + 1}: اسم البند طويل أوي.`);
    if (amountC === null) errors.push(`${label} ${index + 1}: المبلغ لازم يكون رقم (ممكن صفر).`);
    if (name.length >= 2 && amountC !== null) items.push({ name, amountC });
  });
  return { errors, items };
}

export async function createApp(options = {}) {
  const db = await store.openDb({ url: options.dbUrl, authToken: options.dbToken });
  const limits = { signup: 15, login: 20, api: 400, ...(options.limits ?? {}) };
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));
  app.use(express.json({ limit: '256kb' }));
  app.use(express.static(join(here, 'public'), { maxAge: '1h' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
    );
    next();
  });

  app.use(async (req, res, next) => {
    try {
      const cookies = parseCookies(req.headers.cookie || '');
      req.sessionToken = cookies.sid;
      req.user = cookies.sid ? await store.findSessionUser(db, cookies.sid) : null;
      const existing = /^[a-f0-9]{64}$/.test(cookies.csrf || '') ? cookies.csrf : '';
      req.csrfToken = existing || newToken();
      if (!existing) {
        res.append('Set-Cookie', `csrf=${req.csrfToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`);
      }
      next();
    } catch (error) {
      next(error);
    }
  });

  const sameToken = (a, b) => {
    const left = Buffer.from(String(a ?? ''));
    const right = Buffer.from(String(b ?? ''));
    return left.length === right.length && timingSafeEqual(left, right);
  };

  app.use((req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
    const sent = req.get('x-csrf-token') ?? req.body?._csrf;
    if (sameToken(sent, req.csrfToken)) return next();
    if (req.originalUrl.startsWith('/api/')) {
      res.status(403).json({ ok: false, error: 'csrf', message: 'الطلب مرفوض. حدّث الصفحة وجرب تاني.' });
      return;
    }
    res.status(403).type('html').send(notFoundPage({ user: req.user }));
  });

  const requireUser = (req, res, next) => {
    if (!req.user) {
      if (req.originalUrl.startsWith('/api/')) {
        res.status(401).json({ ok: false, error: 'unauthenticated', message: 'لازم تدخل الأول.' });
        return;
      }
      res.redirect(303, '/login');
      return;
    }
    next();
  };

  const withUser = (req) => ({ ...req.user, csrf: req.csrfToken });

  const signIn = async (res, userId) => {
    const token = newToken();
    await store.createSession(db, userId, token);
    res.setHeader('Set-Cookie', sessionCookie(token, { secure: process.env.NODE_ENV === 'production' }));
  };

  const projectForUser = async (req, res) => {
    const project = await store.findProjectForUser(db, Number(req.params.id), req.user.id);
    if (!project) {
      res.status(404).json({ ok: false, error: 'not_found', message: 'المشروع مش موجود.' });
      return null;
    }
    return project;
  };

  // الصفحات ---------------------------------------------------------------

  app.get('/', (req, res) => res.type('html').send(landingPage({ user: req.user ? withUser(req) : null })));
  app.get('/privacy', (req, res) => res.type('html').send(privacyPage({ user: req.user ? withUser(req) : null })));
  app.get('/healthz', (req, res) => res.json({ ok: true }));

  app.get('/signup', (req, res) => {
    if (req.user) return res.redirect(303, '/app');
    res.type('html').send(authPage({ mode: 'signup', csrf: req.csrfToken }));
  });

  app.post('/signup', limiter({ limit: limits.signup, windowMs: 10 * 60_000 }), async (req, res, next) => {
    try {
      const { errors, value } = validateSignup(req.body ?? {});
      if (errors.length) {
        res.status(400).type('html').send(authPage({ mode: 'signup', csrf: req.csrfToken, errors, values: { name: value.name, email: value.email } }));
        return;
      }
      const existing = await store.findUserByEmail(db, value.email);
      if (existing) {
        res.status(409).type('html').send(authPage({
          mode: 'signup',
          csrf: req.csrfToken,
          errors: ['البريد ده عليه حساب بالفعل. جرّب تدخل.'],
          values: { name: value.name, email: value.email },
        }));
        return;
      }
      const user = await store.createUser(db, { name: value.name, email: value.email, passwordHash: hashPassword(value.password) });
      await signIn(res, user.id);
      res.redirect(303, '/app');
    } catch (error) {
      next(error);
    }
  });

  app.get('/login', (req, res) => {
    if (req.user) return res.redirect(303, '/app');
    res.type('html').send(authPage({ mode: 'login', csrf: req.csrfToken }));
  });

  app.post('/login', limiter({ limit: limits.login, windowMs: 10 * 60_000 }), async (req, res, next) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');
      const user = await store.findUserByEmail(db, email);
      const ok = user ? verifyPassword(password, user.password_hash) : false;
      if (!ok) {
        res.status(401).type('html').send(authPage({
          mode: 'login',
          csrf: req.csrfToken,
          errors: ['البريد أو كلمة المرور مش صح.'],
          values: { email },
        }));
        return;
      }
      await signIn(res, user.id);
      res.redirect(303, '/app');
    } catch (error) {
      next(error);
    }
  });

  app.post('/logout', async (req, res, next) => {
    try {
      await store.deleteSession(db, req.sessionToken);
      res.setHeader('Set-Cookie', clearCookie());
      res.redirect(303, '/');
    } catch (error) {
      next(error);
    }
  });

  app.get('/app', requireUser, async (req, res, next) => {
    try {
      const projects = await store.listProjects(db, req.user.id);
      res.type('html').send(dashboardPage({ user: withUser(req), projects }));
    } catch (error) {
      next(error);
    }
  });

  app.get('/app/p/:id', requireUser, async (req, res, next) => {
    try {
      const project = await store.findProjectForUser(db, Number(req.params.id), req.user.id);
      if (!project) return res.status(404).type('html').send(notFoundPage({ user: withUser(req) }));
      const model = await store.modelForProject(db, project);
      const origin = `${req.protocol}://${req.get('host')}`;
      res.type('html').send(projectPage({ user: withUser(req), project, model, origin }));
    } catch (error) {
      next(error);
    }
  });

  app.get('/s/:token', async (req, res, next) => {
    try {
      const project = await store.findProjectByToken(db, String(req.params.token));
      if (!project) return res.status(404).type('html').send(notFoundPage({ user: req.user ? withUser(req) : null }));
      const model = await store.modelForProject(db, project);
      const owner = await store.findUserById(db, project.user_id);
      res.type('html').send(sharePage({
        user: req.user ? withUser(req) : null,
        project,
        model,
        ownerName: owner?.name ?? '',
      }));
    } catch (error) {
      next(error);
    }
  });

  // الـAPI ----------------------------------------------------------------

  app.post('/api/projects', requireUser, limiter({ limit: limits.api, windowMs: 60_000 }), async (req, res, next) => {
    try {
      const { errors, value } = validateProjectInput(req.body ?? {});
      const capex = validateItems(req.body?.capex, { label: 'التكاليف الاستثمارية' });
      const fixed = validateItems(req.body?.fixed, { label: 'التكاليف الشهرية', allowEmpty: false });
      const allErrors = [...errors, ...capex.errors, ...fixed.errors];
      if (allErrors.length) {
        res.status(400).json({ ok: false, error: 'invalid', message: allErrors[0], errors: allErrors });
        return;
      }
      const existing = await store.listProjects(db, req.user.id);
      if (existing.length >= 20) {
        res.status(400).json({ ok: false, error: 'too_many', message: 'الحد الأقصى ٢٠ مشروع.' });
        return;
      }
      const project = await store.createProject(db, req.user.id, { ...value, capex: capex.items, fixed: fixed.items });
      res.status(201).json({ ok: true, project: { id: project.id } });
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/projects/:id', requireUser, async (req, res, next) => {
    try {
      const project = await projectForUser(req, res);
      if (!project) return;
      const { errors, value } = validateProjectInput(req.body ?? {});
      if (errors.length) {
        res.status(400).json({ ok: false, error: 'invalid', message: errors[0], errors });
        return;
      }
      await store.updateProject(db, project.id, value);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  app.put('/api/projects/:id/costs', requireUser, async (req, res, next) => {
    try {
      const project = await projectForUser(req, res);
      if (!project) return;
      const capex = validateItems(req.body?.capex, { label: 'التكاليف الاستثمارية' });
      const fixed = validateItems(req.body?.fixed, { label: 'التكاليف الشهرية', allowEmpty: false });
      const allErrors = [...capex.errors, ...fixed.errors];
      if (allErrors.length) {
        res.status(400).json({ ok: false, error: 'invalid', message: allErrors[0], errors: allErrors });
        return;
      }
      await store.replaceCapex(db, project.id, capex.items);
      await store.replaceFixed(db, project.id, fixed.items);
      await store.updateProject(db, project.id, {
        name: project.name,
        sector: project.sector,
        note: project.note,
        unitPriceC: Number(project.unit_price_c),
        unitCostC: Number(project.unit_cost_c),
        expectedUnits: Number(project.expected_units),
        growthBp: Number(project.growth_bp),
      });
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/projects/:id/scenarios/:scenarioId', requireUser, async (req, res, next) => {
    try {
      const project = await projectForUser(req, res);
      if (!project) return;
      const scenarios = await store.listScenarios(db, project.id);
      const scenario = scenarios.find((row) => row.id === Number(req.params.scenarioId));
      if (!scenario) {
        res.status(404).json({ ok: false, error: 'not_found', message: 'السيناريو مش موجود.' });
        return;
      }
      const name = String(req.body?.name ?? scenario.name).trim();
      const unitsBp = parsePercent(req.body?.unitsDelta ?? 0, { min: -90, max: 90 });
      const priceBp = parsePercent(req.body?.priceDelta ?? 0, { min: -90, max: 90 });
      const costBp = parsePercent(req.body?.costDelta ?? 0, { min: -90, max: 90 });
      if (name.length < 2 || name.length > 40) {
        res.status(400).json({ ok: false, error: 'invalid', message: 'اسم السيناريو ٢–٤٠ حرف.' });
        return;
      }
      if (unitsBp === null || priceBp === null || costBp === null) {
        res.status(400).json({ ok: false, error: 'invalid', message: 'النسب لازم تكون بين -90% و90%.' });
        return;
      }
      await store.updateScenario(db, project.id, scenario.id, { name, unitsBp, priceBp, costBp });
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/projects/:id/model', requireUser, async (req, res, next) => {
    try {
      const project = await projectForUser(req, res);
      if (!project) return;
      const model = await store.modelForProject(db, project);
      res.json({ ok: true, model });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/s/:token', limiter({ limit: 120, windowMs: 60_000 }), async (req, res, next) => {
    try {
      const project = await store.findProjectByToken(db, String(req.params.token));
      if (!project) {
        res.status(404).json({ ok: false, error: 'not_found', message: 'اللينك مش صالح.' });
        return;
      }
      const model = await store.modelForProject(db, project);
      res.json({ ok: true, project: { name: project.name, sector: project.sector, note: project.note }, model });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/projects/:id', requireUser, async (req, res, next) => {
    try {
      const project = await projectForUser(req, res);
      if (!project) return;
      await store.deleteProject(db, project.id);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  app.use((error, req, res, _next) => {
    console.error(error);
    if (req.originalUrl.startsWith('/api/')) {
      res.status(500).json({ ok: false, error: 'server_error', message: 'حصل خطأ عندنا. جرب تاني.' });
      return;
    }
    res.status(500).type('html').send(notFoundPage({ user: req.user ?? null }));
  });

  app.use((req, res) => {
    if (req.originalUrl.startsWith('/api/')) {
      res.status(404).json({ ok: false, error: 'not_found' });
      return;
    }
    res.status(404).type('html').send(notFoundPage({ user: req.user ?? null }));
  });

  return { app, db };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { app, db } = await createApp({ dbUrl: process.env.DATABASE_URL });
  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, () => {
    console.log(`جدوى شغالة على http://localhost:${port}`);
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, async () => {
      try { db.close(); } finally { process.exit(0); }
    });
  }
}
