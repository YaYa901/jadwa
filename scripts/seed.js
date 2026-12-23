// بيانات تجربة محلية للقطات الشاشة. بترفض تشتغل في الإنتاج.
import { createApp } from '../server.js';
import * as store from '../src/db.js';
import { hashPassword } from '../src/auth.js';

if (process.env.NODE_ENV === 'production') {
  console.error('سكربت البيانات التجريبية مايشتغلش في الإنتاج. ده للتجربة المحلية بس.');
  process.exit(1);
}

const dbUrl = process.env.DATABASE_URL ?? 'file:/tmp/jadwa-demo.db';
const { db } = await createApp({ dbUrl });

const user = await store.createUser(db, {
  name: 'منى عبد الرحمن',
  email: 'mona@example.com',
  passwordHash: hashPassword('jadwa-demo-2026'),
});

const cafe = await store.createProject(db, user.id, {
  name: 'كشك قهوة — المنيا',
  sector: 'أكل وشرب',
  note: 'أرقام مبنية على أسعار السوق الحالية، والإيجار متفق عليه لسنة.',
  unitPriceC: 2500,
  unitCostC: 1000,
  expectedUnits: 600,
  growthBp: 300,
  capex: [
    { name: 'معدات (ماكينة، تلاجة، كاونتر)', amountC: 1800000 },
    { name: 'ديكور وتشطيب', amountC: 600000 },
    { name: 'ترخيص وتأمين', amountC: 200000 },
  ],
  fixed: [
    { name: 'إيجار', amountC: 400000 },
    { name: 'مرتب عامل', amountC: 250000 },
    { name: 'كهربا ونت', amountC: 70000 },
  ],
});

const delivery = await store.createProject(db, user.id, {
  name: 'خدمة توصيل طلبات',
  sector: 'خدمات',
  note: 'موتوسيكل واحد و٤٠٠ طلب في الشهر.',
  unitPriceC: 3500,
  unitCostC: 1200,
  expectedUnits: 400,
  growthBp: 200,
  capex: [{ name: 'موتوسيكل', amountC: 4000000 }, { name: 'شنطة وتجهيز', amountC: 500000 }],
  fixed: [{ name: 'بنزين وصيانة', amountC: 200000 }, { name: 'تأمين', amountC: 150000 }],
});

const model = await store.modelForProject(db, cafe);
const base = model.models[1];

console.log(JSON.stringify({
  dbUrl,
  owner: 'mona@example.com',
  password: 'jadwa-demo-2026',
  cafeId: cafe.id,
  cafeToken: cafe.share_token,
  deliveryId: delivery.id,
  base: {
    marginC: base.marginC,
    breakevenUnits: base.breakevenUnits,
    monthlyProfitC: base.monthlyProfitC,
    paybackMonths: base.paybackMonths,
    cashPositiveMonth: base.cashPositiveMonth,
  },
}, null, 2));

db.close();
