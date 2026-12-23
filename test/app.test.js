import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, signup, cookieJar, jarHeader, createProject, sampleProject } from './helpers.js';
import { parseMoney, parseUnits, parsePercent, validateProjectInput, validateItems } from '../server.js';
import { buildModel } from '../src/db.js';

async function withServer(fn, options) {
  const server = await startServer(options);
  try {
    await fn(server);
  } finally {
    await server.close();
  }
}

const project = {
  unit_price_c: 2500,
  unit_cost_c: 1000,
  expected_units: 600,
  growth_bp: 0,
};
const capex = [{ name: 'معدات', amount_c: 1800000 }, { name: 'ديكور', amount_c: 600000 }];
const fixed = [{ name: 'إيجار', amount_c: 400000 }, { name: 'مرتب', amount_c: 200000 }];

const baseScenario = { id: 2, name: 'الأساسي', units_bp: 0, price_bp: 0, cost_bp: 0 };

// الحساب ------------------------------------------------------------------

test('الهامش ونقطة التعادل والربح والاسترداد', () => {
  const model = buildModel({ project, capex, fixed, scenario: baseScenario });
  assert.equal(model.capexTotalC, 2400000); // 24,000
  assert.equal(model.fixedTotalC, 600000); // 6,000
  assert.equal(model.marginC, 1500); // 15 ج.م
  assert.equal(model.marginBp, 6000); // 60%
  assert.equal(model.breakevenUnits, 400); // 6,000 ÷ 15
  assert.equal(model.breakevenRevenueC, 1000000); // 400 × 25
  assert.equal(model.monthlyProfitC, 300000); // 600 × 15 − 6,000
  assert.equal(model.paybackMonths, 8); // 24,000 ÷ 3,000
  assert.equal(model.safetyBp, 3333); // (600 − 400) ÷ 600
  assert.equal(model.firstProfitMonth, 1);
});

test('جدول ١٢ شهر والكاش التراكمي بيبدأ برأس المال بالسالب', () => {
  const model = buildModel({ project, capex, fixed, scenario: baseScenario });
  assert.equal(model.rows.length, 12);
  assert.equal(model.rows[0].cumulativeC, -2400000 + 300000);
  assert.equal(model.rows[11].cumulativeC, -2400000 + 300000 * 12);
  assert.equal(model.cashPositiveMonth, 8);
  assert.equal(model.yearOneProfitC, 300000 * 12);
});

test('النمو الشهري بيزوّد الوحدات في الشهور اللي بعدها', () => {
  const model = buildModel({ project: { ...project, growth_bp: 300 }, capex, fixed, scenario: baseScenario });
  assert.equal(model.rows[0].units, 600);
  assert.equal(model.rows[1].units, 618); // 600 × 1.03
  assert.equal(model.rows[2].units, 637); // 618 × 1.03 = 636.54
});

test('السيناريو المتشائم بيقلل الوحدات ويزوّد التكلفة', () => {
  const pessimistic = { id: 1, name: 'متحفظ', units_bp: -2500, price_bp: 0, cost_bp: 1000 };
  const model = buildModel({ project, capex, fixed, scenario: pessimistic });
  assert.equal(model.expectedUnits, 450);
  assert.equal(model.unitCostC, 1100); // 10 + 10%
  assert.equal(model.marginC, 1400);
  assert.equal(model.breakevenUnits, Math.ceil(600000 / 1400)); // 429
  assert.equal(model.monthlyProfitC, 450 * 1400 - 600000); // 30,000 قرش = 30 ج.م
});

test('لو التكلفة أعلى من السعر مفيش نقطة تعادل ولا استرداد', () => {
  const model = buildModel({
    project: { ...project, unit_price_c: 1000, unit_cost_c: 1200 },
    capex,
    fixed,
    scenario: baseScenario,
  });
  assert.ok(model.marginC < 0);
  assert.equal(model.breakevenUnits, null);
  assert.equal(model.paybackMonths, null);
  assert.equal(model.safetyBp, null);
  assert.equal(model.cashPositiveMonth, null);
});

test('من غير رأس مال مفيش فترة استرداد', () => {
  const model = buildModel({ project, capex: [], fixed, scenario: baseScenario });
  assert.equal(model.capexTotalC, 0);
  assert.equal(model.paybackMonths, null);
});

test('المحللات بترفض الصفر والسالب والنص', () => {
  assert.equal(parseMoney('25'), 2500);
  assert.equal(parseMoney('0'), null);
  assert.equal(parseMoney('0', { allowZero: true }), 0);
  assert.equal(parseMoney('-5'), null);
  assert.equal(parseMoney('abc'), null);
  assert.equal(parseUnits('600'), 600);
  assert.equal(parseUnits('0'), null);
  assert.equal(parseUnits('600.5'), null);
  assert.equal(parsePercent('3'), 300);
  assert.equal(parsePercent('-25'), -2500);
  assert.equal(parsePercent('200'), null);
  assert.equal(parsePercent('abc'), null);
});

