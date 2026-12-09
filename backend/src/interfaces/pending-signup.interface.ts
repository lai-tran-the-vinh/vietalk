export interface PendingSignupInterface {
    id: string;
    email: string;
    username: string;
    hashedPassword: string;
    displayName: string;
    otpHash: string;
    otpExpiresAt: Date;
    lastSentAt: Date;
    resendCount: number;
    attempts: number;
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
}

export default PendingSignupInterface;
