import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true, trim: true, lowercase: true },
    hashedPassword: { type: String, required: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    displayName: { type: String, required: true, trim: true },
    avatarUrl: { type: String }, // Link CDN để hiển thị hình
    avatarId: { type: String }, // Cloudinary public_id để xóa hình
    bio: { type: String, maxLength: 500 },
    phone: { type: String, sparse: true /* Có thể null nhưng nếu có thì phải unique */ },
}, { timestamps: true });

const User = mongoose.models.User || mongoose.model('User', userSchema);

export default User;
