import type { UserRole } from '../constants/roles';

export {
  checkEmail,
  forgotPassword,
  getMe,
  loginUser,
  registerUser,
  resetPassword,
  verifyOtp,
} from '../controller/auth.controller';
export { getHealth } from '../controller/health.controller';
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

export const roleRegistry: Record<string, UserRole[]> = {};
