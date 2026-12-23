import { createClient } from '@libsql/client';
import { randomBytes } from 'node:crypto';
import { migrate } from './migrations.js';

export async function openDb({ url = 'file:./data/jadwa.db', authToken } = {}) {
  const client = createClient(authToken ? { url, authToken } : { url });
  await migrate(client);
  return client;
}

const now = () => new Date().toISOString();
const publicId = (prefix) => `${prefix}_${randomBytes(9).toString('hex')}`;

// المستخدمون والجلسات -----------------------------------------------------

export async function createUser(db, { name, email, passwordHash }) {
  const result = await db.execute({
    sql: 'INSERT INTO users (public_id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)',
    args: [publicId('u'), name, email, passwordHash, now()],
  });
  return findUserById(db, Number(result.lastInsertRowid));
}

export async function findUserByEmail(db, email) {
  const result = await db.execute({ sql: 'SELECT * FROM users WHERE email = ?', args: [email] });
  return result.rows[0] ?? null;
}

export async function findUserById(db, id) {
  const result = await db.execute({ sql: 'SELECT * FROM users WHERE id = ?', args: [id] });
  return result.rows[0] ?? null;
}

export async function createSession(db, userId, token, ttlDays = 30) {
  const created = new Date();
  const expires = new Date(created.getTime() + ttlDays * 24 * 60 * 60 * 1000);
  await db.execute({
    sql: 'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    args: [token, userId, created.toISOString(), expires.toISOString()],
  });
}

export async function findSessionUser(db, token) {
  if (!token) return null;
  const result = await db.execute({
    sql: 'SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?',
    args: [token],
  });
  const row = result.rows[0];
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await db.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] });
    return null;
  }
  return row;
}

export async function deleteSession(db, token) {
  if (!token) return;
  await db.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] });
}

// المشاريع ----------------------------------------------------------------

const DEFAULT_SCENARIOS = [
  { name: 'متحفظ', unitsBp: -2500, priceBp: 0, costBp: 1000 },
  { name: 'الأساسي', unitsBp: 0, priceBp: 0, costBp: 0 },
  { name: 'متفائل', unitsBp: 2000, priceBp: 0, costBp: -500 },
];

