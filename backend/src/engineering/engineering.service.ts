import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';
import { SupplierApprovalService } from '../common/services/supplier-approval.service';

export interface CreateDocumentDto {
  documentNo: string;
  name: string;
  type: string;
  productId?: string;
  filePath: string;
  version: string;
}

export interface UpdateDocumentDto {
  documentNo?: string;
  name?: string;
  type?: string;
  productId?: string;
  filePath?: string;
  version?: string;
  status?: string;
}

export interface CreateRoutingDto {
  productRevisionId: string;
  routingNo?: string;
  revision?: string;
}

export interface CreateOperationDto {
  routingId: string;
  operationNo: string;
  name: string;
  sequenceNo: number;
  workCenter?: string;
  standardHours?: number;
  isOutsourcing?: boolean;
  outsourcingSupplierId?: string;
  outsourcingPrice?: number;
  inspectionRequired?: boolean;
  isKeyOperation?: boolean;
  isSpecialProcess?: boolean;
  specialProcessType?: string;
  processApprovalNo?: string;
  specialProcessApprovalId?: string | null;
}

export interface UpdateOperationDto {
  operationNo?: string;
  name?: string;
  sequenceNo?: number;
  workCenter?: string;
  standardHours?: number;
  isOutsourcing?: boolean;
  outsourcingSupplierId?: string | null;
  outsourcingPrice?: number;
  inspectionRequired?: boolean;
  isKeyOperation?: boolean;
  isSpecialProcess?: boolean;
  specialProcessType?: string;
  processApprovalNo?: string;
  specialProcessApprovalId?: string | null;
}

export interface CreateCharacteristicDto {
  productRevisionId: string;
  characteristicNo: string;
  name: string;
  type?: string;
  category?: string;
  requirement: string;
  inspectionMethod?: string;
  samplePlan?: string;
  source?: string;
  operationNo?: string;
  dataType?: string;
  nominalValue?: number;
  upperLimit?: number;
  lowerLimit?: number;
  unit?: string;
  sampleSize?: number;
  gaugeId?: string;
}

export interface UpdateCharacteristicDto {
  characteristicNo?: string;
  name?: string;
  type?: string;
  category?: string;
  requirement?: string;
  inspectionMethod?: string;
  samplePlan?: string;
  source?: string;
  operationNo?: string;
  status?: string;
  dataType?: string;
  nominalValue?: number | null;
  upperLimit?: number | null;
  lowerLimit?: number | null;
  unit?: string | null;
  sampleSize?: number | null;
  gaugeId?: string | null;
}

