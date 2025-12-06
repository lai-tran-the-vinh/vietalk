import mongoose from 'mongoose';

const friendSchema = new mongoose.Schema(
    {
        userA: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        userB: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
    },
    { timestamps: true }
);

friendSchema.pre('save', function (next) {
    const userA = this.userA.toString();
    const userB = this.userB.toString();

    if (userA > userB) {
        this.userA = new mongoose.Types.ObjectId(userB);
        this.userB = new mongoose.Types.ObjectId(userA);
    }

    next();
});

friendSchema.index({ userA: 1, userB: 1 }, { unique: true });

const FriendModel =
    mongoose.models.FriendModel || mongoose.model('Friend', friendSchema);

export default FriendModel;
