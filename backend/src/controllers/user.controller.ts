import { Request, Response } from 'express';
import UserService from '../services/user.service';

class UserController {
    static getInformation = async (request: Request, response: Response) => {
        try {
            return response.status(200).json({
                success: true,
                data: request.user,
            });
        } catch (error) {
            console.error('Lỗi khi lấy thông tin người dùng:', error);
            return response.status(500).json({
                success: false,
                message: 'Lỗi hệ thống.',
            });
        }
    };

    static async searchUsers(request: Request, response: Response) {
        try {
            const { keyword } = request.query;
            const currentUserId = request.user?._id;

            if (!keyword || typeof keyword !== 'string') {
                return response.status(400).json({
                    success: false,
                    message: 'Thiếu từ khóa tìm kiếm',
                });
            }

            if (!currentUserId) {
                return response.status(401).json({
                    success: false,
                    message: 'Người dùng chưa đăng nhập',
                });
            }

            const users = await UserService.searchUsers(
                keyword,
                currentUserId.toString()
            );

            return response.status(200).json({
                success: true,
                message: 'Lấy danh sách người dùng thành công',
                data: users,
            });
        } catch (error) {
            console.error('Lỗi search user:', error);
            return response.status(500).json({
                success: false,
                message: 'Lỗi hệ thống',
            });
        }
    }

    static test = async (_: Request, response: Response) => {
        return response.sendStatus(204);
    };
}

export default UserController;
