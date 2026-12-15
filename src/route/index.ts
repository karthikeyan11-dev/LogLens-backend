import { UserRole } from '../constants/roles';

export {
  getAdminMetrics,
  listAdminUsers,
  updateAdminUserStatus,
} from '../controller/admin.controller';
export {
  checkEmail,
  forgotPassword,
  getMe,
  loginUser,
  logoutUser,
  refreshToken,
  registerUser,
  resetPassword,
  sendSignupOtp,
  verifyOtp,
  verifySignupOtp,
} from '../controller/auth.controller';
export {
  listAdminInquiries,
  submitContactInquiry,
  updateAdminInquiryStatus,
} from '../controller/contactInquiry.controller';
export { getHealth } from '../controller/health.controller';
export {
  exportLogFileCsv,
  getFileAnalytics,
  getWorkspaceAnalytics,
  listFileErrorGroups,
} from '../controller/logAnalytics.controller';
export {
  listAllLogEntries,
  listLogEntryLoggers,
  listLogFileEntries,
} from '../controller/logEntry.controller';
export {
  deleteLogFile,
  getLogFileById,
  listLogFiles,
  uploadLogFile,
} from '../controller/logFile.controller';

export const roleRegistry: Record<string, UserRole[]> = {
  listAdminUsers: [UserRole.SUPER_ADMIN],
  updateAdminUserStatus: [UserRole.SUPER_ADMIN],
  getAdminMetrics: [UserRole.SUPER_ADMIN],
  listAdminInquiries: [UserRole.SUPER_ADMIN],
  updateAdminInquiryStatus: [UserRole.SUPER_ADMIN],
};
