export interface FriendRequestInterface {
    _id: string;
    from: string;
    to: string;
    message: string;
    createdAt: Date;
    updatedAt: Date;
}

export default FriendRequestInterface;