@Injectable()
export class EngineeringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
    private readonly supplierApprovalService: SupplierApprovalService,
  ) {}

  async createDocument(dto: CreateDocumentDto, userId: string) {
    const document = await this.prisma.engineeringDocument.create({
      data: dto,
    });

    await this.auditService.log(
      userId,
      'CREATE_DOCUMENT',
      'EngineeringDocument',
      document.id,
      null,
      dto,
    );

    return document;
  }

  async findDocuments(productId?: string) {
    const where: any = {};
    if (productId) where.productId = productId;

    return this.prisma.engineeringDocument.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findDocument(id: string) {
    const document = await this.prisma.engineeringDocument.findUnique({
      where: { id },
    });
    if (!document) {
      throw new NotFoundException('文档不存在');
    }
    return document;
  }

  async updateDocument(id: string, dto: UpdateDocumentDto, userId: string) {
    const document = await this.prisma.engineeringDocument.findUnique({ where: { id } });
    if (!document) {
      throw new NotFoundException('文档不存在');
    }

    const oldValue = { ...document };
    const updated = await this.prisma.engineeringDocument.update({
      where: { id },
      data: dto,
    });

    await this.auditService.log(
      userId,
      'UPDATE_DOCUMENT',
      'EngineeringDocument',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async releaseDocument(id: string, userId: string) {
    const document = await this.prisma.engineeringDocument.findUnique({ where: { id } });
    if (!document) {
      throw new NotFoundException('文档不存在');
    }

    await this.prisma.engineeringDocument.update({
      where: { id },
      data: { status: 'RELEASED' },
    });

    await this.auditService.log(
      userId,
      'RELEASE_DOCUMENT',
      'EngineeringDocument',
      id,
      { status: document.status },
      { status: 'RELEASED' },
    );

    return this.findDocument(id);
  }

  async getProductBoms(productId: string) {
    return this.prisma.productBOM.findMany({
      where: { productId },
      include: { material: true, childProduct: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createProductBom(
    productId: string,
    dto: {
      materialId?: string;
      childProductId?: string;
      componentType?: string;
      quantity: number;
      unit: string;
      scrapRate?: number;
      leadTimeOffset?: number;
    },
    userId: string,
  ) {
    const componentType = dto.componentType || (dto.childProductId ? 'SUB_ASSEMBLY' : 'MATERIAL');

    if (componentType === 'SUB_ASSEMBLY' && !dto.childProductId) {
      throw new BadRequestException('子装配件 BOM 必须提供 childProductId');
    }
    if (componentType === 'MATERIAL' && !dto.materialId) {
      throw new BadRequestException('原材料 BOM 必须提供 materialId');
    }

    const bom = await this.prisma.productBOM.create({
      data: {
        productId,
        componentType,
        materialId: componentType === 'MATERIAL' ? dto.materialId : null,
        childProductId: componentType === 'SUB_ASSEMBLY' ? dto.childProductId : null,
        quantity: dto.quantity,
        unit: dto.unit,
        scrapRate: dto.scrapRate ?? 0,
        leadTimeOffset: dto.leadTimeOffset ?? 0,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_PRODUCT_BOM',
      'ProductBOM',
      bom.id,
      null,
      {
        productId,
        componentType,
        materialId: dto.materialId,
        childProductId: dto.childProductId,
        quantity: dto.quantity,
        unit: dto.unit,
        scrapRate: dto.scrapRate,
        leadTimeOffset: dto.leadTimeOffset,
      },
    );

    return bom;
  }

  async updateProductBom(
    id: string,
    dto: {
      quantity?: number;
      unit?: string;
      scrapRate?: number;
      leadTimeOffset?: number;
    },
    userId: string,
  ) {
    const existing = await this.prisma.productBOM.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('BOM 行不存在');
    }

    const bom = await this.prisma.productBOM.update({
      where: { id },
      data: {
        quantity: dto.quantity,
        unit: dto.unit,
        scrapRate: dto.scrapRate,
        leadTimeOffset: dto.leadTimeOffset,
      },
    });

    await this.auditService.log(userId, 'UPDATE_PRODUCT_BOM', 'ProductBOM', bom.id, null, dto);

    return bom;
  }

  async deleteProductBom(id: string, userId: string) {
    const existing = await this.prisma.productBOM.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('BOM 行不存在');
    }

    await this.prisma.productBOM.delete({ where: { id } });

    await this.auditService.log(userId, 'DELETE_PRODUCT_BOM', 'ProductBOM', id, existing as any, null);

    return { success: true };
  }

  async getProductRevisions(productId: string) {
    return this.prisma.productRevision.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createRouting(dto: CreateRoutingDto, userId: string) {
    const productRevision = await this.prisma.productRevision.findUnique({
      where: { id: dto.productRevisionId },
    });
    if (!productRevision) {
      throw new NotFoundException('产品版本不存在');
    }

    const routingNo = dto.routingNo || await this.numberingService.generateRoutingNo();

    const routing = await this.prisma.routing.create({
      data: {
        routingNo,
        productRevisionId: dto.productRevisionId,
        revision: dto.revision || 'A',
        status: 'DRAFT',
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_ROUTING',
      'Routing',
      routing.id,
      null,
      { routingNo, ...dto },
    );

    return routing;
  }

  async getRoutings(productRevisionId?: string) {
    const where: any = {};
    if (productRevisionId) where.productRevisionId = productRevisionId;

    return this.prisma.routing.findMany({
      where,
      include: { operations: true, productRevision: { include: { product: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getRouting(id: string) {
    const routing = await this.prisma.routing.findUnique({
      where: { id },
      include: { operations: true, productRevision: true },
    });
    if (!routing) {
      throw new NotFoundException('工艺路线不存在');
    }
    return routing;
  }

  async releaseRouting(id: string, userId: string) {
    const routing = await this.prisma.routing.findUnique({
      where: { id },
      include: { operations: true },
    });
    if (!routing) {
      throw new NotFoundException('工艺路线不存在');
    }
    if (routing.status !== 'DRAFT') {
      throw new BadRequestException('仅草稿状态的工艺路线可发布');
    }
    if (routing.operations.length === 0) {
      throw new BadRequestException('工艺路线至少需要一道工序才能发布');
    }

    const operationNos = new Set<string>();
    const sequenceNos = new Set<string>();
    for (const operation of routing.operations) {
      if (!operation.workCenter || !operation.workCenter.trim()) {
        throw new BadRequestException(`工序 ${operation.operationNo} 未设置工作中心`);
      }
      if (!Number(operation.standardHours) || Number(operation.standardHours) <= 0) {
        throw new BadRequestException(`工序 ${operation.operationNo} 标准工时必须大于 0`);
      }
      if (operation.isKeyOperation && !operation.inspectionRequired) {
        throw new BadRequestException(`关键工序 ${operation.operationNo} 必须设置为需检验`);
      }
      if (operation.isSpecialProcess) {
        if (!operation.specialProcessType || !operation.specialProcessType.trim()) {
          throw new BadRequestException(`特殊过程工序 ${operation.operationNo} 未设置特殊过程类型`);
        }
        if (!operation.processApprovalNo || !operation.processApprovalNo.trim()) {
          throw new BadRequestException(`特殊过程工序 ${operation.operationNo} 未设置过程批准号`);
        }
        if (operation.specialProcessApprovalId) {
          await this.supplierApprovalService.assertApprovalUsable(
            operation.specialProcessApprovalId,
            {
              supplierId: operation.outsourcingSupplierId,
              processType: operation.specialProcessType,
            },
          );
        } else if (operation.outsourcingSupplierId) {
          throw new BadRequestException(
            `特殊过程工序 ${operation.operationNo} 已指定外协供应商，必须关联有效的结构化过程批准记录`,
          );
        }
      }
      if (operationNos.has(operation.operationNo)) {
        throw new BadRequestException(`工序号 ${operation.operationNo} 重复`);
      }
      operationNos.add(operation.operationNo);
      const sequence = operation.sequenceNo.toString();
      if (sequenceNos.has(sequence)) {
        throw new BadRequestException(`工序顺序 ${sequence} 重复`);
      }
      sequenceNos.add(sequence);
    }

    // 产品/过程特性识别：关键与重要特性必须挂到需检验的工序上
    const characteristics = await this.prisma.productCharacteristic.findMany({
      where: { productRevisionId: routing.productRevisionId, status: 'ACTIVE' },
    });
    const keyCharacteristics = characteristics.filter(
      (item) => item.category === 'CRITICAL' || item.category === 'KEY',
    );
    for (const characteristic of keyCharacteristics) {
      if (!characteristic.operationNo) {
        throw new BadRequestException(`关键特性 ${characteristic.characteristicNo} 未关联工序`);
      }
      const operation = routing.operations.find(
        (item) => item.operationNo === characteristic.operationNo,
      );
      if (!operation) {
        throw new BadRequestException(
          `关键特性 ${characteristic.characteristicNo} 关联的工序 ${characteristic.operationNo} 不存在`,
        );
      }
      if (!operation.inspectionRequired) {
        throw new BadRequestException(
          `关键特性 ${characteristic.characteristicNo} 所在工序 ${characteristic.operationNo} 必须设置为需检验`,
        );
      }
    }

    const effectiveAt = new Date();
    const obsoleted = await this.prisma.$transaction(async (tx) => {
      const otherReleased = await tx.routing.findMany({
        where: {
          productRevisionId: routing.productRevisionId,
          status: 'RELEASED',
          id: { not: id },
        },
      });
      for (const other of otherReleased) {
        await tx.routing.update({
          where: { id: other.id },
          data: { status: 'OBSOLETE' },
        });
      }
      await tx.routing.update({
        where: { id },
        data: { status: 'RELEASED', effectiveAt },
      });
      return otherReleased;
    });

    await this.auditService.log(
      userId,
      'RELEASE_ROUTING',
      'Routing',
      id,
      { status: routing.status },
      {
        status: 'RELEASED',
        effectiveAt,
        obsoletedRoutingNos: obsoleted.map((item) => item.routingNo),
        keyCharacteristicCount: keyCharacteristics.length,
        keyOperationCount: routing.operations.filter((item) => item.isKeyOperation).length,
        specialProcessCount: routing.operations.filter((item) => item.isSpecialProcess).length,
      },
    );

    return this.getRouting(id);
  }

  private async assertRoutingEditable(routingId: string) {
    const routing = await this.prisma.routing.findUnique({ where: { id: routingId } });
    if (!routing) {
      throw new NotFoundException('工艺路线不存在');
    }
    if (routing.status !== 'DRAFT') {
      throw new BadRequestException('已发布或已作废的工艺路线不可修改工序');
    }
    return routing;
  }

  async createOperation(dto: CreateOperationDto, userId: string) {
    await this.assertRoutingEditable(dto.routingId);

    const duplicated = await this.prisma.operation.findFirst({
      where: { routingId: dto.routingId, operationNo: dto.operationNo },
    });
    if (duplicated) {
      throw new BadRequestException(`工序号 ${dto.operationNo} 已存在`);
    }

    const operation = await this.prisma.operation.create({
      data: {
        routingId: dto.routingId,
        operationNo: dto.operationNo,
        name: dto.name,
        sequenceNo: dto.sequenceNo,
        workCenter: dto.workCenter || '',
        standardHours: dto.standardHours,
        isOutsourcing: dto.isOutsourcing || false,
        outsourcingSupplierId: dto.outsourcingSupplierId || null,
        outsourcingPrice: dto.outsourcingPrice ?? 0,
        inspectionRequired: dto.inspectionRequired || false,
        isKeyOperation: dto.isKeyOperation || false,
        isSpecialProcess: dto.isSpecialProcess || false,
        specialProcessType: dto.specialProcessType,
        processApprovalNo: dto.processApprovalNo,
        specialProcessApprovalId: dto.specialProcessApprovalId || null,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_OPERATION',
      'Operation',
      operation.id,
      null,
      dto,
    );

    return operation;
  }

  async getOperations(routingId: string) {
    return this.prisma.operation.findMany({
      where: { routingId },
      orderBy: { sequenceNo: 'asc' },
    });
  }

  async getOperation(id: string) {
    const operation = await this.prisma.operation.findUnique({ where: { id } });
    if (!operation) {
      throw new NotFoundException('工序不存在');
    }
    return operation;
  }

  async updateOperation(id: string, dto: UpdateOperationDto, userId: string) {
    const operation = await this.prisma.operation.findUnique({ where: { id } });
    if (!operation) {
      throw new NotFoundException('工序不存在');
    }
    await this.assertRoutingEditable(operation.routingId);

    if (dto.operationNo && dto.operationNo !== operation.operationNo) {
      const duplicated = await this.prisma.operation.findFirst({
        where: { routingId: operation.routingId, operationNo: dto.operationNo },
      });
      if (duplicated) {
        throw new BadRequestException(`工序号 ${dto.operationNo} 已存在`);
      }
    }

    const oldValue = { ...operation };
    const data: any = {};
    const editableFields = [
      'operationNo',
      'name',
      'sequenceNo',
      'workCenter',
      'standardHours',
      'isOutsourcing',
      'outsourcingSupplierId',
      'outsourcingPrice',
      'inspectionRequired',
      'isKeyOperation',
      'isSpecialProcess',
      'specialProcessType',
      'processApprovalNo',
      'specialProcessApprovalId',
    ];
    for (const field of editableFields) {
      if ((dto as any)[field] !== undefined) {
        data[field] = (dto as any)[field];
      }
    }
    if ('outsourcingSupplierId' in dto) {
      data.outsourcingSupplierId = dto.outsourcingSupplierId || null;
    }
    if ('specialProcessApprovalId' in dto) {
      data.specialProcessApprovalId = dto.specialProcessApprovalId || null;
    }
    if ('outsourcingPrice' in dto) {
      data.outsourcingPrice = dto.outsourcingPrice ?? 0;
    }
    const updated = await this.prisma.operation.update({
      where: { id },
      data,
    });

    await this.auditService.log(
      userId,
      'UPDATE_OPERATION',
      'Operation',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async deleteOperation(id: string, userId: string) {
    const operation = await this.prisma.operation.findUnique({ where: { id } });
    if (!operation) {
      throw new NotFoundException('工序不存在');
    }
    await this.assertRoutingEditable(operation.routingId);

    await this.prisma.operation.delete({ where: { id } });

    await this.auditService.log(
      userId,
      'DELETE_OPERATION',
      'Operation',
      id,
      { operationNo: operation.operationNo, name: operation.name },
      null,
    );

    return { success: true };
  }

  async getCharacteristics(productRevisionId?: string) {
    const where: any = {};
    if (productRevisionId) where.productRevisionId = productRevisionId;
    const characteristics = await this.prisma.productCharacteristic.findMany({
      where,
      orderBy: [{ category: 'asc' }, { characteristicNo: 'asc' }],
    });
    return this.enrichGauges(characteristics);
  }

  /** 附加量具信息（标量 gaugeId，避免额外 relation） */
  private async enrichGauges<T extends { gaugeId?: string | null }>(items: T[]) {
    const ids = Array.from(new Set(items.map((item) => item.gaugeId).filter((id): id is string => !!id)));
    if (ids.length === 0) {
      return items.map((item) => ({ ...item, gauge: null }));
    }
    const gauges = await this.prisma.gauge.findMany({ where: { id: { in: ids } } });
    const gaugeMap = new Map(gauges.map((gauge) => [gauge.id, gauge]));
    return items.map((item) => ({
      ...item,
      gauge: item.gaugeId ? gaugeMap.get(item.gaugeId) || null : null,
    }));
  }

  /** 结构化特性字段校验：数据类型、样本量与公差上下限 */
  private validateStructuredFields(dto: {
    dataType?: string;
    sampleSize?: number | null;
    lowerLimit?: number | null;
    upperLimit?: number | null;
    nominalValue?: number | null;
  }) {
    if (dto.dataType && !['VARIABLE', 'ATTRIBUTE'].includes(dto.dataType)) {
      throw new BadRequestException('特性数据类型必须为 VARIABLE 或 ATTRIBUTE');
    }
    if (dto.sampleSize !== undefined && dto.sampleSize !== null) {
      const size = Number(dto.sampleSize);
      if (!Number.isInteger(size) || size <= 0) {
        throw new BadRequestException('样本量必须为正整数');
      }
    }
    if (
      dto.lowerLimit !== undefined &&
      dto.lowerLimit !== null &&
      dto.upperLimit !== undefined &&
      dto.upperLimit !== null &&
      Number(dto.lowerLimit) >= Number(dto.upperLimit)
    ) {
      throw new BadRequestException('公差下限必须小于上限');
    }
    if (
      dto.nominalValue !== undefined &&
      dto.nominalValue !== null &&
      ((dto.lowerLimit !== undefined && dto.lowerLimit !== null && dto.nominalValue < dto.lowerLimit) ||
        (dto.upperLimit !== undefined && dto.upperLimit !== null && dto.nominalValue > dto.upperLimit))
    ) {
      throw new BadRequestException('名义值必须位于公差上下限之间');
    }
  }

  /** 按工单取该工序关联的有效特性（供质检录入使用） */
  async getCharacteristicsByWorkOrder(workOrderId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id: workOrderId } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    const productionOrder = workOrder.productionOrderId
      ? await this.prisma.productionOrder.findUnique({ where: { id: workOrder.productionOrderId } })
      : null;
    if (!productionOrder?.productRevisionId) {
      return [];
    }
    const characteristics = await this.prisma.productCharacteristic.findMany({
      where: {
        productRevisionId: productionOrder.productRevisionId,
        operationNo: workOrder.operationNo,
        status: 'ACTIVE',
      },
      orderBy: { characteristicNo: 'asc' },
    });
    return this.enrichGauges(characteristics);
  }

  async createCharacteristic(dto: CreateCharacteristicDto, userId: string) {
    if (!dto.productRevisionId || !dto.characteristicNo?.trim() || !dto.name?.trim()) {
      throw new BadRequestException('产品版本、特性编号与名称必填');
    }
    if (!dto.requirement?.trim()) {
      throw new BadRequestException('特性规范/公差要求必填');
    }
    this.validateStructuredFields(dto);
    const revision = await this.prisma.productRevision.findUnique({
      where: { id: dto.productRevisionId },
    });
    if (!revision) {
      throw new NotFoundException('产品版本不存在');
    }
    const duplicated = await this.prisma.productCharacteristic.findFirst({
      where: {
        productRevisionId: dto.productRevisionId,
        characteristicNo: dto.characteristicNo.trim(),
      },
    });
    if (duplicated) {
      throw new BadRequestException(`特性编号 ${dto.characteristicNo} 已存在`);
    }

    const characteristic = await this.prisma.productCharacteristic.create({
      data: {
        productRevisionId: dto.productRevisionId,
        characteristicNo: dto.characteristicNo.trim(),
        name: dto.name.trim(),
        type: dto.type || 'PRODUCT',
        category: dto.category || 'GENERAL',
        requirement: dto.requirement,
        inspectionMethod: dto.inspectionMethod,
        samplePlan: dto.samplePlan,
        source: dto.source || 'INTERNAL',
        operationNo: dto.operationNo,
        dataType: dto.dataType || 'VARIABLE',
        nominalValue: dto.nominalValue ?? null,
        upperLimit: dto.upperLimit ?? null,
        lowerLimit: dto.lowerLimit ?? null,
        unit: dto.unit,
        sampleSize: dto.sampleSize ?? null,
        gaugeId: dto.gaugeId || null,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_CHARACTERISTIC',
      'ProductCharacteristic',
      characteristic.id,
      null,
      dto,
    );
    return characteristic;
  }

  async updateCharacteristic(id: string, dto: UpdateCharacteristicDto, userId: string) {
    const existing = await this.prisma.productCharacteristic.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('产品特性不存在');
    }
    if (dto.characteristicNo && dto.characteristicNo !== existing.characteristicNo) {
      const duplicated = await this.prisma.productCharacteristic.findFirst({
        where: {
          productRevisionId: existing.productRevisionId,
          characteristicNo: dto.characteristicNo,
        },
      });
      if (duplicated) {
        throw new BadRequestException(`特性编号 ${dto.characteristicNo} 已存在`);
      }
    }

    this.validateStructuredFields({
      dataType: dto.dataType ?? existing.dataType,
      sampleSize: dto.sampleSize !== undefined ? dto.sampleSize : existing.sampleSize,
      lowerLimit: dto.lowerLimit !== undefined ? dto.lowerLimit : existing.lowerLimit,
      upperLimit: dto.upperLimit !== undefined ? dto.upperLimit : existing.upperLimit,
      nominalValue: dto.nominalValue !== undefined ? dto.nominalValue : existing.nominalValue,
    });

    const updated = await this.prisma.productCharacteristic.update({
      where: { id },
      data: dto,
    });
    await this.auditService.log(
      userId,
      'UPDATE_CHARACTERISTIC',
      'ProductCharacteristic',
      id,
      existing as any,
      dto,
    );
    return updated;
  }

  async deleteCharacteristic(id: string, userId: string) {
    const existing = await this.prisma.productCharacteristic.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('产品特性不存在');
    }
    await this.prisma.productCharacteristic.delete({ where: { id } });
    await this.auditService.log(
      userId,
      'DELETE_CHARACTERISTIC',
      'ProductCharacteristic',
      id,
      existing as any,
      null,
    );
    return { success: true };
  }
}