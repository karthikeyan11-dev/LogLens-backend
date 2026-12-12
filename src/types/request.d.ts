type AuthUserContext = {
  id: string;
  email: string;
  role: import('../constants/roles').UserRole;
  isActive: boolean;
};

declare namespace Express {
  interface Request {
    authUser?: AuthUserContext;
  }
}
