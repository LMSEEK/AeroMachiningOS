import { ShipmentPdfService, SHIPMENT_DOC_TYPES } from './shipment-pdf.service';

describe('ShipmentPdfService', () => {
  let service: ShipmentPdfService;
  const shipment: any = {
    id: 'sh1',
    shipmentNo: 'SHP-2026-001',
    cocNo: 'COC-2026-001',
    releaseStatus: 'RELEASED',
    authorizedRep: 'quality-user',
    releasedAt: new Date('2026-12-12T08:00:00Z'),
    carrier: 'AIR-FREIGHT',
    packageCount: 2,
    netWeight: 12.5,
    grossWeight: 14.75,
    packageDimensions: '600x400x300 mm / 2 packages',
    shippingMarks: 'PO-1 / BOX 1-2',
    salesOrder: {
      orderNo: 'SO-001',
      customerPoNo: 'CUSTOMER-PO-001',
      deliveryAddress: 'Customer delivery address',
      productRevision: { revisionNo: 'C' },
      customer: { name: 'Aviation Customer', contactName: 'Buyer', phone: '123456' },
    },
    items: [
      {
        id: 'item1', packageNo: 'BOX-1', lotNo: 'LOT-1', serialNo: 'SN-1', quantity: 2,
        workOrderId: 'wo1', workOrder: { workOrderNo: 'WO-001', product: { code: 'PN-001', name: 'Bracket' } },
      },
      {
        id: 'item2', packageNo: null, lotNo: 'LOT-2', quantity: 1,
        workOrderId: 'wo2', workOrder: { workOrderNo: 'WO-002', product: { code: 'PN-002', name: 'Plate' } },
      },
    ],
    documents: [],
  };
  const inspections: any[] = [
    {
      id: 'i1', inspectionNo: 'INS-001', inspectionType: 'FINAL', result: 'PASSED',
      workOrderId: 'wo1', operationNo: 'OP-50', inspectorId: 'inspector', inspectedAt: new Date(),
      remarks: 'OK', characteristicResults: [
        { characteristicNo: 'C1', name: 'Bore', requirement: '10 H7', lowerLimit: 10, upperLimit: 10.015, measuredValue: 10.006, unit: 'mm', gaugeNo: 'G-1', result: 'PASSED' },
        { characteristicNo: 'C2', measuredValues: '[1, 2]', result: 'PASSED' },
      ], defects: [{ id: 'd1', defectNo: 'D-1', defectCode: 'BURR', description: 'Burr', quantity: 1, severity: 'MINOR' }],
    },
    { id: 'i2', inspectionNo: 'INS-002', inspectionType: 'IN_PROCESS', result: 'PASSED', characteristicResults: [], defects: [] },
  ];
  const faiReports: any[] = [
    {
      id: 'f1', faiNo: 'FAI-001', faiType: 'FULL', status: 'APPROVED', productId: 'p1',
      product: { code: 'PN-001', name: 'Bracket' }, productRevision: { revisionNo: 'C' },
      workOrderId: 'wo1', lotNo: 'LOT-1', preparedById: 'preparer', approvedById: 'approver', approvedAt: new Date(),
      characteristics: [{ characteristicNo: 'C1', name: 'Bore', requirement: '10 H7', category: 'CRITICAL', operationNo: 'OP-50', sampleQty: 1, measuredValues: '10.006', result: 'PASSED' }],
      processes: [{ processType: 'SPECIAL', name: 'Anodize', specification: 'SPEC-1', supplierName: 'Supplier', certificateNo: 'SP-1', result: 'PASSED' }],
    },
  ];
  const materialCertificates: any[] = [
    {
      id: 'm1', certNo: 'MC-001', certType: 'MILL', lotNo: 'ML-1', heatNo: 'HEAT-1', oemLotNo: 'OEM-1',
      materialCode: 'MAT-1', materialName: 'Aluminum', issuer: 'Mill', issuedAt: new Date(), validUntil: new Date(),
      verified: true, verifiedBy: 'reviewer', verifiedAt: new Date(), sourceType: 'MILL', countryOfOrigin: 'CN', dfarsApplicable: false,
    },
  ];
  const ncrs: any[] = [
    { id: 'n1', ncrNo: 'NCR-001', status: 'CLOSED', disposition: 'REWORK', quantity: 1, description: 'Burr', dispositionReason: 'Rework', mrbApprovedBy: 'MRB', closedBy: 'quality', closedAt: new Date() },
    { id: 'n2', ncrNo: 'NCR-002', status: 'OPEN', description: 'Open issue' },
  ];

  beforeEach(() => {
    service = new ShipmentPdfService();
  });

  it('支持七类标准文档并生成安全文件名', () => {
    expect(SHIPMENT_DOC_TYPES).toHaveLength(7);
    for (const type of SHIPMENT_DOC_TYPES) {
      expect(service.isSupported(type)).toBe(true);
      expect(service.fileName(type, 'SHP/001', 'DOC 1')).toMatch(/^SHP_001_[A-Za-z]+_DOC_1\.pdf$/);
    }
    expect(service.isSupported('OTHER')).toBe(false);
    expect(service.defaultDocNo('DELIVERY_NOTE', shipment)).toBe('SHP-2026-001-DN');
    expect(service.defaultDocNo('PACKING_LIST', shipment)).toBe('SHP-2026-001-PL');
    expect(service.defaultDocNo('COC', shipment)).toBe('COC-2026-001');
  });

  it.each(SHIPMENT_DOC_TYPES)('%s 在完整数据下生成 PDF 并返回编号', async (type) => {
    const result = await service.generate(type, { shipment, inspections, faiReports, materialCertificates, ncrs });
    expect(result.buffer).toBeInstanceOf(Buffer);
    expect(result.buffer.toString()).toContain('%PDF');
    expect(result.docNo).toBeTruthy();
    expect(result.fileName.endsWith('.pdf')).toBe(true);
  });

  it.each(['INSPECTION_REPORT', 'FAI_REPORT', 'MATERIAL_CERT', 'NCR'] as const)(
    '%s 按 docNo 选择具体记录，无匹配时输出空状态',
    async (type) => {
      const docNo = type === 'INSPECTION_REPORT' ? 'INS-001'
        : type === 'FAI_REPORT' ? 'FAI-001'
          : type === 'MATERIAL_CERT' ? 'MC-001' : 'NCR-001';
      const result = await service.generate(type, { shipment, inspections, faiReports, materialCertificates, ncrs }, { docNo });
      expect(result.docNo).toBe(docNo);
      const empty = await service.generate(type, { shipment, inspections: [], faiReports: [], materialCertificates: [], ncrs: [] });
      expect(empty.buffer.length).toBeGreaterThan(0);
    },
  );

  it('覆盖草稿、空包装、未分配箱号和多页数据分支', async () => {
    const draft = {
      ...shipment,
      releaseStatus: 'PENDING',
      cocNo: null,
      carrier: null,
      packageCount: null,
      netWeight: null,
      grossWeight: null,
      packageDimensions: null,
      shippingMarks: null,
      salesOrder: { ...shipment.salesOrder, deliveryAddress: null, customer: {} },
      items: Array.from({ length: 35 }, (_, index) => ({ ...shipment.items[1], id: `i${index}`, quantity: index + 1 })),
    };
    for (const type of ['DELIVERY_NOTE', 'PACKING_LIST', 'COC'] as const) {
      const result = await service.generate(type, { shipment: draft, inspections: [], faiReports: [], materialCertificates: [], ncrs: [] });
      expect(result.buffer.length).toBeGreaterThan(0);
    }
  });

  it('绘制页脚时放开底边距，避免页脚文字触发额外空白页', async () => {
    const result = await service.generate('DELIVERY_NOTE', {
      shipment, inspections: [], faiReports: [], materialCertificates: [], ncrs: [],
    });
    expect(result.buffer.toString()).toContain('%PDF');
    // 真实 PDF 页数由 Ghostscript 渲染验收；此处锁定页脚不再沿用正文底边距的修复契约。
    const PDFDocument = require('pdfkit');
    const instance = PDFDocument.instances.at(-1);
    expect(instance.page.margins.bottom).toBe(0);
  });

  it('公司资料完整或缺失时均可生成，文本进入固定页眉', async () => {
    const PDFDocument = require('pdfkit');
    const textSpy = jest.spyOn(PDFDocument.prototype, 'text');
    const company = {
      nameCn: '配置的中文名称', nameEn: 'Configured English Name',
      addressCn: '配置地址', phone: '123', email: 'quality@example.com',
      logo: { data: Buffer.from('logo'), mimeType: 'image/png' },
    };
    await service.generate('COC', { shipment, inspections: [], faiReports: [], materialCertificates: [], ncrs: [] }, { company });
    const configuredText = textSpy.mock.calls.map((call) => String(call[0])).join('\n');
    expect(configuredText).toContain('配置的中文名称');
    expect(configuredText).toContain('Configured English Name');
    expect(configuredText).toContain('配置地址');
    const callsBeforeMissing = textSpy.mock.calls.length;

    await service.generate('COC', { shipment, inspections: [], faiReports: [], materialCertificates: [], ncrs: [] });
    expect(textSpy.mock.calls.length).toBeGreaterThan(callsBeforeMissing);
    const missingText = textSpy.mock.calls.slice(callsBeforeMissing).map((call) => String(call[0])).join('\n');
    expect(missingText).toContain('COMPANY NOT CONFIGURED');
    textSpy.mockRestore();
  });

  it('仅配置英文公司名时不重复绘制同一名称', async () => {
    const PDFDocument = require('pdfkit');
    const textSpy = jest.spyOn(PDFDocument.prototype, 'text');
    await service.generate('COC', { shipment, inspections: [], faiReports: [], materialCertificates: [], ncrs: [] }, {
      company: { nameEn: 'English Only Company' },
    });
    const nameCalls = textSpy.mock.calls.filter((call) => String(call[0]) === 'English Only Company');
    expect(nameCalls).toHaveLength(1);
    textSpy.mockRestore();
  });

  it('提供验真链接时写入副本编号并生成二维码图片', async () => {
    const verificationNo = `DV-20261212-${'A'.repeat(32)}`;
    const result = await service.generate('DELIVERY_NOTE', {
      shipment, inspections: [], faiReports: [], materialCertificates: [], ncrs: [],
    }, { verification: { verificationNo, verifyUrl: `http://localhost:5173/verify/${verificationNo}` } });
    const PDFDocument = require('pdfkit');
    const instance = PDFDocument.instances.at(-1);
    expect(result.buffer.length).toBeGreaterThan(0);
    expect(instance.__verification.verificationNo).toBe(verificationNo);
    expect(instance.imageCalls).toBe(1);
  });

  it.each([
    ['已放行+启用+图片+请求', 'RELEASED', true, true, true, true],
    ['未请求盖章', 'RELEASED', true, true, false, false],
    ['开关关闭', 'RELEASED', false, true, true, false],
    ['缺少章样', 'RELEASED', true, false, true, false],
    ['草稿即使请求也不盖章', 'PENDING', true, true, true, false],
  ])('印章条件矩阵：%s', async (_label, status, enabled, hasStamp, requested, expected) => {
    const docShipment = { ...shipment, releaseStatus: status, cocNo: status === 'RELEASED' ? 'COC-1' : null };
    const result = await service.generate('DELIVERY_NOTE', {
      shipment: docShipment, inspections: [], faiReports: [], materialCertificates: [], ncrs: [],
    }, {
      stamp: requested,
      company: { stampEnabled: enabled, stamp: hasStamp ? { data: Buffer.from('stamp'), mimeType: 'image/png' } : null },
    });
    const PDFDocument = require('pdfkit');
    const instance = PDFDocument.instances.at(-1);
    expect(result.stampApplied).toBe(expected);
    expect(instance.__stampDrawn).toBe(expected);
    expect(instance.imageCalls || 0).toBe(expected ? 1 : 0);
  });

  it('多份质量记录只绘制一次印章', async () => {
    const reports = [
      { ...faiReports[0], faiNo: 'FAI-001' },
      { ...faiReports[0], faiNo: 'FAI-002' },
    ];
    const result = await service.generate('FAI_REPORT', {
      shipment, inspections: [], faiReports: reports, materialCertificates: [], ncrs: [],
    }, {
      stamp: true,
      company: { stampEnabled: true, stamp: { data: Buffer.from('stamp'), mimeType: 'image/png' } },
    });
    expect(result.stampApplied).toBe(true);
    const PDFDocument = require('pdfkit');
    expect(PDFDocument.instances.at(-1).imageCalls).toBe(1);
  });

  it('日期、数字、布尔和对象格式化容忍空值与非法日期', async () => {
    const weird = {
      ...shipment,
      releasedAt: 'not-a-date',
      salesOrder: { ...shipment.salesOrder, requiredDate: 'invalid', customer: null },
      items: [{ ...shipment.items[0], quantity: 'bad', product: undefined, workOrder: null }],
    };
    const result = await service.generate('DELIVERY_NOTE', {
      shipment: weird,
      inspections: [{
        inspectionNo: 'INS-X', result: 'PASSED', inspectedAt: 'bad',
        characteristicResults: [{ measuredValues: 'not-json', lowerLimit: null, upperLimit: null }],
        defects: [],
      }],
      faiReports: [],
      materialCertificates: [{ certNo: 'MC-X', verified: false, dfarsApplicable: true, issuedAt: 'bad' }],
      ncrs: [],
    });
    expect(result.buffer.length).toBeGreaterThan(0);
  });
});
