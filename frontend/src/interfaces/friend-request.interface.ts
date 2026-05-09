import type { UserInterface } from './user.interface';

export interface FriendRequestInterface {
  _id: string;
  from?: UserInterface | string;
  to?: UserInterface | string;
  message?: string;
  createdAt: Date | string | number;
  updatedAt?: Date | string | number;
}
