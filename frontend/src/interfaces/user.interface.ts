export interface UserInterface {
  _id: string;
  username: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  coverUrl?: string;
  lastOnlineAt?: Date | string;
  bio?: string;
  phone?: string;
  createdAt?: Date | string | number;
  updatedAt?: Date | string | number;
}
