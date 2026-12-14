import {
  getModelForClass,
  index,
  modelOptions,
  prop,
  type Ref,
  Severity,
} from '@typegoose/typegoose';

import { ProcessingStatus } from '../constants/log';
import { User } from './user.model';

@modelOptions({
  schemaOptions: { _id: false },
})
export class SeverityCounts {
  @prop({ required: true, default: 0, min: 0, type: () => Number })
  public error!: number;

  @prop({ required: true, default: 0, min: 0, type: () => Number })
  public warn!: number;

  @prop({ required: true, default: 0, min: 0, type: () => Number })
  public info!: number;

  @prop({ required: true, default: 0, min: 0, type: () => Number })
  public debug!: number;

  @prop({ required: true, default: 0, min: 0, type: () => Number })
  public trace!: number;

  @prop({ required: true, default: 0, min: 0, type: () => Number })
  public fatal!: number;

  @prop({ required: true, default: 0, min: 0, type: () => Number })
  public unknown!: number;
}

@modelOptions({
  schemaOptions: {
    collection: 'log_files',
    timestamps: true,
  },
  options: {
    allowMixed: Severity.ALLOW,
  },
})
@index({ ownerId: 1, createdAt: -1 })
@index({ ownerId: 1, createdAt: -1, _id: -1 })
@index({ ownerId: 1, processingStatus: 1, createdAt: -1, _id: -1 })
@index({ _id: 1, ownerId: 1 })
@index({ processingStatus: 1, createdAt: -1 })
export class LogFile {
  @prop({ ref: () => User, required: true, index: true })
  public ownerId!: Ref<User>;

  @prop({ required: true, trim: true, maxlength: 255, type: () => String })
  public originalFilename!: string;

  @prop({ required: true, trim: true, type: () => String })
  public mimeType!: string;

  @prop({ required: true, min: 0, type: () => Number })
  public fileSizeBytes!: number;

  @prop({
    required: true,
    enum: ProcessingStatus,
    default: ProcessingStatus.PENDING,
    type: () => String,
  })
  public processingStatus!: ProcessingStatus;

  @prop({ default: null, type: () => String })
  public processingError!: string | null;

  @prop({ required: true, default: 0, min: 0, type: () => Number })
  public totalLineCount!: number;

  @prop({ required: true, default: 0, min: 0, type: () => Number })
  public parsedEntryCount!: number;

  @prop({ required: true, default: 0, min: 0, type: () => Number })
  public malformedLineCount!: number;

  @prop({ required: true, default: () => ({}), type: () => SeverityCounts })
  public severityCounts!: SeverityCounts;

  @prop({ required: true, default: () => [], type: () => [String] })
  public loggers!: string[];

  @prop({ default: null, type: () => Date })
  public earliestTimestamp!: Date | null;

  @prop({ default: null, type: () => Date })
  public latestTimestamp!: Date | null;

  @prop({ default: null, type: () => Date })
  public processedAt!: Date | null;

  public createdAt!: Date;
  public updatedAt!: Date;
}

export const LogFileModel = getModelForClass(LogFile);
