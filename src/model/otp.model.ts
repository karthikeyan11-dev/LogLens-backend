import { getModelForClass, index, modelOptions, prop } from '@typegoose/typegoose';

import { OtpPurpose } from '../constants/otp';

@modelOptions({
  schemaOptions: {
    collection: 'otps',
    timestamps: { createdAt: true, updatedAt: false },
  },
})
@index({ email: 1, purpose: 1, createdAt: -1 })
@index({ resetTokenHash: 1, purpose: 1 })
// MongoDB TTL index automatically purges expired OTP documents.
@index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
export class Otp {
  @prop({ required: true, lowercase: true, trim: true, type: () => String })
  public email!: string;

  @prop({ required: true, type: () => String })
  public otpHash!: string;

  @prop({
    required: true,
    enum: OtpPurpose,
    default: OtpPurpose.PASSWORD_RESET,
    type: () => String,
  })
  public purpose!: OtpPurpose;

  @prop({ required: true, type: () => Date })
  public expiresAt!: Date;

  @prop({ required: true, default: 0, min: 0, type: () => Number })
  public attempts!: number;

  @prop({ default: null, type: () => Date })
  public verifiedAt!: Date | null;

  @prop({ default: null, type: () => String })
  public resetTokenHash!: string | null;

  @prop({ default: null, type: () => Date })
  public resetTokenExpiresAt!: Date | null;

  @prop({ default: null, type: () => Date })
  public usedAt!: Date | null;

  public createdAt!: Date;
}

export const OtpModel = getModelForClass(Otp);
