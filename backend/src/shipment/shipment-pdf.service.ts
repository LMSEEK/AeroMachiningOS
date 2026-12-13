import { Injectable, Logger } from '@nestjs/common';
import { existsSync, readFileSync } from 'fs';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { createRequire } from 'module';

export const SHIPMENT_DOC_TYPES = [
  'COC',
  'INSPECTION_REPORT',
  'FAI_REPORT',
  'MATERIAL_CERT',
  'NCR',
  'DELIVERY_NOTE',
  'PACKING_LIST',
] as const;

export type ShipmentDocType = (typeof SHIPMENT_DOC_TYPES)[number];

export interface ShipmentPdfContext {
  shipment: any;
  inspections: any[];
  ncrs: any[];
  faiReports: any[];
  materialCertificates: any[];
  items?: any[];
}

export interface PdfImageAsset {
  data: Buffer;
  mimeType: string;
}

export interface CompanyBranding {
  nameCn?: string | null;
  nameEn?: string | null;
  addressCn?: string | null;
  addressEn?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  logo?: PdfImageAsset | null;
  stamp?: PdfImageAsset | null;
  stampEnabled?: boolean;
  stampLabel?: string | null;
}

export interface ShipmentPdfOptions {
  docNo?: string;
  issuedBy?: string;
  remarks?: string;
  issuedAt?: Date | string;
  company?: CompanyBranding | null;
  verification?: {
    verificationNo: string;
    verifyUrl: string;
  } | null;
  /** 仅明确请求且已放行、印章启用并存在时才实际绘制。 */
  stamp?: boolean;
}

export interface GeneratedShipmentPdf {
  buffer: Buffer;
  fileName: string;
  docNo: string;
  stampApplied: boolean;
}

interface Column {
  header: string;
  width: number;
  align?: 'left' | 'center' | 'right';
}

interface DocMeta {
  titleCn: string;
  titleEn: string;
  short: string;
}

interface FontAsset {
  path: string;
  postscriptName?: string;
}

const PAGE_WIDTH = 595.28;
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const PAGE_BOTTOM = 786;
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
};

const DOC_META: Record<ShipmentDocType, DocMeta> = {
  COC: { titleCn: '产品合格证明', titleEn: 'CERTIFICATE OF CONFORMITY', short: 'CoC' },
  INSPECTION_REPORT: { titleCn: '检验报告', titleEn: 'INSPECTION REPORT', short: 'Inspection' },
  FAI_REPORT: { titleCn: '首件检验报告', titleEn: 'FIRST ARTICLE INSPECTION REPORT', short: 'FAI' },
  MATERIAL_CERT: { titleCn: '材料合格证明', titleEn: 'MATERIAL CERTIFICATE', short: 'Material' },
  NCR: { titleCn: '不合格品处置记录', titleEn: 'NONCONFORMANCE & DISPOSITION RECORD', short: 'NCR' },
  DELIVERY_NOTE: { titleCn: '送货单', titleEn: 'DELIVERY NOTE', short: 'DeliveryNote' },
  PACKING_LIST: { titleCn: '装箱单', titleEn: 'PACKING LIST', short: 'PackingList' },
};

@Injectable()
export class ShipmentPdfService {
  private readonly logger = new Logger(ShipmentPdfService.name);
  private readonly cjkFont: FontAsset | null;
  private readonly boldCjkFont: FontAsset | null;

  constructor() {
    this.cjkFont = this.loadFont([
      process.env.PDF_CJK_FONT_PATH,
      'C:/Windows/Fonts/simhei.ttf',
      'C:/Windows/Fonts/msyh.ttc',
      'C:/Windows/Fonts/simsun.ttc',
      '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
      '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc',
      '/usr/share/fonts/noto/NotoSansCJK-Regular.ttc',
      '/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc',
      '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',
    ]);
    this.boldCjkFont = this.loadFont([
      process.env.PDF_CJK_BOLD_FONT_PATH,
      'C:/Windows/Fonts/msyhbd.ttc',
      'C:/Windows/Fonts/simhei.ttf',
      '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
      this.cjkFont?.path,
    ]);

    if (!this.cjkFont && !process.env.JEST_WORKER_ID) {
      this.logger.warn('未找到 CJK 字体，PDF 中文可能缺字；请配置 PDF_CJK_FONT_PATH。');
    }
  }

