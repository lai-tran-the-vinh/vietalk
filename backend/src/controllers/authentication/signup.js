import bcrypt from 'bcrypt';
import User from '../../models/User.js';

const signup = async (req, res) => {
    try {
        const { username, password, email, firstName, lastName } = req.body;

        if (!username || !password || !email || !firstName || !lastName) {
            return res.status(400).json({ message: 'Không thể thiếu username, password, email, firstName và lastName' });
        }

        // Kiểm tra username có tồn tại chưa
        const duplicate = await User.findOne({ username });
        if (duplicate) {
            return res.status(409).json({ message: 'Username đã tồn tại' });
        }

        // Mã hóa mật khẩu
        const hashedPassword = await bcrypt.hash(password, 10);

        // Tạp nguời dùng mới
        await User.create({
            username,
            hashedPassword,
            email,
            displayName: `${firstName} ${lastName}`,
        });

        return res.sendStatus(204);
    } catch (error) {
        console.error('Lỗi đăng ký người dùng:', error);
        return res.status(500).json({ message: 'Lỗi hệ thống' });
    }
};

export default signup;