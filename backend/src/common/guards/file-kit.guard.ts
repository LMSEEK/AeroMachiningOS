import { CanActivate, ExecutionContext, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class FileKitGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const workOrderId = request.params?.id;

    if (!workOrderId) return true;

    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id: workOrderId },
      include: {
        productionOrder: {
          include: { productRevision: { include: { documents: true } } },
        },
      },
    });

    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }

    const productRevision = workOrder.productionOrder?.productRevision;
    if (!productRevision) {
      return true;
    }

    const requiredDocs = productRevision.documents.filter((d) => d.isRequired);
    if (requiredDocs.length === 0) {
      return true;
    }

    const notReleased = requiredDocs.filter(
      (d) => d.status !== 'RELEASED' && d.status !== 'ACTIVE',
    );

    const missing = requiredDocs.filter((d) => !d.filePath || d.filePath.trim() === '');

    if (notReleased.length > 0 || missing.length > 0) {
      const problems: string[] = [];

      if (notReleased.length > 0) {
        problems.push(
          ...notReleased.map((d) => `文档 ${d.documentNo}(${d.name}) 状态为 ${d.status}，需要 RELEASED`),
        );
      }

      if (missing.length > 0) {
        problems.push(
          ...missing.map((d) => `文档 ${d.documentNo}(${d.name}) 未上传文件`),
        );
      }

      throw new BadRequestException(
        `文件未齐套，无法开工。缺失/未释放的必要文档:\n${problems.join('\n')}`,
      );
    }

    return true;
  }
}