  private loadFont(candidates: (string | null | undefined)[]): FontAsset | null {
    // Jest 将 pdfkit 映射到轻量 mock；字体探测使用独立 ESM fontkit，不应进入单测运行时。
    if (process.env.JEST_WORKER_ID) return null;
    const path = candidates.find((candidate) => candidate && existsSync(candidate));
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
      this.logger.warn(`字体不支持 PDF 子集嵌入，已跳过：${path}`);
    } catch (error) {
      this.logger.warn(`字体读取失败，已跳过 ${path}: ${(error as Error).message}`);
    }
    return null;
  }

  isSupported(docType: string): docType is ShipmentDocType {
    return SHIPMENT_DOC_TYPES.includes(docType as ShipmentDocType);
  }

  defaultDocNo(type: ShipmentDocType, shipment: any): string {
    if (type === 'COC') return shipment.cocNo || `${shipment.shipmentNo}-COC`;
    if (type === 'DELIVERY_NOTE') return `${shipment.shipmentNo}-DN`;
    if (type === 'PACKING_LIST') return `${shipment.shipmentNo}-PL`;
    return `${shipment.shipmentNo}-${DOC_META[type].short.toUpperCase()}`;
  }

  fileName(type: ShipmentDocType, shipmentNo: string, docNo: string): string {
    const safe = (value: string) =>
      String(value || '')
        .normalize('NFKD')
        .replace(/[^a-zA-Z0-9._-]+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '') || 'document';
    return `${safe(shipmentNo)}_${DOC_META[type].short}_${safe(docNo)}.pdf`;
  }

  async generate(
    type: ShipmentDocType,
    input: ShipmentPdfContext,
    options: ShipmentPdfOptions = {},
  ): Promise<GeneratedShipmentPdf> {
    const shipment = input.shipment;
    const docNo = options.docNo || this.defaultDocNo(type, shipment);
    const doc = this.createDocument();
    const meta = DOC_META[type];
    const released = shipment.releaseStatus === 'RELEASED';
    const issuedBy = options.issuedBy || shipment.authorizedRep || shipment.releasedBy || '—';
    const issuedAt = options.issuedAt || shipment.releasedAt || new Date();

    doc.__verification = options.verification || null;
    doc.__stamp = released && options.stamp === true
      && options.company?.stampEnabled === true
      && options.company?.stamp?.data
      ? { data: options.company.stamp.data, label: options.company.stampLabel }
      : null;
    doc.__stampDrawn = false;

    this.drawMainHeader(doc, meta, docNo, shipment, released, options.company || null);
    this.writeInfoGrid(doc, [
      ['发货单号 / Shipment', shipment.shipmentNo, '单据编号 / Doc. No.', docNo],
      ['销售订单 / SO', shipment.salesOrder?.orderNo, '客户 PO / Customer PO', shipment.salesOrder?.customerPoNo],
      ['客户 / Customer', shipment.salesOrder?.customer?.name, '产品版本 / Revision', this.revision(shipment)],
      ['签发日期 / Issue Date', this.formatDate(issuedAt), '文件状态 / Status', released ? '已放行 / RELEASED' : '草稿 / DRAFT'],
    ]);

    const ctx = this.filterContext(type, input, options.docNo);
    switch (type) {
      case 'COC':
        this.renderCoc(doc, ctx, issuedBy, options.remarks);
        break;
      case 'DELIVERY_NOTE':
        this.renderDeliveryNote(doc, ctx, issuedBy);
        break;
      case 'PACKING_LIST':
        this.renderPackingList(doc, ctx, issuedBy);
        break;
      case 'INSPECTION_REPORT':
        this.renderInspections(doc, ctx.inspections);
        break;
      case 'FAI_REPORT':
        this.renderFaiReports(doc, ctx.faiReports);
        break;
      case 'MATERIAL_CERT':
        this.renderMaterialCertificates(doc, ctx.materialCertificates);
        break;
      case 'NCR':
        this.renderNcrs(doc, ctx.ncrs);
        break;
    }

    await this.drawFooter(doc, shipment.shipmentNo, docNo);
    const buffer = await this.collectBuffer(doc);
    return {
      buffer,
      docNo,
      fileName: this.fileName(type, shipment.shipmentNo, docNo),
      stampApplied: Boolean(doc.__stampDrawn),
    };
  }

  private filterContext(
    type: ShipmentDocType,
    input: ShipmentPdfContext,
    docNo?: string,
  ): ShipmentPdfContext {
    const filter = (rows: any[], key: string) =>
      docNo && ['INSPECTION_REPORT', 'FAI_REPORT', 'MATERIAL_CERT', 'NCR'].includes(type)
        ? rows.filter((row) => row[key] === docNo)
        : rows;
    return {
      ...input,
      inspections: filter(input.inspections || [], 'inspectionNo'),
      faiReports: filter(input.faiReports || [], 'faiNo'),
      materialCertificates: filter(input.materialCertificates || [], 'certNo'),
      ncrs: filter(input.ncrs || [], 'ncrNo'),
      items: input.items || input.shipment?.items || [],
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

  private font(doc: any, bold = false): string {
    return this.cjkFont ? (bold ? 'CJK-BOLD' : 'CJK') : bold ? 'Helvetica-Bold' : 'Helvetica';
  }

  private drawMainHeader(
    doc: any,
    meta: DocMeta,
    docNo: string,
    shipment: any,
    released: boolean,
    company: CompanyBranding | null,
  ): void {
    doc.save();
    doc.rect(0, 0, PAGE_WIDTH, 8).fill(COLORS.navy);

    // 固定品牌区：未上传 LOGO 时保留真实预留框，不使用外部图片或虚构标志。
    doc.rect(MARGIN, 17, 62, 34).strokeColor(COLORS.border).lineWidth(0.5).stroke();
    if (company?.logo?.data) {
      try {
        doc.image(company.logo.data, MARGIN + 3, 20, {
          fit: [56, 28],
          align: 'center',
          valign: 'center',
        });
      } catch {
        this.drawLogoPlaceholder(doc);
      }
    } else {
      this.drawLogoPlaceholder(doc);
    }

    const companyX = MARGIN + 70;
    const companyWidth = 270;
    const name = company?.nameCn || company?.nameEn;
    doc.fillColor(COLORS.navy).font(this.font(doc, true)).fontSize(name ? 10.5 : 7.2)
      .text(name || '公司名称预留 / COMPANY NOT CONFIGURED', companyX, 17, {
        width: companyWidth,
        height: 15,
        ellipsis: true,
        lineBreak: false,
      });
    if (company?.nameEn && company.nameEn !== name) {
      doc.fillColor(COLORS.blue).font(this.font(doc, true)).fontSize(7.2)
        .text(company.nameEn, companyX, 31, { width: companyWidth, height: 10, ellipsis: true, lineBreak: false });
    }
    const contactLine = [company?.phone, company?.email, company?.website].filter(Boolean).join('  ·  ');
    const addressLine = [company?.addressCn, company?.addressEn].filter(Boolean).join(' / ');
    doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(6.1)
      .text(addressLine || '地址预留 / Address reserved', companyX, 42, {
        width: companyWidth, height: 9, ellipsis: true, lineBreak: false,
      })
      .text(contactLine || '电话 · 邮箱 · 网站预留 / Contact reserved', companyX, 51, {
        width: companyWidth, height: 9, ellipsis: true, lineBreak: false,
      });

    doc.fillColor(released ? COLORS.blue : COLORS.warning).font(this.font(doc, true)).fontSize(7.2)
      .text(released ? '受控交付文件 / CONTROLLED RECORD' : '草稿 / DRAFT — 未正式放行', 365, 18, {
        width: 190,
        align: 'right',
        lineBreak: false,
      });
    doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(7)
      .text(`文件编号：${docNo}`, 345, 32, { width: 210, align: 'right', ellipsis: true, lineBreak: false })
      .text(`发货单：${shipment.shipmentNo}`, 345, 43, { width: 210, align: 'right', lineBreak: false })
      .text('版本 / Rev. 0', 345, 54, { width: 210, align: 'right', lineBreak: false });

    doc.fillColor(COLORS.navy).font(this.font(doc, true)).fontSize(18)
      .text(meta.titleCn, MARGIN, 66, { width: 350, lineBreak: false });
    doc.font(this.font(doc, true)).fontSize(8).fillColor(COLORS.blue)
      .text(meta.titleEn, MARGIN, 87, { width: 420, lineBreak: false });
    doc.moveTo(MARGIN, 101).lineTo(PAGE_WIDTH - MARGIN, 101).lineWidth(1.2).strokeColor(COLORS.navy).stroke();
    doc.y = 112;
  }

  private drawLogoPlaceholder(doc: any): void {
    doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(5.8)
      .text('LOGO 预留', MARGIN + 4, 29, { width: 54, align: 'center', lineBreak: false })
      .text('COMPANY LOGO', MARGIN + 4, 37, { width: 54, align: 'center', lineBreak: false });
  }

  private drawContinuationHeader(doc: any, title: string): void {
    doc.fillColor(COLORS.navy).font(this.font(doc, true)).fontSize(8)
      .text(title, MARGIN, 28, { width: CONTENT_WIDTH });
    doc.moveTo(MARGIN, 42).lineTo(PAGE_WIDTH - MARGIN, 42).strokeColor(COLORS.border).lineWidth(0.5).stroke();
    doc.y = 52;
  }

  private ensureSpace(doc: any, height: number, continuationTitle = '交付质量文件 / DELIVERY RECORD'): void {
    if (doc.y + height > PAGE_BOTTOM) {
      doc.addPage();
      this.drawContinuationHeader(doc, continuationTitle);
    }
  }

  private section(doc: any, titleCn: string, titleEn: string): void {
    this.ensureSpace(doc, 28);
    const y = doc.y;
    doc.rect(MARGIN, y, CONTENT_WIDTH, 19).fill(COLORS.light);
    doc.rect(MARGIN, y, 3, 19).fill(COLORS.blue);
    doc.fillColor(COLORS.navy).font(this.font(doc, true)).fontSize(9)
      .text(`${titleCn}  /  ${titleEn}`, MARGIN + 9, y + 5, { width: CONTENT_WIDTH - 16 });
    doc.y = y + 25;
  }

  private writeInfoGrid(doc: any, rows: [string, any, string, any][]): void {
    const widths = [105, 152.64, 105, 152.64];
    for (const row of rows) {
      const values = row.map((value, index) => this.text(value, index % 2 === 1));
      const heights = values.map((value, index) => this.measure(doc, value, widths[index] - 10, index % 2 === 0));
      const height = Math.max(20, ...heights.map((value) => value + 8));
      this.ensureSpace(doc, height);
      const y = doc.y;
      let x = MARGIN;
      for (let i = 0; i < 4; i += 1) {
        const isLabel = i % 2 === 0;
        doc.rect(x, y, widths[i], height).fillAndStroke(isLabel ? COLORS.lighter : COLORS.white, COLORS.border);
        doc.fillColor(isLabel ? COLORS.muted : COLORS.text)
          .font(this.font(doc, isLabel)).fontSize(isLabel ? 6.8 : 7.6)
          .text(values[i], x + 5, y + 5, { width: widths[i] - 10 });
        x += widths[i];
      }
      doc.y = y + height;
    }
    doc.y += 7;
  }

  private writeTable(doc: any, columns: Column[], rows: any[][], emptyText = '无记录 / No records'): void {
    if (!rows.length) {
      this.paragraph(doc, emptyText, { muted: true, size: 8 });
      return;
    }
    const totalWidth = columns.reduce((sum, column) => sum + column.width, 0);
    const scale = CONTENT_WIDTH / totalWidth;
    const widths = columns.map((column) => column.width * scale);
    const drawHeader = () => {
      const headerHeight = Math.max(
        26,
        ...columns.map((column, index) => this.measure(doc, column.header, widths[index] - 8, true, 6.8) + 10),
      );
      this.ensureSpace(doc, headerHeight + 12);
      const y = doc.y;
      let x = MARGIN;
      columns.forEach((column, index) => {
        doc.rect(x, y, widths[index], headerHeight).fillAndStroke(COLORS.blue, COLORS.white);
        doc.fillColor(COLORS.white).font(this.font(doc, true)).fontSize(6.8)
          .text(column.header, x + 4, y + 5, { width: widths[index] - 8, align: column.align || 'left' });
        x += widths[index];
      });
      doc.y = y + headerHeight;
    };

    drawHeader();
    rows.forEach((row, rowIndex) => {
      const values = row.map((value) => this.text(value, true));
      const heights = values.map((value, index) => this.measure(doc, value, widths[index] - 8, false, 7));
      const height = Math.max(19, ...heights.map((value) => value + 8));
      if (doc.y + height > PAGE_BOTTOM) {
        doc.addPage();
        this.drawContinuationHeader(doc, '交付明细 / DELIVERY DETAILS');
        drawHeader();
      }
      const y = doc.y;
      let x = MARGIN;
      values.forEach((value, index) => {
        doc.rect(x, y, widths[index], height).fillAndStroke(rowIndex % 2 ? COLORS.lighter : COLORS.white, COLORS.border);
        doc.fillColor(COLORS.text).font(this.font(doc)).fontSize(7)
          .text(value, x + 4, y + 4, {
            width: widths[index] - 8,
            align: columns[index].align || 'left',
          });
        x += widths[index];
      });
      doc.y = y + height;
    });
    doc.y += 8;
  }

  private paragraph(doc: any, value: any, options: { size?: number; muted?: boolean; bold?: boolean } = {}): void {
    const text = this.text(value, true);
    const size = options.size || 8.5;
    const height = this.measure(doc, text, CONTENT_WIDTH, options.bold, size) + 8;
    this.ensureSpace(doc, height);
    doc.fillColor(options.muted ? COLORS.muted : COLORS.text)
      .font(this.font(doc, options.bold)).fontSize(size)
      .text(text, MARGIN, doc.y, { width: CONTENT_WIDTH });
    doc.y += 6;
  }

  private signatures(doc: any, roles: string[]): void {
    const willDrawStamp = Boolean(doc.__stamp && !doc.__stampDrawn);
    this.ensureSpace(doc, willDrawStamp ? 144 : 78);
    doc.y += 8;
    const width = CONTENT_WIDTH / roles.length;
    const roleY = doc.y;
    const lineY = roleY + 20;
    roles.forEach((role, index) => {
      const x = MARGIN + index * width;
      doc.fillColor(COLORS.muted).font(this.font(doc, true)).fontSize(7.3)
        .text(role, x, roleY, { width: width - 12, lineBreak: false });
      doc.moveTo(x + 4, lineY + 9).lineTo(x + width - 12, lineY + 9).strokeColor(COLORS.border).lineWidth(0.6).stroke();
      doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(6.8)
        .text('签字 / Signature          日期 / Date', x + 4, lineY + 15, { width: width - 14, lineBreak: false });
    });

    if (doc.__stamp && !doc.__stampDrawn) {
      const stampSize = 70;
      const stampX = MARGIN + (roles.length - 1) * width + width - stampSize - 12;
      const stampY = lineY + 28;
      doc.save();
      doc.opacity(0.86);
      doc.image(doc.__stamp.data, stampX, stampY, { fit: [stampSize, stampSize], align: 'center', valign: 'center' });
      doc.restore();
      if (doc.__stamp.label) {
        doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(5.8)
          .text(doc.__stamp.label, stampX - 20, stampY + stampSize + 3, {
            width: stampSize + 40,
            align: 'center',
            ellipsis: true,
            lineBreak: false,
          });
      }
      doc.__stampDrawn = true;
      doc.y = lineY + 116;
    } else {
      doc.y = lineY + 35;
    }
  }

  private renderCoc(doc: any, ctx: ShipmentPdfContext, issuedBy: string, remarks?: string): void {
    const shipment = ctx.shipment;
    this.section(doc, '符合性声明', 'DECLARATION OF CONFORMITY');
    this.paragraph(
      doc,
      '兹证明下列产品已按采购订单、适用图纸/规范及本公司检验规程完成制造与检验，所附质量记录表明其满足规定的验收要求。本证明仅覆盖本发货单列明的产品、批次/序列号及实际引用的证据；未列明的特殊过程、客户批准或认证范围不在本证明的声明范围内。',
      { size: 8.5 },
    );
    this.paragraph(
      doc,
      'We certify that the products listed below have been manufactured and inspected in accordance with the purchase order, applicable drawing/specification and inspection instructions. This certificate covers only the listed products, lots/serial numbers and referenced objective evidence.',
      { size: 7.3, muted: true },
    );

    this.section(doc, '交付产品追溯', 'PRODUCT & TRACEABILITY');
    this.writeTable(
      doc,
      [
        { header: '序号\nLine', width: 32 },
        { header: '件号 / 名称\nPart No. / Description', width: 120 },
        { header: '版本\nRev.', width: 42 },
        { header: '工单号\nWork Order', width: 82 },
        { header: '批次号\nLot No.', width: 78 },
        { header: '序列号\nSerial No.', width: 82 },
        { header: '数量\nQty', width: 45, align: 'right' },
      ],
      (ctx.items || []).map((item, index) => [
        index + 1,
        this.productLabel(item),
        this.revision(shipment, item),
        item.workOrder?.workOrderNo,
        item.lotNo,
        item.serialNo,
        this.number(item.quantity),
      ]),
      '无发货明细 / No shipment lines',
    );

    this.section(doc, '随附客观证据索引', 'OBJECTIVE EVIDENCE INDEX');
    this.writeInfoGrid(doc, [
      ['检验报告 / Inspections', `${ctx.inspections.length} 份`, '首件报告 / FAI', `${ctx.faiReports.length} 份`],
      ['材料证书 / Material Certs', `${ctx.materialCertificates.length} 份`, '已关闭 NCR / Closed NCR', `${ctx.ncrs.filter((n) => n.status === 'CLOSED').length} 份`],
      ['授权放行代表 / Authorized By', issuedBy, '放行日期 / Released At', this.formatDateTime(shipment.releasedAt)],
    ]);
    const refs = [
      ...ctx.inspections.map((row) => row.inspectionNo),
      ...ctx.faiReports.map((row) => row.faiNo),
      ...ctx.materialCertificates.map((row) => row.certNo),
      ...ctx.ncrs.filter((row) => row.status === 'CLOSED').map((row) => row.ncrNo),
    ].filter(Boolean);
    if (refs.length) this.paragraph(doc, `证据编号 / Evidence references: ${refs.join(' · ')}`, { size: 7.2, muted: true });
    if (remarks || shipment.releaseRemarks) {
      this.paragraph(doc, `放行说明 / Release remarks: ${remarks || shipment.releaseRemarks}`, { size: 8 });
    }
    this.signatures(doc, ['授权放行代表 / Authorized Release', '质量负责人 / Quality Review', '客户核验 / Customer Verification']);
  }

  private renderDeliveryNote(doc: any, ctx: ShipmentPdfContext, issuedBy: string): void {
    const shipment = ctx.shipment;
    const order = shipment.salesOrder || {};
    const customer = order.customer || {};
    this.section(doc, '收货与运输信息', 'CONSIGNEE & TRANSPORT');
    this.writeInfoGrid(doc, [
      ['收货客户 / Customer', customer.name, '客户联系人 / Contact', customer.contactName],
      ['联系电话 / Phone', customer.phone, '承运商 / Carrier', shipment.carrier],
      ['物流/运单号 / Tracking', shipment.logisticsNo || shipment.trackingNo, '要求交期 / Required Date', this.formatDate(order.requiredDate || order.deliveryDate)],
    ]);
    this.paragraph(doc, `收货地址 / Delivery address: ${order.deliveryAddress || customer.address || '—'}`);

    this.section(doc, '送货明细', 'DELIVERY LINES');
    this.writeTable(
      doc,
      [
        { header: '序号\nLine', width: 30 },
        { header: '箱号\nPackage', width: 48 },
        { header: '件号 / 名称\nPart No. / Description', width: 125 },
        { header: '版本\nRev.', width: 38 },
        { header: '工单 / 批次\nWO / Lot', width: 100 },
        { header: '序列号\nSerial No.', width: 80 },
        { header: '数量\nQty', width: 42, align: 'right' },
        { header: '备注\nRemarks', width: 65 },
      ],
      (ctx.items || []).map((item, index) => [
        index + 1,
        item.packageNo,
        this.productLabel(item),
        this.revision(shipment, item),
        `${item.workOrder?.workOrderNo || '—'}\n${item.lotNo || '—'}`,
        item.serialNo,
        `${this.number(item.quantity)} PCS`,
        item.remarks,
      ]),
      '无送货明细 / No delivery lines',
    );
    this.paragraph(doc, `合计数量 / Total quantity: ${this.totalQuantity(ctx.items)} PCS    包装件数 / Packages: ${shipment.packageCount ?? '—'}`);
    if (shipment.shippingMarks) this.paragraph(doc, `唛头 / Shipping marks: ${shipment.shippingMarks}`);
    if (shipment.remarks) this.paragraph(doc, `送货备注 / Delivery remarks: ${shipment.remarks}`);
    this.signatures(doc, ['发货人 / Delivered By', '承运商 / Carrier', '收货人签收 / Received By']);
    this.paragraph(doc, '签收时请核对箱数、包装状态、件号、版本、批次/序列号及随货文件；异常应在签收单上注明。', { size: 7, muted: true });
  }

  private renderPackingList(doc: any, ctx: ShipmentPdfContext, issuedBy: string): void {
    const shipment = ctx.shipment;
    this.section(doc, '包装汇总', 'PACKAGING SUMMARY');
    this.writeInfoGrid(doc, [
      ['包装件数 / Package Count', shipment.packageCount, '已分配箱号 / Marked Packages', this.packageNames(ctx.items).length],
      ['净重 / Net Weight', shipment.netWeight != null ? `${this.number(shipment.netWeight, 3)} kg` : null, '毛重 / Gross Weight', shipment.grossWeight != null ? `${this.number(shipment.grossWeight, 3)} kg` : null],
      ['包装尺寸 / Dimensions', shipment.packageDimensions, '唛头 / Shipping Marks', shipment.shippingMarks],
    ]);

    this.section(doc, '装箱明细（按箱号分组）', 'PACKING DETAILS BY PACKAGE');
    const grouped = new Map<string, any[]>();
    for (const item of ctx.items || []) {
      const packageNo = item.packageNo || '未分配 / UNASSIGNED';
      grouped.set(packageNo, [...(grouped.get(packageNo) || []), item]);
    }
    const rows: any[][] = [];
    for (const [packageNo, items] of grouped.entries()) {
      items.forEach((item, index) => {
        rows.push([
          index === 0 ? packageNo : '',
          item.workOrder?.workOrderNo,
          this.productLabel(item),
          item.lotNo,
          item.serialNo,
          this.number(item.quantity),
          index === 0 ? this.packageWeight(shipment, packageNo, grouped.size) : '',
        ]);
      });
      rows.push([
        '',
        '',
        `本箱合计 / Package total: ${packageNo}`,
        '',
        '',
        `${items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)} PCS`,
        '',
      ]);
    }
    this.writeTable(
      doc,
      [
        { header: '箱号\nPackage', width: 65 },
        { header: '工单号\nWork Order', width: 80 },
        { header: '件号 / 名称\nPart / Description', width: 125 },
        { header: '批次号\nLot', width: 75 },
        { header: '序列号\nSerial No.', width: 75 },
        { header: '数量\nQty', width: 45, align: 'right' },
        { header: '重量/尺寸\nWeight / Dim.', width: 65 },
      ],
      rows,
      '无装箱明细 / No packing lines',
    );
    this.paragraph(doc, `整批净重 / Net: ${this.number(shipment.netWeight, 3)} kg    整批毛重 / Gross: ${this.number(shipment.grossWeight, 3)} kg    总数量 / Total: ${this.totalQuantity(ctx.items)} PCS`);
    this.paragraph(doc, '注：单箱重量和尺寸未逐箱登记时，以本单“包装汇总”的整批数据为准；“未分配”表示明细尚未指定箱号。', { size: 7, muted: true });
    this.signatures(doc, ['包装员 / Packed By', '复核 / Checked By', '承运/收货确认 / Carrier or Receiver']);
  }

  private renderInspections(doc: any, inspections: any[]): void {
    if (!inspections.length) {
      this.section(doc, '检验记录', 'INSPECTION RECORDS');
      this.paragraph(doc, '未找到与所选编号匹配的检验记录。 / No matching inspection record.', { muted: true });
      return;
    }
    inspections.forEach((inspection, index) => {
      if (index > 0) {
        this.ensureSpace(doc, 80);
        doc.y += 10;
      }
      this.section(doc, `检验报告 ${inspection.inspectionNo}`, 'INSPECTION REPORT');
      this.writeInfoGrid(doc, [
        ['工单号 / Work Order', inspection.workOrder?.workOrderNo, '工序 / Operation', inspection.operationNo],
        ['检验类型 / Type', inspection.inspectionType, '检验结论 / Result', inspection.result],
        ['检验员 / Inspector', inspection.inspectorName || inspection.inspector, '检验日期 / Inspected At', this.formatDateTime(inspection.inspectedAt || inspection.createdAt)],
      ]);
      if (inspection.remarks) this.paragraph(doc, `检验备注 / Remarks: ${inspection.remarks}`, { size: 8 });
      this.writeTable(
        doc,
        [
          { header: '特性编号\nChar. No.', width: 55 },
          { header: '特性 / 要求\nCharacteristic / Requirement', width: 120 },
          { header: '下限\nLSL', width: 43 },
          { header: '上限\nUSL', width: 43 },
          { header: '实测值\nMeasured', width: 95 },
          { header: '量具\nGauge', width: 70 },
          { header: '结果\nResult', width: 45 },
        ],
        (inspection.characteristicResults || []).map((result: any) => [
          result.characteristicNo,
          `${result.name || '—'}\n${result.requirement || ''}`,
          result.lowerLimit,
          result.upperLimit,
          this.formatMeasuredValues(result),
          result.gaugeNo || result.gaugeName,
          result.result,
        ]),
        '该检验单未登记特性结果 / No characteristic results',
      );
      if (inspection.defects?.length) {
        this.section(doc, '缺陷记录', 'DEFECTS');
        this.writeTable(
          doc,
          [
            { header: '缺陷编号\nDefect No.', width: 80 },
            { header: '缺陷代码\nCode', width: 60 },
            { header: '描述\nDescription', width: 190 },
            { header: '数量\nQty', width: 45 },
            { header: '严重度\nSeverity', width: 60 },
          ],
          inspection.defects.map((defect: any) => [
            defect.defectNo || defect.id,
            defect.defectCode,
            defect.description,
            this.number(defect.quantity),
            defect.severity,
          ]),
        );
      }
      this.signatures(doc, ['检验员 / Inspector', '审核 / Reviewed By']);
    });
  }

  private renderFaiReports(doc: any, reports: any[]): void {
    if (!reports.length) {
      this.section(doc, '首件检验', 'FIRST ARTICLE INSPECTION');
      this.paragraph(doc, '未找到与所选编号匹配的 FAI 记录。 / No matching FAI record.', { muted: true });
      return;
    }
    reports.forEach((fai, index) => {
      if (index > 0) doc.y += 10;
      this.section(doc, `首件检验报告 ${fai.faiNo}`, 'FIRST ARTICLE INSPECTION REPORT');
      this.writeInfoGrid(doc, [
        ['件号 / Part No.', fai.product?.code, '名称 / Description', fai.product?.name],
        ['版本 / Revision', fai.productRevision?.revisionNo, 'FAI 类型 / Type', fai.faiType],
        ['工单号 / Work Order', fai.workOrder?.workOrderNo, '批次 / 序列号', fai.serialNo || fai.lotNo],
        ['状态 / Status', fai.status, '批准日期 / Approved At', this.formatDateTime(fai.approvedAt)],
        ['编制 / Prepared By', fai.preparedByName, '批准人 / Approved By', fai.approvedByName],
      ]);
      this.paragraph(doc, 'AS9102 风格首件记录汇总：以下为系统内 Form 3 特性与 Form 2 过程数据摘要，不替代完整 AS9102 官方 Form 1/2/3。', { size: 7, muted: true });
      this.writeTable(
        doc,
        [
          { header: '特性编号\nChar. No.', width: 50 },
          { header: '名称 / 要求\nName / Requirement', width: 135 },
          { header: '类别\nCategory', width: 52 },
          { header: '工序\nOp.', width: 38 },
          { header: '样本数\nSample', width: 42 },
          { header: '实测值\nMeasured Values', width: 115 },
          { header: '结果\nResult', width: 45 },
        ],
        (fai.characteristics || []).map((characteristic: any) => [
          characteristic.characteristicNo,
          `${characteristic.name}\n${characteristic.requirement || ''}`,
          characteristic.category,
          characteristic.operationNo,
          characteristic.sampleQty,
          characteristic.measuredValues,
          characteristic.result,
        ]),
        '无 Form 3 特性记录 / No characteristic records',
      );
      this.section(doc, '材料与特殊过程（Form 2 摘要）', 'MATERIAL & SPECIAL PROCESSES');
      this.writeTable(
        doc,
        [
          { header: '类型\nType', width: 80 },
          { header: '名称\nProcess / Material', width: 110 },
          { header: '规范\nSpecification', width: 120 },
          { header: '供应商\nSupplier', width: 90 },
          { header: '证书编号\nCertificate No.', width: 85 },
          { header: '结果\nResult', width: 45 },
        ],
        (fai.processes || []).map((process: any) => [
          process.processType,
          process.name,
          process.specification,
          process.supplierName,
          process.certificateNo,
          process.result,
        ]),
        '无材料/特殊过程记录 / No process records',
      );
      if (fai.remarks) this.paragraph(doc, `备注 / Remarks: ${fai.remarks}`, { size: 8 });
      this.signatures(doc, ['编制 / Prepared By', '批准 / Approved By']);
    });
  }

  private renderMaterialCertificates(doc: any, certificates: any[]): void {
    this.section(doc, '材料证书与炉批追溯', 'MATERIAL CERTIFICATES & HEAT TRACEABILITY');
    this.writeTable(
      doc,
      [
        { header: '证书编号\nCertificate No.', width: 78 },
        { header: '类型\nType', width: 45 },
        { header: '物料\nMaterial', width: 95 },
        { header: '材料批次\nLot No.', width: 72 },
        { header: '炉批号\nHeat No.', width: 65 },
        { header: '原厂批次\nOEM Lot', width: 65 },
        { header: '签发方\nIssuer', width: 70 },
        { header: '校验\nVerified', width: 42 },
      ],
      certificates.map((cert) => [
        cert.certNo,
        cert.certType,
        `${cert.materialCode || ''} ${cert.materialName || ''}`,
        cert.lotNo,
        cert.heatNo || cert.materialLot?.heatNo,
        cert.oemLotNo || cert.materialLot?.oemLotNo,
        cert.issuer,
        cert.verified ? 'YES' : 'NO',
      ]),
      '无材料证书 / No material certificates',
    );
    certificates.forEach((cert) => {
      this.ensureSpace(doc, 70);
      this.writeInfoGrid(doc, [
        ['证书编号 / Certificate', cert.certNo, '签发日期 / Issued At', this.formatDate(cert.issuedAt)],
        ['有效期至 / Valid Until', this.formatDate(cert.validUntil), '校验人 / Verified By', cert.verifiedByName],
        ['来源类型 / Source', cert.sourceType || cert.materialLot?.sourceType, '原产地 / Origin', cert.countryOfOrigin || cert.materialLot?.countryOfOrigin],
        ['DFARS', cert.dfarsApplicable ?? cert.materialLot?.dfarsApplicable, '校验日期 / Verified At', this.formatDateTime(cert.verifiedAt)],
      ]);
      if (cert.remarks) this.paragraph(doc, `证书备注 / Remarks: ${cert.remarks}`, { size: 7.5 });
    });
    this.paragraph(doc, `共 ${certificates.length} 份证书，其中 ${certificates.filter((cert) => cert.verified).length} 份已完成系统校验。证书原件/供应商附件应按编号另行归档。`, { size: 7.5, muted: true });
    this.signatures(doc, ['材料检验 / Material Review', '质量审核 / Quality Review']);
  }

  private renderNcrs(doc: any, ncrs: any[]): void {
    const closed = ncrs.filter((ncr) => ncr.status === 'CLOSED');
    this.section(doc, '已关闭不合格品记录', 'CLOSED NONCONFORMANCE RECORDS');
    this.writeTable(
      doc,
      [
        { header: 'NCR 编号\nNCR No.', width: 80 },
        { header: '来源工单\nWork Order', width: 85 },
        { header: '描述\nDescription', width: 165 },
        { header: '数量\nQty', width: 45 },
        { header: '处置\nDisposition', width: 80 },
        { header: '关闭日期\nClosed At', width: 65 },
      ],
      closed.map((ncr) => [
        ncr.ncrNo,
        ncr.workOrder?.workOrderNo || ncr.workOrderNo,
        ncr.description,
        this.number(ncr.quantity),
        ncr.disposition,
        this.formatDate(ncr.closedAt),
      ]),
      '无已关闭 NCR / No closed NCR records',
    );
    closed.forEach((ncr) => {
      this.section(doc, `${ncr.ncrNo} · MRB 与关闭证据`, 'MRB & CLOSURE');
      this.writeInfoGrid(doc, [
        ['处置方式 / Disposition', ncr.disposition, '处置数量 / Quantity', this.number(ncr.quantity)],
        ['MRB 批准人 / Approved By', ncr.mrbApprovedByName, 'MRB 批准日期', this.formatDateTime(ncr.mrbApprovedAt)],
        ['关闭人 / Closed By', ncr.closedByName, '关闭日期 / Closed At', this.formatDateTime(ncr.closedAt)],
      ]);
      this.paragraph(doc, `不合格描述 / Description: ${ncr.description}`, { size: 8 });
      if (ncr.dispositionReason) this.paragraph(doc, `处置理由 / Disposition reason: ${ncr.dispositionReason}`, { size: 8 });
    });
    this.signatures(doc, ['MRB 主席 / MRB Chair', '质量关闭 / Quality Closure']);
  }

  private async drawFooter(doc: any, shipmentNo: string, docNo: string): Promise<void> {
    const range = doc.bufferedPageRange();
    const verification = doc.__verification;
    let qrBuffer: Buffer | null = null;
    if (verification?.verifyUrl) {
      try {
        qrBuffer = await QRCode.toBuffer(verification.verifyUrl, {
          type: 'png',
          errorCorrectionLevel: 'M',
          margin: 4,
          width: 160,
          color: { dark: '#17202A', light: '#FFFFFF' },
        });
      } catch (error) {
        this.logger.warn(`验真二维码生成失败：${(error as Error).message}`);
        throw new Error('验真二维码生成失败，已取消签发');
      }
    }

    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      // 页脚位于正文安全区之外；临时放开底边距，避免 PDFKit 将页脚文字自动追加为空白页。
      doc.page.margins.bottom = 0;
      const y = 786;
      doc.moveTo(MARGIN, y).lineTo(PAGE_WIDTH - MARGIN, y).strokeColor(COLORS.border).lineWidth(0.5).stroke();
      doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(6.1)
        .text(
          `AeroMachiningOS · ${shipmentNo} · ${docNo} · 系统生成记录，纸质签署以授权签字为准`,
          MARGIN,
          y + 6,
          { width: 340, lineBreak: false, ellipsis: true },
        );
      if (verification) {
        doc.fillColor(COLORS.text).font(this.font(doc, true)).fontSize(6.2)
          .text(`副本编号 / Copy No.: ${verification.verificationNo}`, MARGIN, y + 17, {
            width: 430, lineBreak: false, ellipsis: true,
          });
        doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(5.7)
          .text('扫码公开验真并上传原 PDF 校验完整性；原样复印/拍照不在识别范围内。', MARGIN, y + 28, {
            width: 430, lineBreak: false, ellipsis: true,
          });
      } else {
        doc.fillColor(COLORS.muted).font(this.font(doc)).fontSize(5.8)
          .text('未生成在线副本编号 / No online copy verification', MARGIN, y + 18, {
            width: 420, lineBreak: false,
          });
      }
      doc.text(`Page ${index + 1} / ${range.count}`, 390, y + 6, {
        width: 80,
        align: 'right',
        lineBreak: false,
      });
      if (qrBuffer) {
        doc.image(qrBuffer, PAGE_WIDTH - MARGIN - 42, y + 7, { width: 42, height: 42 });
      }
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

  private text(value: any, preserveNewlines = false): string {
    if (value === null || value === undefined || value === '') return '—';
    if (typeof value === 'boolean') return value ? '是 / YES' : '否 / NO';
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return String(value);
      }
    }
    const text = String(value);
    return preserveNewlines ? text : text.replace(/\s+/g, ' ').trim();
  }

  private measure(doc: any, value: string, width: number, bold = false, size = 7.6): number {
    doc.font(this.font(doc, bold)).fontSize(size);
    return doc.heightOfString(value || '—', { width: Math.max(width, 10) });
  }

  private number(value: any, digits?: number): string {
    if (value === null || value === undefined || value === '') return '—';
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return String(value);
    return digits === undefined ? String(numeric) : numeric.toFixed(digits);
  }

  private totalQuantity(items: any[] = []): string {
    return this.number(items.reduce((sum, item) => sum + Number(item.quantity || 0), 0));
  }

  private revision(shipment: any, item?: any): string {
    return (
      item?.productRevision?.revisionNo ||
      item?.workOrder?.productRevision?.revisionNo ||
      shipment.salesOrder?.productRevision?.revisionNo ||
      shipment.salesOrder?.product?.revision ||
      '—'
    );
  }

  private productLabel(item: any): string {
    const product = item?.product || item?.workOrder?.product;
    if (!product) return '—';
    return `${product.code || product.partNo || '—'}\n${product.name || ''}`;
  }

  private packageNames(items: any[] = []): string[] {
    return [...new Set(items.map((item) => item.packageNo).filter(Boolean))];
  }

  private packageWeight(shipment: any, packageNo: string, packageCount: number): string {
    if (packageNo === '未分配 / UNASSIGNED') return '—';
    if (packageCount === 1 && shipment.grossWeight != null) return `${this.number(shipment.grossWeight, 3)} kg`;
    return shipment.packageDimensions || '—';
  }

  private formatMeasuredValues(result: any): string {
    if (result.measuredValue !== null && result.measuredValue !== undefined && result.measuredValue !== '') {
      return `${result.measuredValue}${result.unit || ''}`;
    }
    if (!result.measuredValues) return '—';
    try {
      const parsed = JSON.parse(result.measuredValues);
      if (Array.isArray(parsed)) return parsed.join(', ');
      return String(parsed);
    } catch {
      return String(result.measuredValues);
    }
  }

  private formatDate(value: any): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toISOString().slice(0, 10);
  }

  private formatDateTime(value: any): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}
