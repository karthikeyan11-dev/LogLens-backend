import type { components } from '../../types/api';

export type UserProfileDto = components['schemas']['UserProfile'];
export type RegisterRequestDto = components['schemas']['RegisterRequest'];
export type CheckEmailRequestDto = components['schemas']['CheckEmailRequest'];
export type LoginRequestDto = components['schemas']['LoginRequest'];
export type RefreshTokenRequestDto = components['schemas']['RefreshTokenRequest'];
export type LogoutRequestDto = components['schemas']['LogoutRequest'];
export type AuthResponseDto = components['schemas']['AuthResponse'];
export type ForgotPasswordRequestDto = components['schemas']['ForgotPasswordRequest'];
export type VerifyOtpRequestDto = components['schemas']['VerifyOtpRequest'];
export type VerifyOtpResponseDto = components['schemas']['VerifyOtpResponse'];
export type ResetPasswordRequestDto = components['schemas']['ResetPasswordRequest'];
export type SendSignupOtpRequestDto = components['schemas']['SendSignupOtpRequest'];
export type VerifySignupOtpResponseDto = components['schemas']['VerifySignupOtpResponse'];
