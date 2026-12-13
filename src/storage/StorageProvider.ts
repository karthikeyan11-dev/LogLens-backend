export type ObjectMetadata = {
  readonly contentType: string;
  readonly size: number;
};

export type StorageProvider = {
  buildPath(fileName: string, directory: string): string;
  uploadObject(path: string, body: Buffer, contentType: string): Promise<void>;
  downloadObject(path: string): Promise<Buffer>;
  objectExists(path: string): Promise<boolean>;
  deleteObject(path: string): Promise<void>;
};
