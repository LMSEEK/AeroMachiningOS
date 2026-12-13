// Jest mock for pdfkit — 单元测试不生成真实 PDF；真实文件由独立运行时/HTTP 验证。
const { EventEmitter } = require('node:events');

class PDFDocument extends EventEmitter {
  static instances = [];

  constructor() {
    super();
    this.y = 50;
    this.page = { margins: { bottom: 72 } };
    PDFDocument.instances.push(this);
  }

  bufferedPageRange() { return { start: 0, count: 1 }; }
  switchToPage() { return this; }
  heightOfString(value) { return String(value || '').split('\n').length * 12; }
  pipe() { return this; }
  end() {
    setImmediate(() => {
      this.emit('data', Buffer.from('%PDF-1.4\n% Jest mocked document\n%%EOF'));
      this.emit('end');
    });
    return this;
  }
  font() { return this; }
  fontSize() { return this; }
  fillColor() { return this; }
  strokeColor() { return this; }
  lineWidth() { return this; }
  text() { return this; }
  moveDown() { return this; }
  moveTo() { return this; }
  lineTo() { return this; }
  stroke() { return this; }
  rect() { return this; }
  fill() { return this; }
  fillAndStroke() { return this; }
  save() { return this; }
  restore() { return this; }
  translate() { return this; }
  rotate() { return this; }
  scale() { return this; }
  opacity() { return this; }
  image() {
    PDFDocument.instances.at(-1).imageCalls = (PDFDocument.instances.at(-1).imageCalls || 0) + 1;
    return this;
  }
  addPage() { return this; }
  finish() { return this; }
  registerFont() {}
}

module.exports = PDFDocument;
