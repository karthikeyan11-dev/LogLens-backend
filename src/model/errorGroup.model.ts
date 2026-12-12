import { getModelForClass, index, modelOptions, prop, type Ref } from '@typegoose/typegoose';

import { LogSeverity } from '../constants/log';
import { LogFile } from './logFile.model';
import { User } from './user.model';

@modelOptions({
  schemaOptions: {
    collection: 'error_groups',
    timestamps: true,
  },
})
@index({ logFileId: 1, fingerprint: 1 }, { unique: true })
@index({ logFileId: 1, ownerId: 1, occurrenceCount: -1 })
export class ErrorGroup {
  @prop({ ref: () => LogFile, required: true })
  public logFileId!: Ref<LogFile>;

  @prop({ ref: () => User, required: true })
  public ownerId!: Ref<User>;

  @prop({ required: true, type: () => String })
  public fingerprint!: string;

  @prop({ required: true, type: () => String })
  public normalizedMessage!: string;

  @prop({ required: true, type: () => String })
  public sampleRawMessage!: string;

  @prop({ required: true, enum: LogSeverity, type: () => String })
  public severity!: LogSeverity;

  @prop({ required: true, min: 1, type: () => Number })
  public occurrenceCount!: number;

  @prop({ default: null, type: () => Date })
  public firstSeenAt!: Date | null;

  @prop({ default: null, type: () => Date })
  public lastSeenAt!: Date | null;

  public createdAt!: Date;
  public updatedAt!: Date;
}

export const ErrorGroupModel = getModelForClass(ErrorGroup);
