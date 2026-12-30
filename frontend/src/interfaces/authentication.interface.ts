import type { UserInterface } from './user.interface';

export type AvailabilityStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

export interface FieldAvailabilityCheck {
  valid: boolean;
  available: boolean;
  message?: string;
}

export interface AvailabilityResponse {
  username?: FieldAvailabilityCheck;
  email?: FieldAvailabilityCheck;
}

export interface SignupOtpRequestPayload {
  username: string;
  password: string;
  email: string;
  firstName: string;
  lastName: string;
}

export interface SignupOtpResponse {
  message: string;
  email: string;
  cooldownSeconds: number;
  otpExpiresInSeconds: number;
  devFallback?: boolean;
}

export interface SignupOtpActionResult {
  ok: boolean;
  data?: SignupOtpResponse;
  retryAfter?: number;
  message?: string;
}

export interface VerifySignupOtpPayload {
  email: string;
  otp: string;
}

export interface VerifySignupOtpResult {
  ok: boolean;
  message?: string;
}

export interface UpdateProfilePayload {
  displayName: string;
  bio?: string;
  phone?: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface ResetPasswordWithOtpPayload {
  email: string;
  otp: string;
  newPassword: string;
}

export type E2EEStatus = 'idle' | 'ready' | 'needs_restore';

export interface PgpKeyBackupData {
  encryptedPrivateKey: string;
  salt: string;
  iv: string;
  version: number;
  updatedAt: string | null;
}

export interface PgpKeyBackupResponse {
  hasBackup: boolean;
  backup: PgpKeyBackupData | null;
  pgpPublicKey: string | null;
}

export interface SavePgpKeyBackupPayload {
  encryptedPrivateKey: string;
  salt: string;
  iv: string;
  version?: number;
  pgpPublicKey?: string;
}

export interface AuthenticationStoreInterface {
  accessToken: string | null;
  user: UserInterface | null;
  loading: boolean;
  e2eeStatus: E2EEStatus;
  hasE2eeBackup: boolean;
  e2eeBackupUpdatedAt: string | null;

  setAccessToken: (accessToken: string) => void;
  clearState: () => void;

  requestSignupOtp: (payload: SignupOtpRequestPayload) => Promise<SignupOtpActionResult>;
  resendSignupOtp: (email: string) => Promise<SignupOtpActionResult>;
  verifySignupOtp: (payload: VerifySignupOtpPayload) => Promise<VerifySignupOtpResult>;
  requestPasswordResetOtp: (email: string) => Promise<SignupOtpActionResult>;
  resendPasswordResetOtp: (email: string) => Promise<SignupOtpActionResult>;
  resetPasswordWithOtp: (payload: ResetPasswordWithOtpPayload) => Promise<VerifySignupOtpResult>;
  updateAvatar: (file: File) => Promise<boolean>;
  deleteAvatar: () => Promise<boolean>;
  updateCover: (file: File) => Promise<boolean>;
  deleteCover: () => Promise<boolean>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<boolean>;
  changePassword: (payload: ChangePasswordPayload) => Promise<boolean>;

  backupE2eeKey: (pin: string) => Promise<boolean>;
  restoreE2eeKey: (pin: string) => Promise<VerifySignupOtpResult>;
  resetE2eeKey: () => Promise<boolean>;
  deleteE2eeBackup: () => Promise<boolean>;

  signup: (
    username: string,
    password: string,
    email: string,
    firstName: string,
    lastName: string,
    avatarUrl?: string,
  ) => Promise<boolean>;

  signin: (username: string, password: string) => Promise<boolean>;
  signout: () => Promise<void>;
  getUserInformation: () => Promise<void>;
  refresh: () => Promise<void>;
}
