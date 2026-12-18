import { Injectable, Logger } from '@nestjs/common';
import { existsSync, readFileSync } from 'fs';
import PDFDocument from 'pdfkit';
import { createRequire } from 'module';
import { FaiService } from './fai.service';
import { CompanyBranding } from '../shipment/shipment-pdf.service';

export interface GeneratedFaiPdf {
  buffer: Buffer;
  fileName: string;
  faiNo: string;
}

interface FontAsset {
  path: string;
  postscriptName?: string;
}

const PAGE_WIDTH = 595.28;
const MARGIN = 36;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const PAGE_BOTTOM = 770;

const COLORS = {
  navy: '#17365D',
  blue: '#1F4E78',
  light: '#EAF0F6',
  lighter: '#F6F8FB',
  border: '#AAB7C4',
  text: '#17202A',
  muted: '#5D6D7E',
  white: '#FFFFFF',
  warning: '#9C4A00',
  reqField: '#C0392B', // Required field accent
};

/**
 * AS9102 Rev C FAIR PDF —— 官方 Form 1 / Form 2 / Form 3 独立表格。
 *
 * 数据映射（字段编号对应 IAQG Draft-9102-Rev-C-Forms.pdf）：
 *   Form 1: FaiReport + Product + ProductRevision + WorkOrder + SalesOrder + 用户姓名
 *   Form 2: FaiProcess[]
 *   Form 3: FaiCharacteristic[]
 *
 * 明确不做的：
 *   - Form 2 Field 11 Functional Test Proc / Field 12 Acceptance Report：
 *     FaiProcess 模型没有这两个字段，必须 schema 变更
 *   - Assembly 场景的 BOM 索引区（Form 1 字段 15-18）v1 只画表头占位
 */
@Injectable()
export class FaiPdfService {
  private readonly logger = new Logger(FaiPdfService.name);
  private readonly cjkFont: FontAsset | null;
  private readonly boldCjkFont: FontAsset | null;

  constructor(private readonly faiService: FaiService) {
    this.cjkFont = this.loadFont([
      process.env.PDF_CJK_FONT_PATH,
      'C:/Windows/Fonts/simhei.ttf',
      'C:/Windows/Fonts/msyh.ttc',
      'C:/Windows/Fonts/simsun.ttc',
    ]);
    this.boldCjkFont = this.loadFont([
      process.env.PDF_CJK_BOLD_FONT_PATH,
      'C:/Windows/Fonts/msyhbd.ttc',
      'C:/Windows/Fonts/simhei.ttf',
      this.cjkFont?.path,
    ]);
  }

  private loadFont(candidates: (string | null | undefined)[]): FontAsset | null {
    if (process.env.JEST_WORKER_ID) return null;
    const path = candidates.find((c) => c && existsSync(c));
    if (!path) return null;
    try {
      const requireFromPdfKit = createRequire(require.resolve('pdfkit'));
      const fontkit = requireFromPdfKit('fontkit');
      const font = fontkit.create(readFileSync(path));
      if (typeof font?.createSubset === 'function') return { path };
      const firstFace = font?.fonts?.[0];
      if (firstFace?.postscriptName && typeof firstFace.createSubset === 'function') {
        return { path, postscriptName: firstFace.postscriptName };
      }
    } catch (error) {
      this.logger.warn(`字体读取失败，已跳过 ${path}: ${(error as Error).message}`);
    }
    return null;
  }

  private font(doc: any, bold = false): string {
    return this.cjkFont ? (bold ? 'CJK-BOLD' : 'CJK') : bold ? 'Helvetica-Bold' : 'Helvetica';
  }

  async generatePdf(faiId: string, companyBranding?: CompanyBranding | null): Promise<GeneratedFaiPdf> {
    const fai = await this.faiService.findOne(faiId);
    const doc = this.createDocument();

    this.drawForm1(doc, fai, companyBranding || null);
    doc.addPage();
    this.drawForm2(doc, fai, companyBranding || null);
    doc.addPage();
    this.drawForm3(doc, fai, companyBranding || null);

    const buffer = await this.collectBuffer(doc);
    return {
      buffer,
      faiNo: fai.faiNo,
      fileName: this.fileName(fai),
    };
  }

