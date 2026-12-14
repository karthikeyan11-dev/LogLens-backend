import type { AdminUserSummaryDto } from '../dto/admin/admin.dto';
import type { SafeUserRecord } from '../repo/user.repo';

export const toAdminUserSummaryDto = (user: SafeUserRecord): AdminUserSummaryDto => ({
  id: user._id.toString(),
  email: user.email,
  name: user.name,
  role: user.role,
  isActive: user.isActive,
  deactivatedAt: user.deactivatedAt ? user.deactivatedAt.toISOString() : null,
  lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
  createdAt: user.createdAt.toISOString(),
});