export async function createProject(db, userId, input) {
  const token = randomBytes(16).toString('hex');
  const stamp = now();
  const result = await db.execute({
    sql: `INSERT INTO projects (user_id, name, sector, note, unit_price_c, unit_cost_c, expected_units, growth_bp, share_token, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      userId, input.name, input.sector, input.note, input.unitPriceC, input.unitCostC,
      input.expectedUnits, input.growthBp, token, stamp, stamp,
    ],
  });
  const projectId = Number(result.lastInsertRowid);
  let position = 1;
  for (const item of input.capex) {
    await db.execute({
      sql: 'INSERT INTO capex_items (project_id, name, amount_c, position) VALUES (?, ?, ?, ?)',
      args: [projectId, item.name, item.amountC, position++],
    });
  }
  position = 1;
  for (const item of input.fixed) {
    await db.execute({
      sql: 'INSERT INTO fixed_items (project_id, name, amount_c, position) VALUES (?, ?, ?, ?)',
      args: [projectId, item.name, item.amountC, position++],
    });
  }
  position = 1;
  for (const scenario of DEFAULT_SCENARIOS) {
    await db.execute({
      sql: 'INSERT INTO scenarios (project_id, name, units_bp, price_bp, cost_bp, position) VALUES (?, ?, ?, ?, ?, ?)',
      args: [projectId, scenario.name, scenario.unitsBp, scenario.priceBp, scenario.costBp, position++],
    });
  }
  return findProject(db, projectId);
}

export async function findProject(db, id) {
  const result = await db.execute({ sql: 'SELECT * FROM projects WHERE id = ?', args: [id] });
  return result.rows[0] ?? null;
}

export async function findProjectForUser(db, id, userId) {
  const result = await db.execute({ sql: 'SELECT * FROM projects WHERE id = ? AND user_id = ?', args: [id, userId] });
  return result.rows[0] ?? null;
}

export async function findProjectByToken(db, token) {
  const result = await db.execute({ sql: 'SELECT * FROM projects WHERE share_token = ?', args: [token] });
  return result.rows[0] ?? null;
}

export async function listProjects(db, userId) {
  const result = await db.execute({
    sql: `SELECT p.*,
            (SELECT COALESCE(SUM(amount_c), 0) FROM capex_items c WHERE c.project_id = p.id) AS capex_c,
            (SELECT COALESCE(SUM(amount_c), 0) FROM fixed_items f WHERE f.project_id = p.id) AS fixed_c
          FROM projects p WHERE p.user_id = ? ORDER BY p.created_at DESC`,
    args: [userId],
  });
  return result.rows;
}

export async function updateProject(db, id, input) {
  await db.execute({
    sql: `UPDATE projects SET name = ?, sector = ?, note = ?, unit_price_c = ?, unit_cost_c = ?,
          expected_units = ?, growth_bp = ?, updated_at = ? WHERE id = ?`,
    args: [
      input.name, input.sector, input.note, input.unitPriceC, input.unitCostC,
      input.expectedUnits, input.growthBp, now(), id,
    ],
  });
  return findProject(db, id);
}

export async function replaceCapex(db, projectId, items) {
  await db.execute({ sql: 'DELETE FROM capex_items WHERE project_id = ?', args: [projectId] });
  let position = 1;
  for (const item of items) {
    await db.execute({
      sql: 'INSERT INTO capex_items (project_id, name, amount_c, position) VALUES (?, ?, ?, ?)',
      args: [projectId, item.name, item.amountC, position++],
    });
  }
}

export async function replaceFixed(db, projectId, items) {
  await db.execute({ sql: 'DELETE FROM fixed_items WHERE project_id = ?', args: [projectId] });
  let position = 1;
  for (const item of items) {
    await db.execute({
      sql: 'INSERT INTO fixed_items (project_id, name, amount_c, position) VALUES (?, ?, ?, ?)',
      args: [projectId, item.name, item.amountC, position++],
    });
  }
}

export async function listCapex(db, projectId) {
  const result = await db.execute({
    sql: 'SELECT * FROM capex_items WHERE project_id = ? ORDER BY position ASC, id ASC',
    args: [projectId],
  });
  return result.rows;
}

export async function listFixed(db, projectId) {
  const result = await db.execute({
    sql: 'SELECT * FROM fixed_items WHERE project_id = ? ORDER BY position ASC, id ASC',
    args: [projectId],
  });
  return result.rows;
}

export async function listScenarios(db, projectId) {
  const result = await db.execute({
    sql: 'SELECT * FROM scenarios WHERE project_id = ? ORDER BY position ASC, id ASC',
    args: [projectId],
  });
  return result.rows;
}

export async function updateScenario(db, projectId, scenarioId, { name, unitsBp, priceBp, costBp }) {
  await db.execute({
    sql: 'UPDATE scenarios SET name = ?, units_bp = ?, price_bp = ?, cost_bp = ? WHERE id = ? AND project_id = ?',
    args: [name, unitsBp, priceBp, costBp, scenarioId, projectId],
  });
}

export async function deleteProject(db, id) {
  await db.execute({ sql: 'DELETE FROM projects WHERE id = ?', args: [id] });
}

// الحساب — كله على السيرفر ------------------------------------------------

const applyBp = (value, bp) => Math.round((Number(value) * (10000 + Number(bp))) / 10000);

/**
 * بيبني نموذج مالي كامل لسيناريو واحد:
 * هامش الوحدة، نقطة التعادل بالوحدات والإيراد، الربح الشهري، فترة الاسترداد،
 * وجدول ١٢ شهر بالكاش التراكمي مع نسبة نمو شهرية.
 * كل المبالغ بالقروش وبتتحسب هنا، مش في المتصفح.
 */
export function buildModel({ project, capex, fixed, scenario, months = 12 }) {
  const capexTotalC = capex.reduce((sum, item) => sum + Number(item.amount_c), 0);
  const fixedTotalC = fixed.reduce((sum, item) => sum + Number(item.amount_c), 0);

  const unitPriceC = Math.max(1, applyBp(project.unit_price_c, scenario?.price_bp ?? 0));
  const unitCostC = Math.max(0, applyBp(project.unit_cost_c, scenario?.cost_bp ?? 0));
  const expectedUnits = Math.max(1, Math.round(applyBp(project.expected_units, scenario?.units_bp ?? 0)));
  const growthBp = Number(project.growth_bp ?? 0);

  const marginC = unitPriceC - unitCostC;
  const breakevenUnits = marginC > 0 ? Math.ceil(fixedTotalC / marginC) : null;
  const breakevenRevenueC = breakevenUnits === null ? null : breakevenUnits * unitPriceC;
  const monthlyProfitC = expectedUnits * marginC - fixedTotalC;
  const paybackMonths = monthlyProfitC > 0 && capexTotalC > 0 ? Math.round((capexTotalC / monthlyProfitC) * 10) / 10 : null;
  const safetyBp = breakevenUnits !== null && expectedUnits > 0
    ? Math.round(((expectedUnits - breakevenUnits) / expectedUnits) * 10000)
    : null;

  const rows = [];
  let units = expectedUnits;
  let cumulativeC = -capexTotalC;
  for (let month = 1; month <= months; month += 1) {
    const revenueC = units * unitPriceC;
    const variableC = units * unitCostC;
    const profitC = revenueC - variableC - fixedTotalC;
    cumulativeC += profitC;
    rows.push({ month, units, revenueC, variableC, fixedC: fixedTotalC, profitC, cumulativeC });
    units = Math.max(1, Math.round(applyBp(units, growthBp)));
  }

  const firstProfitMonth = rows.find((row) => row.profitC > 0)?.month ?? null;
  const cashPositiveMonth = rows.find((row) => row.cumulativeC >= 0)?.month ?? null;

  return {
    scenario: scenario ? { id: scenario.id, name: scenario.name, unitsBp: Number(scenario.units_bp), priceBp: Number(scenario.price_bp), costBp: Number(scenario.cost_bp) } : null,
    capexTotalC,
    fixedTotalC,
    unitPriceC,
    unitCostC,
    expectedUnits,
    growthBp,
    marginC,
    marginBp: unitPriceC > 0 ? Math.round((marginC / unitPriceC) * 10000) : 0,
    breakevenUnits,
    breakevenRevenueC,
    monthlyProfitC,
    monthlyRevenueC: expectedUnits * unitPriceC,
    paybackMonths,
    safetyBp,
    firstProfitMonth,
    cashPositiveMonth,
    rows,
    monthsToCash: rows.length,
    yearOneProfitC: rows.reduce((sum, row) => sum + row.profitC, 0),
  };
}

export async function modelForProject(db, project) {
  const [capex, fixed, scenarios] = await Promise.all([
    listCapex(db, project.id),
    listFixed(db, project.id),
    listScenarios(db, project.id),
  ]);
  const models = scenarios.map((scenario) => buildModel({ project, capex, fixed, scenario }));
  return { capex, fixed, scenarios, models };
}
