export type EmailMessage = {
  readonly to: string;
  readonly toName: string;
  readonly subject: string;
  readonly html: string;
};

export type EmailProvider = {
  readonly send: (message: EmailMessage) => Promise<void>;
};
