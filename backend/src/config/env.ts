import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';

/**
 * 轻量级 .env 加载器（无第三方依赖）。
 * NestJS 默认不会读取 .env，未配置 ConfigModule 时需显式加载，
 * 否则 DATABASE_URL / JWT_SECRET 等运行时配置不生效。
 * 已存在的进程环境变量优先，不会被文件覆盖。
 */
function loadEnvFile(filePath: string): void {
  if (!existsSync(filePath)) return;

  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;

    const key = line.slice(0, eqIndex).trim();
    if (!key) continue;

    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

// 兼容从 backend 目录启动（cwd）与从 dist 目录运行（__dirname 上级）
loadEnvFile(resolve(process.cwd(), '.env'));
loadEnvFile(resolve(__dirname, '..', '.env'));
loadEnvFile(resolve(__dirname, '..', '..', '.env'));

/**
 * 支持 Docker/K8s 的 *_FILE 密钥注入：
 * 若存在形如 FOO_FILE 的环境变量且其指向的文件可读，
 * 则将文件内容（去除首尾空白）写入 FOO（仅当 FOO 尚未显式设置时）。
 * 用于把数据库密码 / JWT 密钥等敏感值从 .env 明文迁移到 secrets 文件。
 */
function loadSecretFiles(): void {
  const fileKeys = Object.keys(process.env).filter((k) => k.endsWith('_FILE'));
  for (const fileKey of fileKeys) {
    const targetKey = fileKey.slice(0, -'_FILE'.length);
    const filePath = process.env[fileKey];
    if (!filePath) continue;

    const resolved = resolve(filePath);
    if (!existsSync(resolved)) continue;

    let value: string;
    try {
      value = readFileSync(resolved, 'utf8').trim();
    } catch {
      continue;
    }

    if (value && process.env[targetKey] === undefined) {
      process.env[targetKey] = value;
    }
  }
}

loadSecretFiles();
