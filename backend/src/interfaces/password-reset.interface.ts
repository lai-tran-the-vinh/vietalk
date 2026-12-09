export interface PasswordResetInterface {
    id: string;
    userId: string;
    email: string;
    otpHash: string;
    otpExpiresAt: Date;
    lastSentAt: Date;
    resendCount: number;
    attempts: number;
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
}

export default PasswordResetInterface;
