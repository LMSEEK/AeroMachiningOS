import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';

export interface CreateDocumentDto {
  productRevisionId: string;
  docType: string;
  docNo: string;
  revision: string;
  fileName: string;
  filePath: string;
}

export interface UpdateDocumentDto {
  docType?: string;
  docNo?: string;
  revision?: string;
  fileName?: string;
  filePath?: string;
  status?: string;
}

export interface CreateBomDto {
  productRevisionId: string;
  bomNo: string;
  bomType: string;
  revision: string;
}

export interface CreateBomItemDto {
  bomId: string;
  materialId: string;
  quantity: number;
  unit: string;
  remark?: string;
}

export interface CreateRoutingDto {
  productRevisionId: string;
  routingNo: string;
  revision: string;
}

export interface CreateOperationDto {
  routingId: string;
  operationNo: string;
  name: string;
  sequenceNo: number;
  workCenter?: string;
  standardHours?: number;
  isOutsourcing?: boolean;
  inspectionRequired?: boolean;
  equipmentRequired?: string;
}

@Injectable()
export class EngineeringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async createDocument(dto: CreateDocumentDto, userId: string) {
    const productRevision = await this.prisma.productRevision.findUnique({ where: { id: dto.productRevisionId } });
    if (!productRevision) {
      throw new NotFoundException('产品版本不存在');
    }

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

  async findDocuments(productRevisionId?: string) {
    const where: any = {};
    if (productRevisionId) where.productRevisionId = productRevisionId;

    return this.prisma.engineeringDocument.findMany({
      where,
      include: { productRevision: { include: { product: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findDocument(id: string) {
    const document = await this.prisma.engineeringDocument.findUnique({
      where: { id },
      include: { productRevision: { include: { product: true } } },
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
      data: { status: 'RELEASED', releasedAt: new Date() },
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

  async createBom(dto: CreateBomDto, userId: string) {
    const productRevision = await this.prisma.productRevision.findUnique({ where: { id: dto.productRevisionId } });
    if (!productRevision) {
      throw new NotFoundException('产品版本不存在');
    }

    const existingBom = await this.prisma.bom.findUnique({ where: { bomNo: dto.bomNo } });
    if (existingBom) {
      throw new ConflictException('BOM编号已存在');
    }

    const bom = await this.prisma.bom.create({
      data: dto,
    });

    await this.auditService.log(
      userId,
      'CREATE_BOM',
      'Bom',
      bom.id,
      null,
      dto,
    );

    return bom;
  }

  async findBoms(productRevisionId?: string) {
    const where: any = {};
    if (productRevisionId) where.productRevisionId = productRevisionId;

    return this.prisma.bom.findMany({
      where,
      include: { productRevision: { include: { product: true } }, items: { include: { Material: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findBom(id: string) {
    const bom = await this.prisma.bom.findUnique({
      where: { id },
      include: { productRevision: { include: { product: true } }, items: { include: { Material: true } } },
    });
    if (!bom) {
      throw new NotFoundException('BOM不存在');
    }
    return bom;
  }

  async addBomItem(dto: CreateBomItemDto, userId: string) {
    const bom = await this.prisma.bom.findUnique({ where: { id: dto.bomId } });
    if (!bom) {
      throw new NotFoundException('BOM不存在');
    }

    const material = await this.prisma.material.findUnique({ where: { id: dto.materialId } });
    if (!material) {
      throw new NotFoundException('物料不存在');
    }

    const bomItem = await this.prisma.bomItem.create({
      data: dto,
    });

    await this.auditService.log(
      userId,
      'ADD_BOM_ITEM',
      'BomItem',
      bomItem.id,
      null,
      dto,
    );

    return bomItem;
  }

  async createRouting(dto: CreateRoutingDto, userId: string) {
    const productRevision = await this.prisma.productRevision.findUnique({ where: { id: dto.productRevisionId } });
    if (!productRevision) {
      throw new NotFoundException('产品版本不存在');
    }

    const existingRouting = await this.prisma.routing.findUnique({ where: { routingNo: dto.routingNo } });
    if (existingRouting) {
      throw new ConflictException('工艺路线编号已存在');
    }

    const routing = await this.prisma.routing.create({
      data: dto,
    });

    await this.auditService.log(
      userId,
      'CREATE_ROUTING',
      'Routing',
      routing.id,
      null,
      dto,
    );

    return routing;
  }

  async findRoutings(productRevisionId?: string) {
    const where: any = {};
    if (productRevisionId) where.productRevisionId = productRevisionId;

    return this.prisma.routing.findMany({
      where,
      include: { productRevision: { include: { product: true } }, operations: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findRouting(id: string) {
    const routing = await this.prisma.routing.findUnique({
      where: { id },
      include: { productRevision: { include: { product: true } }, operations: true },
    });
    if (!routing) {
      throw new NotFoundException('工艺路线不存在');
    }
    return routing;
  }

  async addOperation(dto: CreateOperationDto, userId: string) {
    const routing = await this.prisma.routing.findUnique({ where: { id: dto.routingId } });
    if (!routing) {
      throw new NotFoundException('工艺路线不存在');
    }

    const operation = await this.prisma.operation.create({
      data: dto,
    });

    await this.auditService.log(
      userId,
      'ADD_OPERATION',
      'Operation',
      operation.id,
      null,
      dto,
    );

    return operation;
  }

  async releaseRouting(id: string, userId: string) {
    const routing = await this.prisma.routing.findUnique({ where: { id } });
    if (!routing) {
      throw new NotFoundException('工艺路线不存在');
    }

    await this.prisma.routing.update({
      where: { id },
      data: { status: 'RELEASED' },
    });

    await this.auditService.log(
      userId,
      'RELEASE_ROUTING',
      'Routing',
      id,
      { status: routing.status },
      { status: 'RELEASED' },
    );

    return this.findRouting(id);
  }
}