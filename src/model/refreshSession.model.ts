import { getModelForClass, index, modelOptions, prop, type Ref } from '@typegoose/typegoose';

import { User } from './user.model';

@modelOptions({
  schemaOptions: {
    collection: 'refresh_sessions',
    timestamps: { createdAt: true, updatedAt: false },
  },
})
@index({ tokenHash: 1 }, { unique: true })
@index({ userId: 1, revokedAt: 1 })
// MongoDB TTL index automatically purges expired refresh sessions.
@index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
export class RefreshSession {
  @prop({ required: true, ref: () => User })
  public userId!: Ref<User>;

  @prop({ required: true, type: () => String })
  public tokenHash!: string;

  @prop({ required: true, type: () => Date })
  public expiresAt!: Date;

  @prop({ default: null, type: () => Date })
  public revokedAt!: Date | null;

  @prop({ default: null, type: () => String })
  public replacedByTokenHash!: string | null;

  public createdAt!: Date;
}

export const RefreshSessionModel = getModelForClass(RefreshSession);
