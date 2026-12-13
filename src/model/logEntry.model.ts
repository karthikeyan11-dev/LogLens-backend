import { getModelForClass, index, modelOptions, prop, type Ref } from '@typegoose/typegoose';

import { LogSeverity } from '../constants/log';
import { LogFile } from './logFile.model';
import { User } from './user.model';

@modelOptions({
  schemaOptions: {
    collection: 'log_entries',
    timestamps: { createdAt: true, updatedAt: false },
  },
})
@index({ logFileId: 1, ownerId: 1, lineNumber: 1 })
@index({ logFileId: 1, ownerId: 1, timestamp: -1, _id: -1 })
@index({ logFileId: 1, ownerId: 1, timestamp: -1, lineNumber: -1 })
@index({ logFileId: 1, ownerId: 1, severity: 1, timestamp: -1, _id: -1 })
@index({ logFileId: 1, ownerId: 1, severity: 1, timestamp: -1, lineNumber: -1 })
@index({ logFileId: 1, ownerId: 1, fingerprint: 1, lineNumber: 1 })
@index({ logFileId: 1, ownerId: 1, isMalformed: 1, lineNumber: 1 })
@index({ ownerId: 1, timestamp: -1, _id: -1 })
@index({ ownerId: 1, severity: 1, timestamp: -1, _id: -1 })
@index({ ownerId: 1, isMalformed: 1, timestamp: -1, _id: -1 })
@index({ ownerId: 1, fingerprint: 1, timestamp: -1, _id: -1 })
// Disable language stemming/stop-words so log tokens like "to", "not", "error" remain searchable.
@index({ message: 'text', rawContent: 'text' }, { default_language: 'none' })
export class LogEntry {
  @prop({ ref: () => LogFile, required: true })
  public logFileId!: Ref<LogFile>;

  // Denormalized owner reference for defense-in-depth tenant isolation on all entry queries.
  @prop({ ref: () => User, required: true })
  public ownerId!: Ref<User>;

  @prop({ required: true, min: 1, type: () => Number })
  public lineNumber!: number;

  // Tracks the final line when multiline stack traces/continuations attach to this entry.
  @prop({ required: true, min: 1, type: () => Number })
  public endLineNumber!: number;

  @prop({ default: null, type: () => Date })
  public timestamp!: Date | null;

  @prop({ enum: LogSeverity, default: null, type: () => String })
  public severity!: LogSeverity | null;

  @prop({ default: null, type: () => String })
  public rawSeverity!: string | null;

  @prop({ default: '', type: () => String })
  public message!: string;

  @prop({ required: true, type: () => String })
  public rawContent!: string;

  @prop({ default: null, type: () => String })
  public logger!: string | null;

  @prop({ default: null, type: () => String })
  public thread!: string | null;

  @prop({ default: null, type: () => String })
  public normalizedMessage!: string | null;

  @prop({ default: null, type: () => String })
  public fingerprint!: string | null;

  @prop({ required: true, default: false, type: () => Boolean })
  public isMalformed!: boolean;

  @prop({ default: null, type: () => String })
  public parseErrorReason!: string | null;

  public createdAt!: Date;
}

export const LogEntryModel = getModelForClass(LogEntry);
