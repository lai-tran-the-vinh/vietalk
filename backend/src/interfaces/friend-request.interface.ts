import mongoose, { Document } from 'mongoose';

interface FriendRequestInterface extends Document {
    from: mongoose.Types.ObjectId;
    to: mongoose.Types.ObjectId;
    messsage: string;
}

export default FriendRequestInterface;
