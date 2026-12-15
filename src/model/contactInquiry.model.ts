import { getModelForClass, index, modelOptions, prop } from '@typegoose/typegoose';
import type { Types } from 'mongoose';

import { ContactCategory, ContactStatus } from '../constants/contact';

@index({ status: 1, createdAt: -1 })
@index({ category: 1, createdAt: -1 })
@index({ createdAt: -1 })
@modelOptions({
  schemaOptions: {
    collection: 'contactinquiries',
    timestamps: true,
  },
})
export class ContactInquiry {
  public _id!: Types.ObjectId;

  @prop({ required: true, trim: true, type: () => String })
  public name!: string;

  @prop({ required: true, lowercase: true, trim: true, type: () => String })
  public email!: string;

  @prop({ required: true, enum: ContactCategory, type: () => String })
  public category!: ContactCategory;

  @prop({ required: true, trim: true, type: () => String })
  public subject!: string;

  @prop({ required: true, trim: true, type: () => String })
  public message!: string;

  @prop({
    required: true,
    enum: ContactStatus,
    type: () => String,
    default: ContactStatus.OPEN,
  })
  public status!: ContactStatus;

  @prop({ required: false, default: null, type: () => Date })
  public resolvedAt?: Date | null;

  public createdAt!: Date;
  public updatedAt!: Date;
}

export const ContactInquiryModel = getModelForClass(ContactInquiry);
