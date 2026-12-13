import fs from 'node:fs/promises';
import path from 'node:path';

import { AppError } from '../../utils/AppError';
import type { StorageProvider } from '../StorageProvider';

export class LocalStorageProvider implements StorageProvider {
  private readonly rootDir: string;

  public constructor(localDir: string) {
    this.rootDir = path.resolve(localDir);
  }

  public buildPath(fileName: string, directory: string): string {
    const safeName = path.basename(fileName).trim();
    const safeDir = directory.replace(/^\/+|\/+$/g, '');
    return `${safeDir}/${safeName}`;
  }

  public async uploadObject(
    storagePath: string,
    body: Buffer,
    _contentType: string,
  ): Promise<void> {
    const fullPath = this.resolveSafePath(storagePath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, body);
  }

  public async downloadObject(storagePath: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(storagePath);
    try {
      return await fs.readFile(fullPath);
    } catch {
      throw AppError.notFound('Stored log file not found');
    }
  }

  public async objectExists(storagePath: string): Promise<boolean> {
    const fullPath = this.resolveSafePath(storagePath);
    try {
      await fs.access(fullPath);
      return true;
    } catch {
      return false;
    }
  }

  public async deleteObject(storagePath: string): Promise<void> {
    const fullPath = this.resolveSafePath(storagePath);
    await fs.rm(fullPath, { force: true });
  }

  private resolveSafePath(storagePath: string): string {
    const resolved = path.resolve(this.rootDir, storagePath);
    if (!resolved.startsWith(`${this.rootDir}${path.sep}`)) {
      throw AppError.badRequest('Invalid storage path');
    }
    return resolved;
  }
}
