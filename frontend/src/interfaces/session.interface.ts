export interface SessionInterface {
  _id: string;
  userId: string;
  refreshToken: string;
  expiresAt: Date | string;
  createdAt: Date | string;
  updatedAt?: Date | string;
}
