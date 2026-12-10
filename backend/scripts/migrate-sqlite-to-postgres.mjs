/**
 * SQLite dev.db -> PostgreSQL 数据迁移脚本。
 *
 * 用法（在 backend 目录下，目标 PostgreSQL 需已执行 prisma migrate deploy）：
 *   node scripts/migrate-sqlite-to-postgres.mjs [sqlite文件路径]
 *
 * 依赖：
 *   - Node >= 22（使用内置 node:sqlite）
 *   - DATABASE_URL 指向目标 PostgreSQL（优先取进程环境变量，其次读取 backend/.env）
 *
 * 说明：
 *   - 自动跳过 sqlite_* 与 _prisma_migrations 内部表。
 *   - 仅迁移 SQLite 与 PostgreSQL 共有的列（新增列走数据库默认值）。
 *   - 迁移期间禁用外键约束（session_replication_role），结束后恢复。
 *   - 目标库应为空库（仅应用了基线迁移），否则会因主键/唯一约束冲突报错。
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

const SQLITE_PATH = resolve(process.argv[2] || 'prisma/dev.db');

// 极简 .env 加载（已存在的进程环境变量优先）
(function loadEnv() {
  const envPath = resolve(process.cwd(), '.env');
  if (!existsSync(envPath)) return;
  for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
})();

if (!process.env.DATABASE_URL) {
  console.error('未找到 DATABASE_URL，请设置目标 PostgreSQL 连接串。');
  process.exit(1);
}

if (!existsSync(SQLITE_PATH)) {
  console.error(`SQLite 文件不存在: ${SQLITE_PATH}`);
  process.exit(1);
}

const prisma = new PrismaClient();

/** 将 SQLite 存储值转换为 PostgreSQL 期望的值 */
function convert(sqliteType, value) {
  if (value === null || value === undefined) return null;
  const t = String(sqliteType || '').toUpperCase();
  if (t === 'DATETIME') return new Date(value);
  if (t === 'BOOLEAN') return value === 1 || value === true || value === '1';
  return value; // TEXT / DECIMAL / INTEGER / REAL 原样传递
}

async function migrateTable(sqlite, tx, table) {
  const sqliteCols = sqlite.prepare(`PRAGMA table_info("${table}")`).all();
  const pgRows = await tx.$queryRawUnsafe(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
    table,
  );
  const pgColSet = new Set(pgRows.map((r) => r.column_name));

  const cols = sqliteCols.filter((c) => pgColSet.has(c.name));
  if (cols.length === 0) {
    console.log(`跳过 ${table}：无共有列`);
    return;
  }

  const selectCols = cols.map((c) => `"${c.name}"`).join(', ');
  const rows = sqlite.prepare(`SELECT ${selectCols} FROM "${table}"`).all();
  if (rows.length === 0) {
    console.log(`跳过 ${table}：0 行`);
    return;
  }

  const colNames = cols.map((c) => `"${c.name}"`).join(', ');
  const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
  const insertSql = `INSERT INTO "${table}" (${colNames}) VALUES (${placeholders})`;

  let count = 0;
  for (const row of rows) {
    const values = cols.map((c) => convert(c.type, row[c.name]));
    await tx.$executeRawUnsafe(insertSql, ...values);
    count++;
  }
  console.log(`已迁移 ${table}: ${count} 行`);
}

async function main() {
  const sqlite = new DatabaseSync(SQLITE_PATH);
  const tables = sqlite
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> '_prisma_migrations' ORDER BY name",
    )
    .all();

  console.log(`源: ${SQLITE_PATH}`);
  console.log(`目标: ${process.env.DATABASE_URL.replace(/:[^:@/]+@/, ':***@')}`);
  console.log(`待迁移表: ${tables.length} 张\n`);

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET session_replication_role = replica');
    for (const { name } of tables) {
      await migrateTable(sqlite, tx, name);
    }
    await tx.$executeRawUnsafe('SET session_replication_role = origin');
  });

  console.log('\n迁移完成。');
  sqlite.close();
}

main()
  .catch((e) => {
    console.error('迁移失败:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
