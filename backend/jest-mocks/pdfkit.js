// Jest mock for pdfkit — 测试不需要真的生成 PDF
// 真实 PDFKit 在生产 NestJS build 时正常使用
const noop = () => ({
  pipe() { return this; },
  on() { return this; },
  off() { return this; },
  end() { return this; },
  font() { return this; },
  fontSize() { return this; },
  text() { return this; },
  moveTo() { return this; },
  lineTo() { return this; },
  stroke() { return this; },
  fill() { return this; },
  save() { return this; },
  restore() { return this; },
  translate() { return this; },
  rotate() { return this; },
  scale() { return this; },
  addPage() { return this; },
  finish() { return this; },
  registerFont() {},
});
module.exports = function PDFDocument() {
  return noop();
};
