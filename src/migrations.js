const MIGRATIONS = [
  {
    version: '001-core',
    statements: [
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        public_id TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)`,
      `CREATE TABLE IF NOT EXISTS projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        sector TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        unit_price_c INTEGER NOT NULL CHECK (unit_price_c > 0),
        unit_cost_c INTEGER NOT NULL CHECK (unit_cost_c >= 0),
        expected_units INTEGER NOT NULL CHECK (expected_units > 0),
        growth_bp INTEGER NOT NULL DEFAULT 0 CHECK (growth_bp BETWEEN -5000 AND 5000),
        share_token TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS projects_user ON projects(user_id, created_at)`,
      `CREATE TABLE IF NOT EXISTS capex_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        amount_c INTEGER NOT NULL CHECK (amount_c >= 0),
        position INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS capex_items_project ON capex_items(project_id, position)`,
      `CREATE TABLE IF NOT EXISTS fixed_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        amount_c INTEGER NOT NULL CHECK (amount_c >= 0),
        position INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS fixed_items_project ON fixed_items(project_id, position)`,
      `CREATE TABLE IF NOT EXISTS scenarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        units_bp INTEGER NOT NULL DEFAULT 0 CHECK (units_bp BETWEEN -9000 AND 9000),
        price_bp INTEGER NOT NULL DEFAULT 0 CHECK (price_bp BETWEEN -9000 AND 9000),
        cost_bp INTEGER NOT NULL DEFAULT 0 CHECK (cost_bp BETWEEN -9000 AND 9000),
        position INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS scenarios_project ON scenarios(project_id, position)`,
    ],
  },
];

export async function migrate(db) {
  await db.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`);
  const applied = await db.execute('SELECT version FROM schema_migrations');
  const done = new Set(applied.rows.map((row) => row.version));
  for (const migration of MIGRATIONS) {
    if (done.has(migration.version)) continue;
    for (const statement of migration.statements) {
      await db.execute(statement);
    }
    await db.execute({
      sql: 'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)',
      args: [migration.version, new Date().toISOString()],
    });
  }
}
