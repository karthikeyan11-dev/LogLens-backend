import type { UserRole } from '../constants/roles';

export { getMe, loginUser, registerUser } from '../controller/auth.controller';
export { getHealth } from '../controller/health.controller';

export const roleRegistry: Record<string, UserRole[]> = {};