test('التحقق بيرفض تكلفة أكبر من السعر والنمو الشاذ', () => {
  const bad = validateProjectInput({ name: 'مشروع', unitPrice: '10', unitCost: '12', expectedUnits: '100', growth: '0' });
  assert.ok(bad.errors.length > 0);
  const growth = validateProjectInput({ name: 'مشروع', unitPrice: '10', unitCost: '5', expectedUnits: '100', growth: '90' });
  assert.ok(growth.errors.some((error) => error.includes('النمو')));
  const ok = validateProjectInput({ name: 'مشروع', unitPrice: '10', unitCost: '5', expectedUnits: '100', growth: '2.5' });
  assert.equal(ok.errors.length, 0);
  assert.equal(ok.value.growthBp, 250);
});

test('بنود التكاليف: الشهرية مطلوبة، والمبلغ صفر مسموح', () => {
  assert.ok(validateItems([], { label: 'شهري', allowEmpty: false }).errors.length > 0);
  const withZero = validateItems([{ name: 'بند', amount: '0' }], { label: 'شهري' });
  assert.equal(withZero.errors.length, 0);
  assert.equal(withZero.items[0].amountC, 0);
  const bad = validateItems([{ name: 'ب', amount: '10' }], { label: 'شهري' });
  assert.ok(bad.errors.length > 0);
});

// الحساب والجلسات ---------------------------------------------------------

test('التسجيل بيفتح الجلسة واللوحة', async () => {
  await withServer(async ({ request }) => {
    const { jar, status } = await signup(request);
    assert.equal(status, 303);
    const dashboard = await request('/app', { cookie: jarHeader(jar) });
    assert.equal(dashboard.status, 200);
    assert.match(dashboard.text, /مشاريعي/);
  });
});

test('CSRF مطلوب على POST والهيدرات موجودة', async () => {
  await withServer(async ({ request }) => {
    const { jar } = await signup(request);
    const blocked = await request('/api/projects', {
      method: 'POST',
      cookie: jarHeader(jar),
      body: sampleProject,
    });
    assert.equal(blocked.status, 403);
    const home = await request('/');
    assert.equal(home.headers.get('x-frame-options'), 'DENY');
    assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
    assert.match(home.headers.get('content-security-policy') ?? '', /default-src 'self'/);
  });
});

test('كوكي الجلسة HttpOnly وSameSite والجلسة المنتهية بتترفض', async () => {
  await withServer(async ({ request, db }) => {
    const page = await request('/signup');
    const jar = cookieJar(page.setCookie);
    const response = await request('/signup', {
      method: 'POST',
      cookie: jarHeader(jar),
      form: { _csrf: jar.get('csrf'), name: 'منى', email: 'mona@example.com', password: 'jadwa-test-2026' },
    });
    const sessionCookie = response.setCookie.find((cookie) => cookie.startsWith('sid='));
    assert.match(sessionCookie, /HttpOnly/);
    assert.match(sessionCookie, /SameSite=Lax/);
    const token = jar.get('sid') ?? cookieJar(response.setCookie).get('sid');
    await db.execute({
      sql: 'UPDATE sessions SET expires_at = ? WHERE token = ?',
      args: [new Date(Date.now() - 1000).toISOString(), token],
    });
    const after = await request('/app', { cookie: jarHeader(cookieJar(response.setCookie)) });
    assert.equal(after.status, 303);
  });
});

// المشروع والنموذج --------------------------------------------------------

test('إنشاء مشروع وبيرجع نموذج بالأرقام الصح', async () => {
  await withServer(async ({ request }) => {
    const { jar, csrf } = await signup(request);
    const created = await createProject(request, jar, csrf);
    assert.equal(created.status, 201);
    const id = created.data.project.id;
    const modelResponse = await request(`/api/projects/${id}/model`, { cookie: jarHeader(jar) });
    const { model } = JSON.parse(modelResponse.text);
    assert.equal(model.models.length, 3);
    const base = model.models[1];
    assert.equal(base.breakevenUnits, 400);
    assert.equal(base.monthlyProfitC, 300000);
    assert.equal(base.paybackMonths, 8);
  });
});

test('المشروع بيترفض لو التكلفة أكبر من السعر أو مفيش مصاريف شهرية', async () => {
  await withServer(async ({ request }) => {
    const { jar, csrf } = await signup(request);
    const badCost = await createProject(request, jar, csrf, { unitPrice: '10', unitCost: '12' });
    assert.equal(badCost.status, 400);
    const noFixed = await createProject(request, jar, csrf, { fixed: [] });
    assert.equal(noFixed.status, 400);
    const noUnits = await createProject(request, jar, csrf, { expectedUnits: '0' });
    assert.equal(noUnits.status, 400);
  });
});

test('مستخدم تاني مايشوفش المشروع ولا النموذج ولا يقدر يمسحه', async () => {
  await withServer(async ({ request }) => {
    const first = await signup(request);
    const created = await createProject(request, first.jar, first.csrf);
    const id = created.data.project.id;
    const second = await signup(request, { name: 'سيد', email: 'said@example.com' });
    assert.equal((await request(`/app/p/${id}`, { cookie: jarHeader(second.jar) })).status, 404);
    assert.equal((await request(`/api/projects/${id}/model`, { cookie: jarHeader(second.jar) })).status, 404);
    const remove = await request(`/api/projects/${id}`, {
      method: 'DELETE',
      cookie: jarHeader(second.jar),
      headers: { 'x-csrf-token': second.csrf },
    });
    assert.equal(remove.status, 404);
  });
});

