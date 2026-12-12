import { getModelForClass, index, modelOptions, prop, type Ref } from '@typegoose/typegoose';

import { UserRole } from '../constants/roles';

@modelOptions({
  schemaOptions: {
    collection: 'users',
    timestamps: true,
  },
})
@index({ role: 1, isActive: 1, createdAt: -1 })
export class User {
  @prop({ required: true, unique: true, lowercase: true, trim: true, type: () => String })
  public email!: string;

  @prop({ required: true, trim: true, maxlength: 120, type: () => String })
  public name!: string;

  // Excluded from default queries so password hashes are never leaked accidentally.
  @prop({ required: true, select: false, type: () => String })
  public passwordHash!: string;

  @prop({ required: true, enum: UserRole, default: UserRole.USER, type: () => String })
  public role!: UserRole;

  @prop({ required: true, default: true, type: () => Boolean })
  public isActive!: boolean;

  @prop({ default: null, type: () => Date })
  public deactivatedAt!: Date | null;

  @prop({ ref: () => User, default: null })
  public deactivatedBy!: Ref<User> | null;

  @prop({ default: null, type: () => Date })
  public lastLoginAt!: Date | null;

  public createdAt!: Date;
  public updatedAt!: Date;
}

export const UserModel = getModelForClass(User);
