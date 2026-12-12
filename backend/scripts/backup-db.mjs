/**
 * PostgreSQL 全量逻辑备份脚本。
 *
 * 用法（在 backend 目录下）：
 *   node scripts/backup-db.mjs [输出目录]
 *
 * 说明：
 *   - 逐表 SELECT * 导出为 JSON，含元信息（时间、库名、每表行数、总行数）。
 *   - 默认输出到项目根目录 backups/（已被 .gitignore 忽略）。
 *   - 不依赖 pg_dump，本机仅需 Node 与 @prisma/client。
 */
import { PrismaClient } from '@prisma/client';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = resolve(__dirname, '..');
const PROJECT_DIR = resolve(BACKEND_DIR, '..');

// 极简 .env 加载（已存在的进程环境变量优先）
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

const outDir = resolve(process.argv[2] || resolve(PROJECT_DIR, 'backups'));
mkdirSync(outDir, { recursive: true });

const stamp = new Date()
  .toISOString()
  .replace(/[-:]/g, '')
  .replace('T', '-')
  .slice(0, 15);

const prisma = new PrismaClient();

try {
  const dbName = (process.env.DATABASE_URL.match(/\/([^/?]+)(\?|$)/) || [])[1] || 'database';
  const tables = await prisma.$queryRawUnsafe(
    "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  );

  const dump = {
    meta: {
      createdAt: new Date().toISOString(),
      database: dbName,
      tableCount: 0,
      totalRows: 0,
      rowCounts: {},
    },
    data: {},
  };

  for (const { tablename } of tables) {
    if (tablename === '_prisma_migrations') continue;
    const rows = await prisma.$queryRawUnsafe(`SELECT * FROM "${tablename}"`);
    dump.data[tablename] = rows;
    dump.meta.rowCounts[tablename] = rows.length;
    dump.meta.totalRows += rows.length;
  }
  dump.meta.tableCount = Object.keys(dump.data).length;

  const file = resolve(outDir, `postgres-${dbName}-${stamp}.json`);
  writeFileSync(file, JSON.stringify(dump, null, 1), 'utf8');

  const sizeMb = (Buffer.byteLength(JSON.stringify(dump)) / 1024 / 1024).toFixed(2);
  console.log('备份完成');
  console.log(`  文件: ${file}`);
  console.log(`  库名: ${dbName}`);
  console.log(`  表数: ${dump.meta.tableCount}  总行数: ${dump.meta.totalRows}  体积: ${sizeMb} MB`);
  const top = Object.entries(dump.meta.rowCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  console.log(`  行数最多: ${top.map(([t, c]) => `${t}=${c}`).join(', ')}`);
} catch (e) {
  console.error('备份失败:', e.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
