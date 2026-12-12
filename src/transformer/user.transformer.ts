import type { UserProfileDto } from '../dto/auth/auth.dto';
import type { SafeUserRecord } from '../repo/user.repo';

export const toUserProfileDto = (user: SafeUserRecord): UserProfileDto => ({
  id: user._id.toString(),
  email: user.email,
  name: user.name,
  role: user.role,
  isActive: user.isActive,
  lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
  createdAt: user.createdAt.toISOString(),
});
