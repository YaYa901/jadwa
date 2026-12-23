const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const numberFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const intFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function money(piasters) {
  if (piasters === null || piasters === undefined) return '—';
  return `${numberFormat.format(Math.round(Number(piasters)) / 100)} ج.م`;
}

export function pct(bp) {
  if (bp === null || bp === undefined) return '—';
  return `${numberFormat.format(Math.round(Number(bp)) / 100)}%`;
}

export function months(value) {
  if (value === null || value === undefined) return '—';
  return `${numberFormat.format(value)} شهر`;
}

export function units(value) {
  if (value === null || value === undefined) return '—';
  return intFormat.format(value);
}

const csrfField = (csrf) => `<input type="hidden" name="_csrf" value="${esc(csrf)}">`;

function layout({ title, description, body, user = null, active = '', page = '', scripts = true }) {
  const link = (href, label, key) =>
    `<a class="nav-link${active === key ? ' is-active' : ''}" href="${href}">${label}</a>`;
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#1d2333">
<meta name="csrf" content="${esc(user?.csrf ?? '')}">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%231d2333'/%3E%3Cpath d='M9 22V10m0 6h6m4-6v12' stroke='%236f8bff' stroke-width='2.6' stroke-linecap='round'/%3E%3C/svg%3E">
<link rel="stylesheet" href="/styles.css">
</head>
<body data-page="${esc(page)}">
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="/">
      <span class="brand-mark">جدوى</span>
      <span class="brand-note">نموذج مالي لمشروع صغير</span>
    </a>
    <nav class="nav">
      ${user ? `${link('/app', 'مشاريعي', 'app')}
      <form method="post" action="/logout">${csrfField(user.csrf)}<button class="link-button" type="submit">خروج</button></form>`
        : `${link('/login', 'دخول', 'login')}
      <a class="btn btn-small" href="/signup">ابدأ</a>`}
    </nav>
  </div>
</header>
${body}
<footer class="site-footer">
  <div class="wrap footer-inner">
    <div><strong>جدوى</strong> — أداة حساب. مش دراسة جدوى معتمدة، ومش نصيحة استثمارية.</div>
    <div class="footer-links"><a href="/privacy">الخصوصية</a></div>
  </div>
</footer>
${scripts ? '<script src="/app.js" defer></script>' : ''}
</body>
</html>`;
}

// الصفحة الرئيسية ---------------------------------------------------------

export function landingPage({ user } = {}) {
  const body = `
<main>
  <section class="hero">
    <div class="wrap hero-grid">
      <div class="hero-copy">
        <p class="eyebrow">لمشروعك الصغير</p>
        <h1>الأرقام في دماغك. عايز تعرف المشروع هيقف على رجليه ولا لأ؟</h1>
        <p class="lead">
          جدوى بتحوّل فكرتك لنموذج مالي بسيط: التكاليف الاستثمارية، المصاريف الشهرية، سعر البيع،
          وتكلفة الوحدة. وتطلع لك هامش الوحدة، نقطة التعادل، الربح الشهري، فترة الاسترداد،
          وكاش ١٢ شهر — بثلاث سيناريوهات.
        </p>
        <div class="hero-actions">
          <a class="btn" href="/signup">اعمل نموذج</a>
          <a class="btn btn-ghost" href="#how">إزاي بتشتغل؟</a>
        </div>
        <ul class="hero-points">
          <li>الحساب على السيرفر — نفس الأرقام كل مرة تفتح.</li>
          <li>تغيّر سعر أو تكلفة، كل حاجة بتتحسب تاني فورًا.</li>
          <li>لينك مشاركة للقراءة بس، لشريك أو مستثمر أو أهلك.</li>
        </ul>
      </div>
      <div class="hero-card">
        <div class="card-head">
          <span class="chip">مثال توضيحي</span>
          <span class="small muted">كشك قهوة — ١٢ شهر</span>
        </div>
        <div class="kpi-grid">
          <div><span class="small muted">هامش الوحدة</span><strong class="num">15 ج.م</strong></div>
          <div><span class="small muted">نقطة التعادل</span><strong class="num">400 كوب</strong></div>
          <div><span class="small muted">ربح شهري</span><strong class="num">3,000 ج.م</strong></div>
          <div><span class="small muted">استرداد</span><strong class="num">8 أشهر</strong></div>
        </div>
        <p class="card-note">
          الأرقام دي مثال للشكل: سعر 25، تكلفة 10، 600 كوب، ومصاريف شهرية 6,000، ورأس مال 24,000.
        </p>
      </div>
    </div>
  </section>

  <section class="band" id="how">
    <div class="wrap">
      <h2>إزاي بتشتغل</h2>
      <ol class="steps">
        <li>
          <span class="step-num">1</span>
          <h3>اكتب التكاليف</h3>
          <p>اللي هتدفعه مرة واحدة (معدات، ديكور، ترخيص)، واللي هتدفعه كل شهر (إيجار، مرتب، نت).</p>
        </li>
        <li>
          <span class="step-num">2</span>
          <h3>اكتب اقتصاد الوحدة</h3>
          <p>سعر البيع، تكلفة الوحدة، وعدد الوحدات المتوقع في الشهر. من هنا يبدأ كل حاجة.</p>
        </li>
        <li>
          <span class="step-num">3</span>
          <h3>شوف الأرقام والسيناريوهات</h3>
          <p>نقطة التعادل، الربح، الاسترداد، كاش ١٢ شهر، ومقارنة متحفظ/أساسي/متفائل.</p>
        </li>
      </ol>
    </div>
  </section>

  <section class="band band-alt">
    <div class="wrap two-col">
      <div>
        <h2>اللي بتعمله</h2>
        <ul class="ticks">
          <li>نموذج محفوظ بيرجع له في أي وقت، وتعدّل أرقامه وتشوف الفرق.</li>
          <li>حساب نقطة التعادل بالوحدات وبالإيراد، وهامش الأمان.</li>
          <li>جدول ١٢ شهر بالكاش التراكمي وشهر أول ربح وشهر أول كاش موجب.</li>
          <li>ثلاثة سيناريوهات (متحفظ/أساسي/متفائل) بنسب تغيّر في الوحدات والسعر والتكلفة.</li>
        </ul>
      </div>
      <div>
        <h2>اللي مش بتعمله (بصراحة)</h2>
        <ul class="crosses">
          <li>مش دراسة جدوى معتمدة من بنك أو جهة تمويل.</li>
          <li>مش بتتنبأ بالسوق — بتشغّل الأرقام اللي انت كتبتها.</li>
          <li>مش بتحسب ضرائب أو تأمينات أو تمويل بفايدة.</li>
          <li>مفيش بيانات سوق جاهزة — لو أرقامك غلط، النتيجة هتبقى غلط.</li>
        </ul>
      </div>
    </div>
  </section>
</main>`;
  return layout({
    title: 'جدوى — نموذج مالي لمشروع صغير',
    description: 'جدوى: تكاليف مشروعك، هامش الوحدة، نقطة التعادل، الربح الشهري، كاش ١٢ شهر، وثلاثة سيناريوهات — بلينك مشاركة للقراءة.',
    body,
    user,
    page: 'landing',
  });
}

// الدخول ------------------------------------------------------------------

export function authPage({ mode, csrf, errors = [], values = {} }) {
  const isSignup = mode === 'signup';
  const body = `
<main class="narrow">
  <div class="wrap">
    <div class="panel">
      <h1>${isSignup ? 'اعمل حساب' : 'دخول'}</h1>
      <p class="muted">${isSignup ? 'حسابك بيشيل نماذج مشاريعك ولينكات المشاركة.' : 'ادخل تشوف نماذج مشاريعك.'}</p>
      ${errors.length ? `<div class="alert" role="alert">${errors.map((error) => `<div>${esc(error)}</div>`).join('')}</div>` : ''}
      <form method="post" action="${isSignup ? '/signup' : '/login'}" class="stack">
        ${csrfField(csrf)}
        ${isSignup ? `<label>الاسم
          <input name="name" value="${esc(values.name ?? '')}" required minlength="2" maxlength="60" autocomplete="name">
        </label>` : ''}
        <label>البريد الإلكتروني
          <input name="email" type="email" value="${esc(values.email ?? '')}" required autocomplete="email">
        </label>
        <label>كلمة المرور
          <input name="password" type="password" required minlength="8" autocomplete="${isSignup ? 'new-password' : 'current-password'}">
        </label>
        <button class="btn" type="submit">${isSignup ? 'اعمل الحساب' : 'دخول'}</button>
      </form>
      <p class="small muted">${isSignup ? 'عندك حساب؟ <a href="/login">ادخل</a>' : 'جديد؟ <a href="/signup">اعمل حساب</a>'}</p>
    </div>
  </div>
</main>`;
  return layout({ title: isSignup ? 'حساب جديد — جدوى' : 'دخول — جدوى', description: 'جدوى', body, page: 'auth', scripts: false });
}

// لوحة المشاريع ------------------------------------------------------------

export function dashboardPage({ user, projects }) {
  const body = `
<main class="narrow-wide">
  <div class="wrap">
    <div class="page-head">
      <div>
        <h1>مشاريعي</h1>
        <p class="muted">كل مشروع بنموذجه وتكاليفه وسيناريوهاته ولينك مشاركة مستقل.</p>
      </div>
    </div>

    <section class="panel">
      <h2>مشروع جديد</h2>
      <form id="project-form" class="stack" data-csrf="${esc(user.csrf)}">
        <div class="grid-2">
          <label>اسم المشروع
            <input name="name" required minlength="2" maxlength="80" placeholder="كشك قهوة — المنيا">
          </label>
          <label>المجال (اختياري)
            <input name="sector" maxlength="60" placeholder="أكل وشرب">
          </label>
        </div>

        <fieldset class="items">
          <legend>تكاليف مرة واحدة (رأس المال)</legend>
          <div id="capex-list" class="items-list">
            <div class="item-row">
              <input name="capex-name" placeholder="معدات" maxlength="60">
              <input name="capex-amount" inputmode="decimal" placeholder="المبلغ">
              <button type="button" class="icon-button remove-item" aria-label="امسح">×</button>
            </div>
          </div>
          <button type="button" class="btn btn-small btn-ghost" data-add="capex">+ بند</button>
        </fieldset>

        <fieldset class="items">
          <legend>مصاريف شهرية ثابتة</legend>
          <div id="fixed-list" class="items-list">
            <div class="item-row">
              <input name="fixed-name" placeholder="إيجار" maxlength="60">
              <input name="fixed-amount" inputmode="decimal" placeholder="المبلغ">
              <button type="button" class="icon-button remove-item" aria-label="امسح">×</button>
            </div>
          </div>
          <button type="button" class="btn btn-small btn-ghost" data-add="fixed">+ بند</button>
        </fieldset>

        <div class="grid-3">
          <label>سعر البيع للوحدة
            <input name="unitPrice" inputmode="decimal" required placeholder="25">
          </label>
          <label>تكلفة الوحدة
            <input name="unitCost" inputmode="decimal" required placeholder="10">
          </label>
          <label>وحدات متوقعة في الشهر
            <input name="expectedUnits" inputmode="numeric" required placeholder="600">
          </label>
        </div>
        <div class="grid-2">
          <label>نمو شهري في الوحدات % (اختياري)
            <input name="growth" inputmode="decimal" placeholder="3">
          </label>
          <label>ملاحظة (اختياري)
            <input name="note" maxlength="400" placeholder="أرقام مبنية على أسعار السوق الحالية">
          </label>
        </div>

        <div class="form-foot">
          <button class="btn" type="submit">اعمل النموذج</button>
          <span class="small muted" id="form-status" role="status"></span>
        </div>
      </form>
    </section>

    <section>
      <h2>النماذج</h2>
      ${projects.length === 0
        ? `<div class="empty">لسه مفيش مشاريع. ابدأ بواحد فوق — عشر دقايق وتشوف الأرقام.</div>`
        : `<ul class="project-list">
          ${projects.map((project) => `
          <li class="project-card">
            <div class="project-main">
              <a class="project-title" href="/app/p/${project.id}">${esc(project.name)}</a>
              <div class="project-meta small muted">
                <span>رأس مال ${money(project.capex_c)}</span>
                <span>شهري ${money(project.fixed_c)}</span>
                <span>${money(project.unit_price_c)} / وحدة</span>
                <span>${units(project.expected_units)} وحدة</span>
              </div>
            </div>
            ${project.sector ? `<span class="chip">${esc(project.sector)}</span>` : ''}
          </li>`).join('')}
        </ul>`}
    </section>
  </div>
</main>`;
  return layout({ title: 'مشاريعي — جدوى', description: 'نماذج المشاريع.', body, user, active: 'app', page: 'dashboard' });
}

// صفحة المشروع ------------------------------------------------------------

function kpiCards(model) {
  return `
  <div class="kpi-grid kpi-wide">
    <div><span class="small muted">هامش الوحدة</span><strong class="num">${money(model.marginC)}</strong><span class="small muted">${pct(model.marginBp)} من السعر</span></div>
    <div><span class="small muted">نقطة التعادل</span><strong class="num">${units(model.breakevenUnits)} وحدة</strong><span class="small muted">${model.breakevenRevenueC === null ? 'مفيش هامش موجب' : `${money(model.breakevenRevenueC)} إيراد`}</span></div>
    <div><span class="small muted">ربح شهري متوقع</span><strong class="num">${money(model.monthlyProfitC)}</strong><span class="small muted">إيراد ${money(model.monthlyRevenueC)}</span></div>
    <div><span class="small muted">فترة الاسترداد</span><strong class="num">${months(model.paybackMonths)}</strong><span class="small muted">رأس مال ${money(model.capexTotalC)}</span></div>
  </div>`;
}

function cashTable(model) {
  return `
  <div class="table-scroll">
    <table class="cash">
      <thead>
        <tr><th>الشهر</th><th>الوحدات</th><th>الإيراد</th><th>التكلفة المتغيرة</th><th>الثابت</th><th>الربح</th><th>الكاش التراكمي</th></tr>
      </thead>
      <tbody>
        ${model.rows.map((row) => `
        <tr class="${row.cumulativeC >= 0 ? 'is-positive' : ''}">
          <td class="num">${row.month}</td>
          <td class="num">${units(row.units)}</td>
          <td class="num">${money(row.revenueC)}</td>
          <td class="num">${money(row.variableC)}</td>
          <td class="num">${money(row.fixedC)}</td>
          <td class="num ${row.profitC < 0 ? 'is-negative' : ''}">${money(row.profitC)}</td>
          <td class="num">${money(row.cumulativeC)}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}

function scenarioTable(model) {
  return `
  <div class="table-scroll">
    <table class="scenarios">
      <thead>
        <tr><th>السيناريو</th><th>الوحدات</th><th>سعر الوحدة</th><th>تكلفة الوحدة</th><th>ربح شهري</th><th>نقطة التعادل</th><th>استرداد</th></tr>
      </thead>
      <tbody>
        ${model.models.map((entry) => `
        <tr>
          <th scope="row">${esc(entry.scenario?.name ?? '')}<span class="small muted">${entry.scenario ? ` (وحدات ${pct(entry.scenario.unitsBp)} · سعر ${pct(entry.scenario.priceBp)} · تكلفة ${pct(entry.scenario.costBp)})` : ''}</span></th>
          <td class="num">${units(entry.expectedUnits)}</td>
          <td class="num">${money(entry.unitPriceC)}</td>
          <td class="num">${money(entry.unitCostC)}</td>
          <td class="num ${entry.monthlyProfitC < 0 ? 'is-negative' : ''}">${money(entry.monthlyProfitC)}</td>
          <td class="num">${units(entry.breakevenUnits)}</td>
          <td class="num">${months(entry.paybackMonths)}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}

function costLists(model) {
  return `
  <div class="grid-2">
    <div>
      <h3>تكاليف مرة واحدة</h3>
      <ul class="cost-list">
        ${model.capex.map((item) => `<li><span>${esc(item.name)}</span><span class="num">${money(item.amount_c)}</span></li>`).join('')}
        <li class="is-total"><span>الإجمالي</span><span class="num">${money(model.models[0]?.capexTotalC ?? 0)}</span></li>
      </ul>
    </div>
    <div>
      <h3>مصاريف شهرية</h3>
      <ul class="cost-list">
        ${model.fixed.map((item) => `<li><span>${esc(item.name)}</span><span class="num">${money(item.amount_c)}</span></li>`).join('')}
        <li class="is-total"><span>الإجمالي</span><span class="num">${money(model.models[0]?.fixedTotalC ?? 0)}</span></li>
      </ul>
    </div>
  </div>`;
}

export function projectPage({ user, project, model, origin }) {
  const base = model.models[1] ?? model.models[0];
  const shareUrl = `${origin}/s/${project.share_token}`;
  const body = `
<main class="wide">
  <div class="wrap">
    <div class="page-head">
      <div>
        <p class="small muted"><a href="/app">مشاريعي</a> / ${esc(project.name)}</p>
        <h1>${esc(project.name)}</h1>
        <p class="muted">
          ${project.sector ? `${esc(project.sector)} · ` : ''}${money(project.unit_price_c)} للوحدة · تكلفة ${money(project.unit_cost_c)} · ${units(project.expected_units)} وحدة/شهر
          ${Number(project.growth_bp) !== 0 ? ` · نمو ${pct(project.growth_bp)} شهريًا` : ''}
        </p>
      </div>
      <div class="head-actions">
        <button class="btn btn-small btn-danger" data-delete-project="${project.id}">امسح</button>
      </div>
    </div>

    ${project.note ? `<p class="project-note">${esc(project.note)}</p>` : ''}

    <section class="panel">
      <div class="panel-head">
        <h2>الأرقام الأساسية</h2>
        <span class="chip">${esc(base?.scenario?.name ?? 'الأساسي')}</span>
      </div>
      ${base ? kpiCards(base) : ''}
      <p class="small muted">
        هامش الأمان: ${base?.safetyBp === null || base?.safetyBp === undefined ? '—' : pct(base.safetyBp)} ·
        أول شهر ربح: ${base?.firstProfitMonth ?? '—'} ·
        أول شهر كاش موجب: ${base?.cashPositiveMonth ?? 'مش في ١٢ شهر'} ·
        ربح السنة الأولى: ${base ? money(base.yearOneProfitC) : '—'}
      </p>
    </section>

    <section class="panel">
      <div class="panel-head">
        <h2>المقارنة بين السيناريوهات</h2>
        <span class="small muted">ثلاثة سيناريوهات: متحفظ / أساسي / متفائل</span>
      </div>
      ${scenarioTable(model)}
      <details class="edit-costs">
        <summary>تعديل نسب السيناريوهات</summary>
        <form id="scenarios-form" class="stack" data-project="${project.id}" data-csrf="${esc(user.csrf)}">
          <p class="small muted">النسب بتتطبق على الوحدات والسعر والتكلفة في السيناريو الأساسي. صفر% معناه نفس أرقام النموذج.</p>
          ${model.scenarios.map((scenario) => `
          <div class="scenario-row" data-scenario-id="${scenario.id}">
            <input name="name" value="${esc(scenario.name)}" maxlength="40" aria-label="اسم السيناريو">
            <label class="small">وحدات %<input name="unitsDelta" inputmode="decimal" value="${(Number(scenario.units_bp) / 100).toFixed(1)}"></label>
            <label class="small">سعر %<input name="priceDelta" inputmode="decimal" value="${(Number(scenario.price_bp) / 100).toFixed(1)}"></label>
            <label class="small">تكلفة %<input name="costDelta" inputmode="decimal" value="${(Number(scenario.cost_bp) / 100).toFixed(1)}"></label>
          </div>`).join('')}
          <div class="form-foot">
            <button class="btn btn-small" type="submit">احفظ النسب</button>
            <span class="small muted" id="scenarios-status" role="status"></span>
          </div>
        </form>
      </details>
    </section>

    <section class="panel">
      <h2>كاش ١٢ شهر — ${esc(base?.scenario?.name ?? 'الأساسي')}</h2>
      ${base ? cashTable(base) : ''}
      <p class="small muted">الكاش التراكمي بيبدأ برأس المال بالسالب، وبيزيد بالربح الشهري.</p>
    </section>

    <section class="panel">
      <h2>التكاليف</h2>
      ${costLists(model)}
      <details class="edit-costs">
        <summary>تعديل التكاليف</summary>
        <form id="costs-form" class="stack" data-project="${project.id}" data-csrf="${esc(user.csrf)}">
          <fieldset class="items">
            <legend>تكاليف مرة واحدة</legend>
            <div id="capex-list" class="items-list">
              ${model.capex.map((item) => `<div class="item-row">
                <input name="capex-name" value="${esc(item.name)}" maxlength="60">
                <input name="capex-amount" inputmode="decimal" value="${(Number(item.amount_c) / 100).toFixed(2)}">
                <button type="button" class="icon-button remove-item" aria-label="امسح">×</button>
              </div>`).join('') || `<div class="item-row">
                <input name="capex-name" placeholder="بند" maxlength="60">
                <input name="capex-amount" inputmode="decimal" placeholder="المبلغ">
                <button type="button" class="icon-button remove-item" aria-label="امسح">×</button>
              </div>`}
            </div>
            <button type="button" class="btn btn-small btn-ghost" data-add="capex">+ بند</button>
          </fieldset>
          <fieldset class="items">
            <legend>مصاريف شهرية</legend>
            <div id="fixed-list" class="items-list">
              ${model.fixed.map((item) => `<div class="item-row">
                <input name="fixed-name" value="${esc(item.name)}" maxlength="60">
                <input name="fixed-amount" inputmode="decimal" value="${(Number(item.amount_c) / 100).toFixed(2)}">
                <button type="button" class="icon-button remove-item" aria-label="امسح">×</button>
              </div>`).join('')}
            </div>
            <button type="button" class="btn btn-small btn-ghost" data-add="fixed">+ بند</button>
          </fieldset>
          <div class="form-foot">
            <button class="btn" type="submit">احفظ التكاليف</button>
            <span class="small muted" id="costs-status" role="status"></span>
          </div>
        </form>
      </details>
    </section>

    <section class="panel">
      <div class="panel-head">
        <h2>لينك المشاركة</h2>
        <button class="btn btn-small btn-ghost" data-copy="${esc(shareUrl)}">انسخ اللينك</button>
      </div>
      <p class="small muted">بيفتح النموذج والأرقام للقراءة بس — من غير حساب ومن غير تعديل.</p>
      <code class="link-code" dir="ltr">${esc(shareUrl)}</code>
    </section>
  </div>
</main>`;
  return layout({ title: `${project.name} — جدوى`, description: 'نموذج مالي للمشروع.', body, user, active: 'app', page: 'project' });
}

// صفحة المشاركة -----------------------------------------------------------

export function sharePage({ user, project, model, ownerName }) {
  const base = model.models[1] ?? model.models[0];
  const body = `
<main class="wide">
  <div class="wrap">
    <div class="page-head">
      <div>
        <p class="eyebrow">نموذج مالي — مشاركة للقراءة</p>
        <h1>${esc(project.name)}</h1>
        <p class="muted">
          ${project.sector ? `${esc(project.sector)} · ` : ''}${ownerName ? `${esc(ownerName)} · ` : ''}${money(project.unit_price_c)} للوحدة · ${units(project.expected_units)} وحدة/شهر
        </p>
      </div>
      <span class="chip">قراءة فقط</span>
    </div>

    ${project.note ? `<p class="project-note">${esc(project.note)}</p>` : ''}

    <section class="panel">
      <h2>الأرقام الأساسية</h2>
      ${base ? kpiCards(base) : ''}
    </section>

    <section class="panel">
      <h2>المقارنة بين السيناريوهات</h2>
      ${scenarioTable(model)}
    </section>

    <section class="panel">
      <h2>كاش ١٢ شهر — ${esc(base?.scenario?.name ?? 'الأساسي')}</h2>
      ${base ? cashTable(base) : ''}
    </section>

    <section class="panel">
      <h2>التكاليف</h2>
      ${costLists(model)}
    </section>

    <p class="small muted">النموذج ده أرقام صاحب المشروع، مش توصية. الحساب على السيرفر من نفس المدخلات.</p>
  </div>
</main>`;
  return layout({ title: `${project.name} — جدوى`, description: 'نموذج مالي للقراءة.', body, user, page: 'share', scripts: false });
}

export function privacyPage({ user } = {}) {
  const body = `
<main class="narrow">
  <div class="wrap">
    <h1>الخصوصية</h1>
    <div class="panel prose">
      <p><strong>إيه اللي بنحفظه:</strong> اسمك وبريدك وكلمة مرور مشفّرة (scrypt)، وبيانات المشروع: الاسم والمجال والملاحظة والتكاليف والأسعار والوحدات المتوقعة والسيناريوهات.</p>
      <p><strong>مين بيشوف إيه:</strong> انت بس بتشوف وتعدّل. لينك المشاركة بيفتح الأرقام للقراءة بس، من غير حساب ومن غير تعديل.</p>
      <p><strong>لينك المشاركة:</strong> أي حد معاه اللينك يقدر يقرا النموذج. مفيش كلمة سر عليه، فابعته للشخص الصح.</p>
      <p><strong>مفيش تتبّع:</strong> مفيش إعلانات ولا أدوات تحليل خارجية. الكوكيز للجلسة والحماية من الطلبات المزوّرة بس.</p>
      <p><strong>الاحتفاظ:</strong> الداتا على السيرفر اللي بيتشغّل عليه البرنامج. تقدر تمسح أي مشروع، وبيتمسح معاه تكاليفه وسيناريوهاته.</p>
    </div>
  </div>
</main>`;
  return layout({ title: 'الخصوصية — جدوى', description: 'سياسة الخصوصية في جدوى.', body, user, page: 'privacy', scripts: false });
}

export function notFoundPage({ user } = {}) {
  const body = `
<main class="narrow">
  <div class="wrap">
    <div class="panel">
      <h1>الصفحة مش موجودة</h1>
      <p class="muted">اللينك غلط، أو المشروع اتمسح.</p>
      <a class="btn" href="/">ارجع للصفحة الرئيسية</a>
    </div>
  </div>
</main>`;
  return layout({ title: 'مش موجودة — جدوى', description: 'جدوى', body, user, page: 'notfound', scripts: false });
}