test('لينك المشاركة بيفتح من غير حساب وبيرفض التوكن الغلط', async () => {
  await withServer(async ({ request }) => {
    const { jar, csrf } = await signup(request);
    const created = await createProject(request, jar, csrf);
    const id = created.data.project.id;
    const page = await request(`/app/p/${id}`, { cookie: jarHeader(jar) });
    const token = /\/s\/([a-f0-9]{32})/.exec(page.text)[1];
    const share = await request(`/s/${token}`);
    assert.equal(share.status, 200);
    assert.match(share.text, /كشك قهوة/);
    assert.match(share.text, /قراءة فقط/);
    assert.equal((await request('/s/deadbeefdeadbeefdeadbeefdeadbeef')).status, 404);
    assert.equal((await request('/api/s/deadbeefdeadbeefdeadbeefdeadbeef')).status, 404);
  });
});

test('تعديل التكاليف بيستبدل البنود ويعيد الحساب', async () => {
  await withServer(async ({ request }) => {
    const { jar, csrf } = await signup(request);
    const created = await createProject(request, jar, csrf);
    const id = created.data.project.id;
    const updated = await request(`/api/projects/${id}/costs`, {
      method: 'PUT',
      cookie: jarHeader(jar),
      headers: { 'x-csrf-token': csrf },
      body: {
        capex: [{ name: 'معدات', amount: '12000' }],
        fixed: [{ name: 'إيجار', amount: '8000' }],
      },
    });
    assert.equal(updated.status, 200);
    const modelResponse = await request(`/api/projects/${id}/model`, { cookie: jarHeader(jar) });
    const { model } = JSON.parse(modelResponse.text);
    assert.equal(model.capex.length, 1);
    assert.equal(model.fixed.length, 1);
    assert.equal(model.models[1].fixedTotalC, 800000);
    assert.equal(model.models[1].breakevenUnits, Math.ceil(800000 / 1500)); // 534
  });
});

test('السيناريو بيترفض لو النسبة غلط، وبيتحدّث لو صح', async () => {
  await withServer(async ({ request }) => {
    const { jar, csrf } = await signup(request);
    const created = await createProject(request, jar, csrf);
    const id = created.data.project.id;
    const modelResponse = await request(`/api/projects/${id}/model`, { cookie: jarHeader(jar) });
    const { model } = JSON.parse(modelResponse.text);
    const scenarioId = model.scenarios[0].id;

    const bad = await request(`/api/projects/${id}/scenarios/${scenarioId}`, {
      method: 'PATCH',
      cookie: jarHeader(jar),
      headers: { 'x-csrf-token': csrf },
      body: { name: 'متحفظ', unitsDelta: '150' },
    });
    assert.equal(bad.status, 400);

    const good = await request(`/api/projects/${id}/scenarios/${scenarioId}`, {
      method: 'PATCH',
      cookie: jarHeader(jar),
      headers: { 'x-csrf-token': csrf },
      body: { name: 'شديد التحفظ', unitsDelta: '-40', priceDelta: '-5', costDelta: '15' },
    });
    assert.equal(good.status, 200);
    const after = JSON.parse((await request(`/api/projects/${id}/model`, { cookie: jarHeader(jar) })).text);
    assert.equal(after.model.models[0].scenario.name, 'شديد التحفظ');
    assert.equal(after.model.models[0].expectedUnits, 360);
  });
});

test('مسح المشروع بيشيل الصفحة واللينك', async () => {
  await withServer(async ({ request }) => {
    const { jar, csrf } = await signup(request);
    const created = await createProject(request, jar, csrf);
    const id = created.data.project.id;
    const page = await request(`/app/p/${id}`, { cookie: jarHeader(jar) });
    const token = /\/s\/([a-f0-9]{32})/.exec(page.text)[1];
    const remove = await request(`/api/projects/${id}`, {
      method: 'DELETE',
      cookie: jarHeader(jar),
      headers: { 'x-csrf-token': csrf },
    });
    assert.equal(remove.status, 200);
    assert.equal((await request(`/app/p/${id}`, { cookie: jarHeader(jar) })).status, 404);
    assert.equal((await request(`/s/${token}`)).status, 404);
  });
});

test('حد محاولات الدخول بيرجع 429', async () => {
  await withServer(async ({ request }) => {
    await signup(request);
    const page = await request('/login');
    const jar = cookieJar(page.setCookie);
    let last = 0;
    for (let index = 0; index < 10; index += 1) {
      const response = await request('/login', {
        method: 'POST',
        cookie: jarHeader(jar),
        form: { _csrf: jar.get('csrf'), email: 'mona@example.com', password: `try-${index}` },
      });
      last = response.status;
    }
    assert.equal(last, 429);
  }, { limits: { login: 4, signup: 15, api: 400 } });
});
