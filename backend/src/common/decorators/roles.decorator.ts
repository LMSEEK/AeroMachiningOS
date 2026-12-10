import { SetMetadata } from '@nestjs/common';
import { ROLES_KEY } from '../guards/roles.guard';

/**
 * 角色守卫装饰器：限定接口仅允许指定角色访问。
 * 与 RolesGuard 配合，例如 @Roles('ADMIN')。
 */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
