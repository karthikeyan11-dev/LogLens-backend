import { uploadAndParseLogFileService } from '../service/logFile.service';
import type { TypedRequest } from '../types/api';
import type { TypedNext, TypedResponse } from '../types/express';
import { AppError } from '../utils/AppError';

export const uploadLogFile = async (
  req: TypedRequest['uploadLogFile'],
  res: TypedResponse<'uploadLogFile'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }

    const rawFile = Array.isArray(req.files) ? req.files[0] : req.file;
    const summary = await uploadAndParseLogFileService({
      ownerId: req.authUser.id,
      file: rawFile,
    });

    res.status(201).json(summary);
  } catch (err: unknown) {
    next(err);
  }
};
