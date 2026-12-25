// 强混淆脚本 — 把 dist/ 混淆到 dist-obfuscated/
// 用法: node scripts/obfuscate.js
const fs = require('fs');
const path = require('path');
const JavaScriptObfuscator = require('javascript-obfuscator');

const SRC = path.join(__dirname, '..', 'dist');
const DST = path.join(__dirname, '..', 'dist-obfuscated');

// 强混淆配置（安全第一，但要保证 NestJS decorators 不被破坏）
const obfuscateOptions = {
  compact: true,
  controlFlowFlattening: false,       // NestJS decorators 不适合，会破坏依赖注入
  deadCodeInjection: false,            // 会让体积暴涨 3 倍
  debugProtection: true,               // 禁止 debugger
  debugProtectionInterval: 2000,
  disableConsoleOutput: false,          // 保留日志（客户需要看启动信息）
  identifierNamesGenerator: 'hexadecimal',
  log: false,
  numbersToExpressions: true,
  renameGlobals: false,                // 不改全局名（NestJS 内部引用）
  selfDefending: true,                 // 格式化后无法运行
  simplify: true,
  splitStrings: true,
  splitStringsChunkLength: 5,
  stringArray: true,                   // 字符串进数组
  stringArrayCallsTransform: true,
  stringArrayEncoding: ['rc4'],        // RC4 加密字符串
  stringArrayIndexShift: true,
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayWrappersCount: 3,
  stringArrayWrappersChainedCalls: true,
  stringArrayWrappersParametersMaxCount: 4,
  stringArrayWrappersType: 'function',
  stringArrayThreshold: 0.75,
  transformObjectKeys: true,
  unicodeEscapeSequence: false,
};

// 递归找所有 .js 文件
function walkDir(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const full = path.join(dir, file);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      walkDir(full, fileList);
    } else if (file.endsWith('.js')) {
      fileList.push(full);
    }
  }
  return fileList;
}

// 清空目标目录
if (fs.existsSync(DST)) {
  fs.rmSync(DST, { recursive: true, force: true });
}
fs.mkdirSync(DST, { recursive: true });

const files = walkDir(SRC);
console.log(`[obfuscate] 共 ${files.length} 个文件`);

let success = 0;
let failed = 0;

for (const file of files) {
  const relative = path.relative(SRC, file);
  const outPath = path.join(DST, relative);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  try {
    const code = fs.readFileSync(file, 'utf-8');
    const result = JavaScriptObfuscator.obfuscate(code, {
      ...obfuscateOptions,
      inputFileName: relative,
    });
    fs.writeFileSync(outPath, result.getObfuscatedCode());
    success++;
  } catch (e) {
    console.warn(`[warn] ${relative}: ${e.message}`);
    // 失败的文件直接复制原文（不阻塞）
    fs.copyFileSync(file, outPath);
    failed++;
  }
}

console.log(`[done] ✅ 成功 ${success}，⚠️ 失败 ${failed}（已回退原文）`);
console.log(`[out] ${DST}`);

// 打印对比
const srcSize = files.reduce((sum, f) => sum + fs.statSync(f).size, 0);
const dstFiles = walkDir(DST);
const dstSize = dstFiles.reduce((sum, f) => sum + fs.statSync(f).size, 0);
console.log(`[size] 原始 ${Math.round(srcSize/1024)} KB → 混淆后 ${Math.round(dstSize/1024)} KB`);
