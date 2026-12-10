import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';

export interface CreateEmployeeDto {
  employeeNo: string;
  name: string;
  department: string;
  position: string;
  status?: string;
}

export interface UpdateEmployeeDto {
  name?: string;
  department?: string;
  position?: string;
  status?: string;
}

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateEmployeeDto, userId: string) {
    const existing = await this.prisma.employee.findUnique({
      where: { employeeNo: dto.employeeNo },
    });
    if (existing) {
      throw new ConflictException('工号已存在');
    }

    const employee = await this.prisma.employee.create({
      data: {
        employeeNo: dto.employeeNo,
        name: dto.name,
        department: dto.department,
        position: dto.position,
        status: dto.status || 'ACTIVE',
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_EMPLOYEE',
      'Employee',
      employee.id,
      null,
      { employeeNo: employee.employeeNo, name: employee.name },
    );

    return employee;
  }

  async findAll(department?: string, status?: string) {
    return this.prisma.employee.findMany({
      where: {
        ...(department ? { department } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { employeeNo: 'asc' },
    });
  }

  async findOne(id: string) {
    const employee = await this.prisma.employee.findUnique({ where: { id } });
    if (!employee) {
      throw new NotFoundException('员工不存在');
    }
    return employee;
  }

  async update(id: string, dto: UpdateEmployeeDto, userId: string) {
    const employee = await this.prisma.employee.findUnique({ where: { id } });
    if (!employee) {
      throw new NotFoundException('员工不存在');
    }

    const oldValue = {
      name: employee.name,
      department: employee.department,
      position: employee.position,
      status: employee.status,
    };

    const updated = await this.prisma.employee.update({
      where: { id },
      data: {
        name: dto.name,
        department: dto.department,
        position: dto.position,
        status: dto.status,
      },
    });

    await this.auditService.log(
      userId,
      'UPDATE_EMPLOYEE',
      'Employee',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async delete(id: string, userId: string) {
    const employee = await this.prisma.employee.findUnique({ where: { id } });
    if (!employee) {
      throw new NotFoundException('员工不存在');
    }

    await this.prisma.employee.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });

    await this.auditService.log(
      userId,
      'DELETE_EMPLOYEE',
      'Employee',
      id,
      { employeeNo: employee.employeeNo, name: employee.name },
      null,
    );

    return { message: '员工已停用' };
  }
}