  private createDocument(): any {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
      bufferPages: true,
      autoFirstPage: true,
    });
    if (this.cjkFont) {
      doc.registerFont('CJK', this.cjkFont.path, this.cjkFont.postscriptName);
      const bold = this.boldCjkFont || this.cjkFont;
      doc.registerFont('CJK-BOLD', bold.path, bold.postscriptName);
    }
    return doc;
  }

  private fileName(fai: any): string {
    const safe = (v: string) =>
      String(v || '')
        .normalize('NFKD')
        .replace(/[^a-zA-Z0-9._-]+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '') || 'FAIR';
    return `${safe(fai.faiNo)}_AS9102_FAIR.pdf`;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  Form 1 — Part Number Accountability
  // ─────────────────────────────────────────────────────────────────────────────

  private drawForm1(doc: any, fai: any, company: CompanyBranding | null): void {
    this.drawFormHeader(doc, company, 'Form 1', 'PART NUMBER ACCOUNTABILITY', fai, { pageIndex: 1, totalPages: 3 });

    // 顶部 4 列栅格 (fields 1-4)
    // 第二排 (fields 5-8)
    // 第三排 (fields 9-12)
    // 第四排 (field 13 Detail/Assembly 单选)
    // 第五排 (fields 14-19 FAI 类型 + Reason)
    // 签名区 (fields 20-26)
    const drawing = fai.productRevision?.documents?.find((d: any) => d.type === 'DRAWING');
    const customer = fai.workOrder?.salesOrder?.customer;
    const rows: [string, any, string, any][] = [
      // row 1: fields 1-4
      ['1. Part Number', fai.product?.code, '2. Part Name', fai.product?.name],
      // row 2: fields 5-8
      ['3. Serial Number', fai.serialNo || '—', '4. FAIR Identifier', fai.faiNo],
      ['5. Part Revision', fai.productRevision?.revisionNo || '—', '6. Drawing Number', drawing?.documentNo || '— *系统未登记'],
      ['7. Drawing Revision', drawing?.version || '— *系统未登记', '8. Additional Changes', fai.reason || '—'],
      // row 3: fields 9-12
      ['9. MFG Process Ref', this.mfgRef(fai), '10. Organization', company?.nameCn || company?.nameEn || '—'],
      ['11. Supplier Code', customer?.code || '— *系统未登记', '12. PO Number', fai.workOrder?.salesOrder?.orderNo || '—'],
    ];
    this.writeGrid(doc, rows);

    // ═══════════════════════════════════════════════════════════════════════════
    //  从这里开始严格按 AS9102 Rev C Form 1 官方布局
    // ═══════════════════════════════════════════════════════════════════════════

    // Field 13 — Detail / Sub-Assembly / Assembly (R)
    this.ensureSpace(doc, 30);
    const detailY = doc.y;
    doc.rect(MARGIN, detailY, CONTENT_WIDTH, 22).strokeColor(COLORS.border).lineWidth(0.6).stroke();
    doc.fillColor(COLORS.reqField).font(this.font(doc, true)).fontSize(6.5)
      .text('13. Detail / Assembly (R)  零件类型', MARGIN + 6, detailY + 6, { width: 160, lineBreak: false });
    ['Detail', 'Sub-Assembly', 'Assembly'].forEach((opt, i) => {
      const cx = MARGIN + 190 + i * 100;
      const isChecked = (opt === 'Detail');
      // 注：v1 未引入 Part Type 数据源，默认勾选 Detail（机加工件场景）。
      // 后续应从 Product 的 parentId / hasChildren 推断 Detail vs Sub-Assembly vs Assembly。
      doc.save();
      doc.rect(cx, detailY + 7, 10, 10).strokeColor(COLORS.text).lineWidth(0.8).stroke();
      if (isChecked) {
        doc.moveTo(cx + 2, detailY + 7).lineTo(cx + 8, detailY + 13).moveTo(cx + 8, detailY + 7).lineTo(cx + 2, detailY + 13).stroke();
      }
      doc.fillColor(COLORS.text).font(this.font(doc)).fontSize(7.2)
        .text(opt, cx + 14, detailY + 6, { lineBreak: false });
      doc.restore();
    });
    doc.y = detailY + 26;

    // Field 14 — Full FAI / Partial FAI (R) + Baseline + Reason
    this.ensureSpace(doc, 60);
    const faiTypeY = doc.y;
    doc.rect(MARGIN, faiTypeY, CONTENT_WIDTH, 20).strokeColor(COLORS.border).lineWidth(0.6).stroke();
    doc.fillColor(COLORS.reqField).font(this.font(doc, true)).fontSize(6.5)
      .text('14. Full FAI / Partial FAI (R)', MARGIN + 6, faiTypeY + 5, { width: 180, lineBreak: false });
    const isPartial = fai.faiType === 'PARTIAL' || fai.faiType === 'DELTA';
    const faiOpts = [['Full FAI', false], ['Partial FAI', true]];
    faiOpts.forEach(([label, val]) => {
      const idx = val ? 1 : 0;
      const cx = MARGIN + 200 + idx * 110;
      doc.save();
      doc.rect(cx, faiTypeY + 5, 10, 10).strokeColor(COLORS.text).lineWidth(0.8).stroke();
      if (isPartial === val) {
        doc.moveTo(cx + 2, faiTypeY + 5).lineTo(cx + 8, faiTypeY + 11).moveTo(cx + 8, faiTypeY + 5).lineTo(cx + 2, faiTypeY + 11).stroke();
      }
      doc.fillColor(COLORS.text).font(this.font(doc)).fontSize(7.2)
        .text(label as string, cx + 14, faiTypeY + 4, { lineBreak: false });
      doc.restore();
    });
    doc.y = faiTypeY + 22;

    // Field 14 子字段：Baseline Part Number (Partial 时必填)
    this.ensureSpace(doc, 20);
    const baselineY = doc.y;
    doc.rect(MARGIN, baselineY, 160, 18).strokeColor(COLORS.border).lineWidth(0.6).stroke();
    doc.fillColor(COLORS.muted).font(this.font(doc, true)).fontSize(6.3)
      .text('Baseline Part No.', MARGIN + 4, baselineY + 5, { width: 150, lineBreak: false });
    doc.rect(MARGIN + 160, baselineY, CONTENT_WIDTH - 160, 18).strokeColor(COLORS.border).lineWidth(0.6).stroke();
    doc.fillColor(COLORS.text).font(this.font(doc)).fontSize(7)
      .text(fai.previousFaiId || '—', MARGIN + 164, baselineY + 4, { width: CONTENT_WIDTH - 172, lineBreak: false });
    doc.y = baselineY + 20;

    // Field 14 子字段：Reason for FAI
    this.ensureSpace(doc, 22);
    const reasonY = doc.y;
    doc.rect(MARGIN, reasonY, 160, 20).strokeColor(COLORS.border).lineWidth(0.6).stroke();
    doc.fillColor(COLORS.muted).font(this.font(doc, true)).fontSize(6.3)
      .text('Reason for FAI', MARGIN + 4, reasonY + 5, { width: 150, lineBreak: false });
    doc.rect(MARGIN + 160, reasonY, CONTENT_WIDTH - 160, 20).strokeColor(COLORS.border).lineWidth(0.6).stroke();
    doc.fillColor(COLORS.text).font(this.font(doc)).fontSize(7)
      .text(fai.reason || '—', MARGIN + 164, reasonY + 4, { width: CONTENT_WIDTH - 172, height: 14 });
    doc.y = reasonY + 22;

    // Fields 15-18 — BOM Section (仅 Assembly 时必填，v1 先画表头占位)
    this.ensureSpace(doc, 30);
    const bomHeaderY = doc.y;
    doc.rect(MARGIN, bomHeaderY, CONTENT_WIDTH, 18).strokeColor(COLORS.border).lineWidth(0.6).stroke();
    doc.fillColor(COLORS.muted).font(this.font(doc, true)).fontSize(6.3)
      .text('Fields 15-18: BOM Part Number Accountability (assembly only)  装配层级 BOM 清单',
        MARGIN + 4, bomHeaderY + 4, { width: CONTENT_WIDTH - 8, lineBreak: false });
    doc.y = bomHeaderY + 20;
    // BOM 表头：4 列（Part No / Part Name / Part Type / FAIR Identifier）
    const bomWidths = [135, 135, 110, CONTENT_WIDTH - 135 - 135 - 110];
    doc.save();
    let bx = MARGIN;
    ['15. Part Number', '16. Part Name', '17. Part Type', '18. FAIR Identifier'].forEach((h, i) => {
      doc.rect(bx, doc.y, bomWidths[i], 16).fillAndStroke(COLORS.lighter, COLORS.border);
      doc.fillColor(COLORS.reqField).font(this.font(doc, true)).fontSize(6)
        .text(h, bx + 3, doc.y + 3, { width: bomWidths[i] - 6, lineBreak: false });
      bx += bomWidths[i];
    });
    doc.restore();
    doc.y += 16;
    // 空行占位（实际 Assembly 时有动态行，v1 跳过）
    this.ensureSpace(doc, 18);
    doc.rect(MARGIN, doc.y, CONTENT_WIDTH, 16).strokeColor(COLORS.border).lineWidth(0.6).stroke();
    doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(6.5)
      .text('（Detail Part 场景无 BOM / Assembly 时需列出所有 BOM 零件）', MARGIN + 6, doc.y + 4, { lineBreak: false });
    doc.y += 20;

    // Field 19 — FAIR Contains Documented NCR? (R) ○Yes / ○No
    this.ensureSpace(doc, 26);
    const ncrY = doc.y;
    doc.rect(MARGIN, ncrY, CONTENT_WIDTH, 20).strokeColor(COLORS.border).lineWidth(0.6).stroke();
    doc.fillColor(COLORS.reqField).font(this.font(doc, true)).fontSize(6.5)
      .text('19. Does FAIR Contain Documented Nonconformance(s)? (R)  含记录不合格项?', MARGIN + 6, ncrY + 5, { width: 260, lineBreak: false });
    [['Yes', false], ['No', true]].forEach(([label, isNo]) => {
      const idx = isNo ? 1 : 0;
      const cx = MARGIN + 280 + idx * 70;
      doc.save();
      doc.rect(cx, ncrY + 5, 10, 10).strokeColor(COLORS.text).lineWidth(0.8).stroke();
      // v1 默认 No（未关联 NCR 数据）
      const checked = isNo;
      if (checked) {
        doc.moveTo(cx + 2, ncrY + 5).lineTo(cx + 8, ncrY + 11).moveTo(cx + 8, ncrY + 5).lineTo(cx + 2, ncrY + 11).stroke();
      }
      doc.fillColor(COLORS.text).font(this.font(doc)).fontSize(7.2)
        .text(label as string, cx + 14, ncrY + 4, { lineBreak: false });
      doc.restore();
    });
    doc.y = ncrY + 24;

    // ═══════════════════════════════════════════════════════════════════════════
    //  签名区 — Fields 20-25（3 列 × 2 行：姓名 + 日期）
    // ═══════════════════════════════════════════════════════════════════════════
    //  20. Verified By      │ 22. Reviewed/Approved By  │ 24. Customer Approval
    //  ─────────────────────┼─────────────────────────── ┼─────────────────────
    //  21. Date             │ 23. Date                  │ 25. Date
    this.ensureSpace(doc, 80);
    const sigBlockY = doc.y;
    const sigColW = (CONTENT_WIDTH - 12) / 3;
    const sigLabels: Array<[string, string, string | null, string | null]> = [
      ['20. FAIR Verified By (R)', '21. Date (R)', fai.preparedByName, this.formatDateTime(fai.preparedAt)],
      ['22. Reviewed/Approved By (R)', '23. Date (R)', fai.approvedByName, this.formatDateTime(fai.approvedAt)],
      ['24. Customer Approval (CR)', '25. Date (CR)', null, null],
    ];
    sigLabels.forEach(([nameLabel, dateLabel, nameVal, dateVal], i) => {
      const colX = MARGIN + i * (sigColW + 6);
      // 姓名区（上半）
      doc.rect(colX, sigBlockY, sigColW, 24).strokeColor(COLORS.border).lineWidth(0.6).stroke();
      doc.fillColor(COLORS.muted).font(this.font(doc, true)).fontSize(6.2)
        .text(nameLabel, colX + 4, sigBlockY + 2, { width: sigColW - 8, lineBreak: false });
      if (nameVal) {
        doc.fillColor(COLORS.text).font(this.font(doc)).fontSize(7.5)
          .text(nameVal, colX + 4, sigBlockY + 11, { width: sigColW - 8, lineBreak: false });
      } else {
        // 签字线
        doc.moveTo(colX + 4, sigBlockY + 20).lineTo(colX + sigColW - 6, sigBlockY + 20)
          .strokeColor(COLORS.border).lineWidth(0.5).stroke();
      }
      // 日期区（下半）
      doc.rect(colX, sigBlockY + 24, sigColW, 20).strokeColor(COLORS.border).lineWidth(0.6).stroke();
      doc.fillColor(COLORS.muted).font(this.font(doc, true)).fontSize(6.2)
        .text(dateLabel, colX + 4, sigBlockY + 28, { width: sigColW - 8, lineBreak: false });
      if (dateVal) {
        doc.fillColor(COLORS.text).font(this.font(doc)).fontSize(7)
          .text(dateVal, colX + 4, sigBlockY + 36, { width: sigColW - 8, lineBreak: false });
      } else {
        doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(6.2)
          .text('YYYY-MM-DD', colX + 4, sigBlockY + 36, { width: sigColW - 8, lineBreak: false });
      }
    });
    doc.y = sigBlockY + 50;

    // Field 26 — Comments (O) — Rev C 移到签名区之后！
    this.ensureSpace(doc, 34);
    const commentsY = doc.y;
    doc.rect(MARGIN, commentsY, CONTENT_WIDTH, 26).strokeColor(COLORS.border).lineWidth(0.6).stroke();
    doc.fillColor(COLORS.muted).font(this.font(doc, true)).fontSize(6.5)
      .text('26. Comments (O)  备注', MARGIN + 6, commentsY + 5, { width: 140, lineBreak: false });
    doc.fillColor(COLORS.text).font(this.font(doc)).fontSize(7.4)
      .text(fai.remarks || '—', MARGIN + 146, commentsY + 5, { width: CONTENT_WIDTH - 152, height: 18 });
    doc.y = commentsY + 30;

    this.drawPagination(doc, fai.faiNo, 'Form 1', 1, 3);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  Form 2 — Product Accountability
  // ─────────────────────────────────────────────────────────────────────────────

  private drawForm2(doc: any, fai: any, company: CompanyBranding | null): void {
    this.drawFormHeader(doc, company, 'Form 2', 'PRODUCT ACCOUNTABILITY — MATERIALS, SPECIAL PROCESSES & FUNCTIONAL TESTING', fai, { pageIndex: 2, totalPages: 3 });

    // Data fields 1-4 重复出现（官方要求所有 Form 头部重复）
    const headerRows: [string, any, string, any][] = [
      ['1. Part Number', fai.product?.code, '2. Part Name', fai.product?.name],
      ['3. Serial Number', fai.serialNo || '—', '4. FAIR Identifier', fai.faiNo],
    ];
    this.writeGrid(doc, headerRows);

    this.ensureSpace(doc, 24);
    doc.y += 4;

    // 表格：fields 5-13（Rev C 官方 9 列）
    // 列：Material Name | Spec No | Code | Supplier | Cust Approval | CoC No | Func Test Proc (11) | Acceptance Rpt (12) | Comments
    const columns = [
      { header: '5. Material / Process\n材料/过程名称', width: 115 },
      { header: '6. Specification\n规范编号', width: 95 },
      { header: '7. Code\n代码', width: 42 },
      { header: '8. Supplier\n供应商', width: 85 },
      { header: '9. Customer Approval\n客户批准验证', width: 62 },
      { header: '10. CoC / Cert No\n证书编号', width: 80 },
      { header: '11. Func Test Proc\n功能试验程序号', width: 60 },
      { header: '12. Acceptance Rpt\n验收报告号', width: 60 },
      { header: '13. Comments\n备注', width: 38 },
    ];
    const rows = (fai.processes || []).map((p: any) => [
      p.name,
      p.specification,
      '— *系统未登记',
      p.supplierName,
      this.approvalVerification(p.result),
      p.certificateNo,
      p.functionalTestProc || '—',
      p.acceptanceReport || '—',
      p.remarks,
    ]);
    this.writeTable(doc, columns, rows,
      rows.length === 0 ? '⚠ 尚未录入材料/特殊过程记录  请在 FAI 详情页添加后重新生成' : '— 无 Form 2 记录 / No material or special process records',
    );

    doc.y += 8;

    // Footer note — 明确标出系统未登记字段
    this.paragraph(doc, '注：Fields 7/11/12 (Code / Functional Test Proc. / Acceptance Report) 系统暂未登记，以 "—" 标注。' +
      (rows.length === 0 ? ' 建议补充材料批次号和特殊过程审批记录。' : ''));

    this.drawPagination(doc, fai.faiNo, 'Form 2', 2, 3);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  Form 3 — Characteristic Accountability
  // ─────────────────────────────────────────────────────────────────────────────

  private drawForm3(doc: any, fai: any, company: CompanyBranding | null): void {
    this.drawFormHeader(doc, company, 'Form 3', 'CHARACTERISTIC ACCOUNTABILITY, VERIFICATION & COMPATIBILITY EVALUATION', fai, { pageIndex: 3, totalPages: 3 });

    // Data fields 1-4 重复
    const headerRows: [string, any, string, any][] = [
      ['1. Part Number', fai.product?.code, '2. Part Name', fai.product?.name],
      ['3. Serial Number', fai.serialNo || '—', '4. FAIR Identifier', fai.faiNo],
    ];
    this.writeGrid(doc, headerRows);

    this.ensureSpace(doc, 24);
    doc.y += 4;

    // 表格：fields 5-11
    // 列：Char. No. | Ref Location | Char. Desig. | Requirement | Results | Tooling | Nonconformance
    const columns = [
      { header: '5. Char. No.\n特性编号', width: 55 },
      { header: '6. Ref Location\n位置/工序', width: 55 },
      { header: '7. Char. Desig.\n特性分类', width: 55 },
      { header: '8. Requirement\n技术要求', width: 165 },
      { header: '9. Results\n实测值/判定', width: 110 },
      { header: '10. Tooling\n量具', width: 65 },
      { header: '11. NCR No.\n不合格单号', width: 60 },
    ];
    const rows = (fai.characteristics || []).map((c: any) => [
      c.characteristicNo,
      c.operationNo || '—',
      this.categoryLabel(c.category),
      c.requirement,
      this.formatMeasured(c.measuredValues, c.result),
      '— *系统未登记',
      c.result === 'FAILED' ? '— 待关联' : '—',
    ]);
    this.writeTable(doc, columns, rows,
      rows.length === 0 ? '⚠ 尚未录入检验特性  请在 FAI 详情页添加后重新生成' : '— 无 Form 3 记录 / No characteristic records',
    );

    doc.y += 8;

    // Summary stats（附加信息，非 Rev C 官方字段，但有助于审阅）
    const chars = fai.characteristics || [];
    const total = chars.length;
    const passed = chars.filter((c: any) => c.result === 'PASSED').length;
    const failed = chars.filter((c: any) => c.result === 'FAILED').length;
    const pending = chars.filter((c: any) => c.result === 'PENDING').length;
    this.paragraph(
      doc,
      `特性汇总 / Characteristic summary: Total ${total}  |  Passed ${passed}  |  Failed ${failed}  |  Pending ${pending}`,
      { bold: true },
    );

    // ⚠️ Rev C 明确移除了 Form 3 的 signature & date fields（Rev B→C 变更第 11 页），不再画签名区

    this.drawPagination(doc, fai.faiNo, 'Form 3', 3, 3);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  共享工具方法
  // ─────────────────────────────────────────────────────────────────────────────

  private drawFormHeader(
    doc: any,
    company: CompanyBranding | null,
    formLabel: string,
    title: string,
    fai: any,
    sheetInfo?: { pageIndex: number; totalPages: number },
  ): void {
    // 顶部色带
    doc.save();
    doc.rect(0, 0, PAGE_WIDTH, 6).fill(COLORS.navy);

    // LOGO 预留框
    doc.rect(MARGIN, 14, 54, 30).strokeColor(COLORS.border).lineWidth(0.5).stroke();
    if (company?.logo?.data) {
      try {
        doc.image(company.logo.data, MARGIN + 3, 17, { fit: [48, 24], align: 'center', valign: 'center' });
      } catch {
        doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(5.5)
          .text('LOGO', MARGIN + 4, 25, { width: 46, align: 'center', lineBreak: false });
      }
    } else {
      doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(5.5)
        .text('LOGO 预留', MARGIN + 4, 20, { width: 46, align: 'center', lineBreak: false })
        .text('COMPANY LOGO', MARGIN + 4, 28, { width: 46, align: 'center', lineBreak: false });
    }

    // 公司名 + 标题
    const companyX = MARGIN + 62;
    const name = company?.nameCn || company?.nameEn;
    doc.fillColor(COLORS.navy).font(this.font(doc, true)).fontSize(name ? 9.5 : 6.8)
      .text(name || '公司名称预留 / COMPANY NOT CONFIGURED', companyX, 14, { width: 260, height: 13, ellipsis: true, lineBreak: false });
    if (company?.nameEn && company.nameEn !== name) {
      doc.fillColor(COLORS.blue).font(this.font(doc, true)).fontSize(6.5)
        .text(company.nameEn, companyX, 26, { width: 260, height: 9, ellipsis: true, lineBreak: false });
    }
    doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(5.8)
      .text([company?.phone, company?.email].filter(Boolean).join(' · ') || 'Contact reserved', companyX, 36, { width: 260, height: 8, ellipsis: true, lineBreak: false });

    // 右上：Form 标签 + FAIR No. + 状态 + Sheet（官方 Form 1 要求 Sheet ___ of ___ 在页眉）
    const rightColX = PAGE_WIDTH - MARGIN - 180;
    doc.fillColor(COLORS.blue).font(this.font(doc, true)).fontSize(7)
      .text(`AS9102 REV C  •  ${formLabel}`, rightColX, 14, { width: 180, align: 'right', lineBreak: false });
    doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(6.5)
      .text(`FAIR: ${fai.faiNo}`, rightColX, 24, { width: 180, align: 'right', ellipsis: true, lineBreak: false });
    doc.fillColor(this.statusColor(fai.status)).font(this.font(doc, true)).fontSize(6.5)
      .text(this.statusLabel(fai.status), rightColX, 34, { width: 180, align: 'right', lineBreak: false });
    if (sheetInfo) {
      doc.fillColor(COLORS.muted).font(this.font(doc, true)).fontSize(6)
        .text(`Sheet ${sheetInfo.pageIndex} of ${sheetInfo.totalPages}`, rightColX, 44, { width: 180, align: 'right', lineBreak: false });
    }
    doc.restore();

    // 主标题
    doc.y = 50;
    doc.fillColor(COLORS.navy).font(this.font(doc, true)).fontSize(11)
      .text(title.toUpperCase(), MARGIN, doc.y, { width: CONTENT_WIDTH });
    doc.moveTo(MARGIN, doc.y + 18).lineTo(PAGE_WIDTH - MARGIN, doc.y + 18).strokeColor(COLORS.navy).lineWidth(1).stroke();
    doc.y += 26;
  }

  private drawPagination(doc: any, faiNo: string, formLabel: string, pageIndex: number, totalPages: number): void {
    const range = doc.bufferedPageRange();
    doc.switchToPage(range.start + range.count - 1);
    doc.page.margins.bottom = 0;
    const y = 775;
    doc.moveTo(MARGIN, y).lineTo(PAGE_WIDTH - MARGIN, y).strokeColor(COLORS.border).lineWidth(0.4).stroke();
    // 页脚只保留版本信息（Sheet ___ of ___ 已移到页眉右上）
    doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(5.5)
      .text(`AS9102 FAIR (Rev C)  •  ${faiNo}  •  ${formLabel}  •  AeroMachiningOS Generated`, MARGIN, y + 5, { width: CONTENT_WIDTH, ellipsis: true });
  }

  private writeGrid(doc: any, rows: [string, any, string, any][]): void {
    const widths = [115, 150, 115, 150];
    for (const row of rows) {
      const cells = row.map((v, i) => ({ isLabel: i % 2 === 0, value: this.text(v) }));
      const heights = cells.map((c, i) => this.measure(doc, c.value, widths[i] - 8, c.isLabel, 7.2) + 8);
      const height = Math.max(18, ...heights);
      this.ensureSpace(doc, height);
      const y = doc.y;
      let x = MARGIN;
      cells.forEach((cell, i) => {
        doc.rect(x, y, widths[i], height).fillAndStroke(cell.isLabel ? COLORS.lighter : COLORS.white, COLORS.border);
        doc.fillColor(cell.isLabel ? COLORS.reqField : COLORS.text)
          .font(this.font(doc, cell.isLabel)).fontSize(cell.isLabel ? 6.5 : 7.2)
          .text(cell.value, x + 5, y + 4, { width: widths[i] - 10, height: height - 6 });
        x += widths[i];
      });
      doc.y = y + height;
    }
    doc.y += 6;
  }

  private writeTwoCol(doc: any, rows: [string, any][]): void {
    for (const [label, value] of rows) {
      this.ensureSpace(doc, 22);
      const y = doc.y;
      const labelW = 135;
      const valW = CONTENT_WIDTH - labelW;
      doc.rect(MARGIN, y, labelW, 20).fillAndStroke(COLORS.lighter, COLORS.border);
      doc.rect(MARGIN + labelW, y, valW, 20).fillAndStroke(COLORS.white, COLORS.border);
      doc.fillColor(COLORS.reqField).font(this.font(doc, true)).fontSize(6.5)
        .text(label, MARGIN + 5, y + 5, { width: labelW - 10, height: 10 });
      doc.fillColor(COLORS.text).font(this.font(doc)).fontSize(7.2)
        .text(this.text(value), MARGIN + labelW + 5, y + 4, { width: valW - 10, height: 12 });
      doc.y = y + 20;
    }
  }

  private writeTable(doc: any, columns: { header: string; width: number; align?: string }[], rows: any[][], emptyText: string): void {
    if (!rows.length) {
      this.paragraph(doc, emptyText, { muted: true });
      return;
    }
    const totalWidth = columns.reduce((s, c) => s + c.width, 0);
    const scale = CONTENT_WIDTH / totalWidth;
    const widths = columns.map((c) => c.width * scale);

    const drawHeader = () => {
      const headerHeight = Math.max(26, ...columns.map((c, i) => this.measure(doc, c.header, widths[i] - 6, true, 6.2) + 10));
      this.ensureSpace(doc, headerHeight + 10);
      const y = doc.y;
      let x = MARGIN;
      columns.forEach((c, i) => {
        doc.rect(x, y, widths[i], headerHeight).fillAndStroke(COLORS.navy, COLORS.navy);
        doc.fillColor(COLORS.white).font(this.font(doc, true)).fontSize(6.2)
          .text(c.header, x + 3, y + 4, { width: widths[i] - 6, align: (c.align || 'left') as any });
        x += widths[i];
      });
      doc.y = y + headerHeight;
    };

    drawHeader();
    rows.forEach((row, rowIdx) => {
      const values = row.map((v) => this.text(v));
      const heights = values.map((v, i) => this.measure(doc, v, widths[i] - 6, false, 7) + 8);
      const height = Math.max(18, ...heights);
      if (doc.y + height > PAGE_BOTTOM) {
        doc.addPage();
        drawHeader();
      }
      const y = doc.y;
      let x = MARGIN;
      values.forEach((value, i) => {
        doc.rect(x, y, widths[i], height).fillAndStroke(rowIdx % 2 ? COLORS.lighter : COLORS.white, COLORS.border);
        doc.fillColor(COLORS.text).font(this.font(doc)).fontSize(7)
          .text(value, x + 3, y + 4, { width: widths[i] - 6 });
        x += widths[i];
      });
      doc.y = y + height;
    });
    doc.y += 6;
  }

  /**
   * 签名块：统一内部 y 偏移，保证三个框的签字线绝对水平对齐。
   * 坐标系（参数 y = blockTop）：
   *   label       → blockTop + 0
   *   name        → blockTop + 10（有值才写）
   *   签字线      → blockTop + 22  ← 固定位置，对齐基准
   *   date/占位   → blockTop + 26
   * 整个 block 高 30pt。保存/恢复 doc 状态防止内部 text 污染外部 doc.y。
   */
  private drawSignatureBox(
    doc: any,
    x: number,
    blockTop: number,
    width: number,
    label: string,
    placeholder: string,
    name: string | null,
    date: string | null,
  ): void {
    doc.save();
    // Label（粗体灰字，最顶端）
    doc.fillColor(COLORS.muted).font(this.font(doc, true)).fontSize(6.5)
      .text(label, x + 4, blockTop + 0, { width: width - 8, lineBreak: false });
    // 签字线（固定 y = blockTop + 22，三个框都用这个绝对坐标）
    doc.moveTo(x + 4, blockTop + 22).lineTo(x + width - 6, blockTop + 22)
      .strokeColor(COLORS.text).lineWidth(0.6).stroke();
    // 签字人名字（有值才写，位于 label 和签字线之间）
    if (name) {
      doc.fillColor(COLORS.text).font(this.font(doc)).fontSize(7.5)
        .text(name, x + 4, blockTop + 10, { width: width - 8, lineBreak: false });
    }
    // 日期或占位（签字线下方）
    const dateText = date || `${placeholder} / Date`;
    doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(6.2)
      .text(dateText, x + 4, blockTop + 26, { width: width - 8, lineBreak: false });
    doc.restore();
  }

  private paragraph(doc: any, value: any, opts: { muted?: boolean; bold?: boolean } = {}): void {
    const text = this.text(value);
    const height = this.measure(doc, text, CONTENT_WIDTH, opts.bold, 7.5) + 6;
    this.ensureSpace(doc, height);
    doc.fillColor(opts.muted ? COLORS.muted : COLORS.text)
      .font(this.font(doc, opts.bold)).fontSize(7.5)
      .text(text, MARGIN, doc.y, { width: CONTENT_WIDTH });
    doc.y += 4;
  }

  private ensureSpace(doc: any, height: number): void {
    if (doc.y + height > PAGE_BOTTOM) {
      doc.addPage();
    }
  }

  private collectBuffer(doc: any): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc.end();
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  文本格式化小工具
  // ─────────────────────────────────────────────────────────────────────────────

  private text(value: any): string {
    if (value === null || value === undefined || value === '') return '—';
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (typeof value === 'object') {
      try { return JSON.stringify(value); } catch { return String(value); }
    }
    return String(value);
  }

  private measure(doc: any, value: string, width: number, bold = false, size = 7): number {
    doc.font(this.font(doc, bold)).fontSize(size);
    return doc.heightOfString(value || '—', { width: Math.max(width, 10) });
  }

  private formatDateTime(value: any): string {
    if (!value) return null as any;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null as any;
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }

  private mfgRef(fai: any): string {
    const wo = fai.workOrder?.workOrderNo;
    const po = fai.workOrder?.productionOrder?.orderNo;
    const lot = fai.lotNo;
    return [wo, po, lot].filter(Boolean).join(' / ') || '—';
  }

  private approvalVerification(result: string): string {
    if (!result || result === 'PENDING') return 'NA';
    return result === 'PASSED' ? 'Yes' : 'No';
  }

  private categoryLabel(category: string): string {
    const map: Record<string, string> = {
      CRITICAL: 'CI',
      KEY: 'KC',
      GENERAL: '—',
    };
    return map[category] || category || '—';
  }

  private formatMeasured(measuredValues: string | null | undefined, result: string): string {
    if (measuredValues && measuredValues.trim()) {
      try {
        const parsed = JSON.parse(measuredValues);
        if (Array.isArray(parsed)) return `${parsed.join(', ')} (${result || '—'})`;
      } catch {
        // 不是 JSON，直接当纯文本
      }
      return `${measuredValues} (${result || '—'})`;
    }
    return result || '—';
  }

  private statusColor(status: string): string {
    if (status === 'APPROVED') return COLORS.blue;
    if (status === 'SUBMITTED') return '#2E86C1';
    if (status === 'REJECTED') return COLORS.warning;
    return COLORS.muted;
  }

  private statusLabel(status: string): string {
    const map: Record<string, string> = {
      DRAFT: 'DRAFT / 草稿',
      SUBMITTED: 'SUBMITTED / 已提交',
      APPROVED: 'APPROVED / 已批准',
      REJECTED: 'REJECTED / 已驳回',
    };
    return map[status] || status;
  }
}
