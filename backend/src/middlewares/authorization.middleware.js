import jwt from "jsonwebtoken";
import User from "../models/user.model.js";

const protectedRoute = async (req, res, next) => {
    try {
        // Lấy token từ header
        const header = req.headers['authorization'];
        const accessToken = header && header.split(' ')[1];
        if (!accessToken) {
            return res.status(401).json({ message: 'Không tìm thấy token.' });
        }

        // Xác nhận token hợp lệ
        jwt.verify(accessToken, process.env.ACCESS_TOKEN_SECRET, async (err, payload) => {
            if (err) {
                console.error('Lỗi xác minh JWT:', err);
                return res.status(403).json({ message: 'Access token không hợp lệ hoặc đã hết hạn.' });
            }

            // Lấy thông tin người dùng từ cơ sở dữ liệu
            const user = await User.findById(payload.userId).select('-hashedPassword');
            if (!user) {
                return res.status(404).json({ message: 'Người dùng không tồn tại.' });
            }

            // Trả thông tin người dùng vào req.user
            req.user = user;
            next();
        });

    } catch (error) {
        console.error('Lỗi khi xác minh JWT:', error);
        return res.status(500).json({ message: 'Lỗi hệ thống' });
    }
};

export default protectedRoute;