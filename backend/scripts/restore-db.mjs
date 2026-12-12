/**
 * PostgreSQL 全量逻辑恢复脚本（配合 backup-db.mjs 使用）。
 *
 * 用法（在 backend 目录下）：
 *   node scripts/restore-db.mjs [备份文件] --yes
 *
 * 说明：
 *   - 未指定文件时，自动选取 backups/ 下最新的 postgres-*.json。
 *   - 恢复会清空目标库现有数据（TRUNCATE ... CASCADE），不可逆，必须显式带 --yes。
 *   - 恢复期间禁用外键约束（session_replication_role = replica），恢复后复原。
 *   - 仅写入备份与目标库共有的列；恢复后逐表比对行数。
 */
import { PrismaClient } from '@prisma/client';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = resolve(__dirname, '..');
const PROJECT_DIR = resolve(BACKEND_DIR, '..');
const BACKUP_DIR = resolve(PROJECT_DIR, 'backups');

(function loadEnv() {
  const envPath = resolve(BACKEND_DIR, '.env');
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
  console.error('未找到 DATABASE_URL，请检查 backend/.env');
  process.exit(1);
}

const args = process.argv.slice(2);
const confirmed = args.includes('--yes');
const fileArg = args.find((a) => !a.startsWith('--'));

function pickLatestBackup() {
  if (!existsSync(BACKUP_DIR)) return null;
  const files = readdirSync(BACKUP_DIR).filter((f) => /^postgres-.*\.json$/.test(f));
  if (files.length === 0) return null;
  const withTime = files.map((f) => {
    const full = resolve(BACKUP_DIR, f);
    return { full, mtime: statSync(full).mtimeMs };
  });
  withTime.sort((a, b) => b.mtime - a.mtime);
  return withTime[0].full;
}

const backupFile = fileArg ? resolve(process.cwd(), fileArg) : pickLatestBackup();

if (!backupFile || !existsSync(backupFile)) {
  console.error('未找到备份文件。用法: node scripts/restore-db.mjs <备份文件.json> --yes');
  process.exit(1);
}

if (!confirmed) {
  console.error('该操作会清空并覆盖当前数据库，不可逆。');
  console.error(`待恢复文件: ${backupFile}`);
  console.error('确认无误后请追加 --yes 重新执行。');
  process.exit(1);
}

const dump = JSON.parse(readFileSync(backupFile, 'utf8'));
if (!dump || !dump.data || typeof dump.data !== 'object') {
  console.error('备份文件格式不正确：缺少 data 字段');
  process.exit(1);
}

const prisma = new PrismaClient();

/** 依据目标列类型做最小转换 */
function convertValue(value, udtName) {
  if (value === null || value === undefined) return null;
  if (udtName === 'json' || udtName === 'jsonb') {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
  if (udtName === 'bytea') {
    if (value && value.type === 'Buffer' && Array.isArray(value.data)) return Buffer.from(value.data);
    if (typeof value === 'string') return Buffer.from(value, 'base64');
  }
  if (['timestamp', 'timestamptz', 'date'].includes(udtName) && typeof value === 'string') {
    return new Date(value);
  }
  return value;
}

/** 占位符显式带类型转换，避免 text -> timestamp/numeric 的隐式转换失败 */
function castPlaceholder(udtName, index) {
  const safe = /^[a-z0-9_]+$/i.test(udtName) ? udtName : 'text';
  return `$${index + 1}::${safe}`;
}

try {
  const dbTables = await prisma.$queryRawUnsafe(
    "SELECT tablename FROM pg_tables WHERE schemaname='public'",
  );
  const dbTableSet = new Set(dbTables.map((t) => t.tablename));

  const tablesToRestore = Object.keys(dump.data).filter((t) => dbTableSet.has(t));
  const missing = Object.keys(dump.data).filter((t) => !dbTableSet.has(t));
  if (missing.length) {
    console.warn(`警告: 目标库缺少 ${missing.length} 张表，将跳过: ${missing.join(', ')}`);
  }

  console.log(`备份文件: ${backupFile}`);
  console.log(`备份时间: ${dump.meta?.createdAt ?? '未知'}`);
  console.log(`待恢复表: ${tablesToRestore.length} 张\n`);

  const restored = {};
  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe('SET session_replication_role = replica');

      if (tablesToRestore.length) {
        const list = tablesToRestore.map((t) => `"${t}"`).join(', ');
        await tx.$executeRawUnsafe(`TRUNCATE TABLE ${list} CASCADE`);
      }

      for (const table of tablesToRestore) {
        const rows = dump.data[table] || [];
        if (rows.length === 0) {
          console.log(`清空 ${table}: 备份中 0 行`);
          restored[table] = 0;
          continue;
        }

        const cols = await tx.$queryRawUnsafe(
          `SELECT column_name, udt_name FROM information_schema.columns
           WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`,
          table,
        );
        const colTypeMap = new Map(cols.map((c) => [c.column_name, c.udt_name]));
        const backupCols = Object.keys(rows[0]);
        const colsToWrite = backupCols.filter((c) => colTypeMap.has(c));
        const skipped = backupCols.filter((c) => !colTypeMap.has(c));
        if (skipped.length) {
          console.warn(`  ${table}: 目标库无这些列，跳过 ${skipped.join(', ')}`);
        }
        if (colsToWrite.length === 0) {
          console.warn(`  ${table}: 无共有列，跳过`);
          continue;
        }

        const colSql = colsToWrite.map((c) => `"${c}"`).join(', ');
        const placeholders = colsToWrite
          .map((c, i) => castPlaceholder(colTypeMap.get(c), i))
          .join(', ');
        const insertSql = `INSERT INTO "${table}" (${colSql}) VALUES (${placeholders})`;

        for (const row of rows) {
          const values = colsToWrite.map((c) => convertValue(row[c], colTypeMap.get(c)));
          await tx.$executeRawUnsafe(insertSql, ...values);
        }
        restored[table] = rows.length;
        console.log(`恢复 ${table}: ${rows.length} 行`);
      }

      await tx.$executeRawUnsafe('SET session_replication_role = origin');
    },
    { timeout: 600000, maxWait: 20000 },
  );

  // 恢复后核对
  console.log('\n=== 行数核对 ===');
  let mismatched = 0;
  for (const table of tablesToRestore) {
    const expected = dump.meta?.rowCounts?.[table] ?? (dump.data[table] || []).length;
    const [{ c }] = await prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "${table}"`);
    const ok = c === expected;
    if (!ok) mismatched++;
    console.log(`${ok ? 'OK  ' : '差异'} ${table}: 期望 ${expected} / 实际 ${c}`);
  }

  const total = Object.values(restored).reduce((s, n) => s + n, 0);
  console.log(`\n恢复完成：${tablesToRestore.length} 张表，共 ${total} 行`);
  console.log(mismatched === 0 ? '所有表行数一致。' : `有 ${mismatched} 张表行数不一致，请检查上面的输出。`);
  if (mismatched > 0) process.exitCode = 1;
} catch (e) {
  console.error('恢复失败:', e.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
