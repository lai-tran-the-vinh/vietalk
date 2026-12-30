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

    static getUserProfile = async (request: Request, response: Response) => {
        try {
            const viewerId = request.user?._id;
            const { userId } = request.params;
            if (!viewerId) {
                return response
                    .status(401)
                    .json({ success: false, message: 'Chưa đăng nhập.' });
            }

            const profile = await UserService.getUserProfile(
                userId,
                viewerId.toString()
            );

            if (!profile) {
                return response.status(404).json({
                    success: false,
                    message: 'Không tìm thấy người dùng.',
                });
            }

            return response.status(200).json({
                success: true,
                data: profile,
            });
        } catch (error) {
            console.error('Lỗi lấy trang cá nhân:', error);
            return response
                .status(500)
                .json({ success: false, message: 'Lỗi hệ thống.' });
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

    static savePgpKey = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { pgpPublicKey } = request.body;
            if (!userId) return response.status(401).json({ message: 'Chưa đăng nhập.' });
            if (!pgpPublicKey) return response.status(400).json({ message: 'pgpPublicKey là bắt buộc.' });
            await UserService.savePgpKey(userId, pgpPublicKey);
            return response.status(200).json({ success: true, message: 'Public key đã được lưu.' });
        } catch (error) {
            console.error('Lỗi lưu PGP key:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    static getPgpKey = async (request: Request, response: Response) => {
        try {
            const { userId } = request.params;
            const user = await UserService.getPgpKey(userId);
            if (!user) return response.status(404).json({ message: 'Người dùng không tồn tại.' });
            return response.status(200).json({ success: true, data: { pgpPublicKey: user.pgpPublicKey || null } });
        } catch (error) {
            console.error('Lỗi lấy PGP key:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    static updateAvatar = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { avatarUrl, avatarId } = request.body;

            if (!userId) {
                return response
                    .status(401)
                    .json({ success: false, message: 'Chưa đăng nhập.' });
            }

            if (
                !avatarUrl ||
                typeof avatarUrl !== 'string' ||
                !avatarUrl.trim()
            ) {
                return response.status(400).json({
                    success: false,
                    message: 'Thiếu đường dẫn ảnh đại diện.',
                });
            }

            const updatedUser = await UserService.updateAvatar(
                userId.toString(),
                avatarUrl.trim(),
                typeof avatarId === 'string' ? avatarId.trim() : undefined
            );

            if (!updatedUser) {
                return response.status(404).json({
                    success: false,
                    message: 'Không tìm thấy người dùng.',
                });
            }

            return response.status(200).json({
                success: true,
                message: 'Cập nhật ảnh đại diện thành công.',
                data: updatedUser,
            });
        } catch (error) {
            console.error('Lỗi cập nhật ảnh đại diện:', error);
            return response
                .status(500)
                .json({ success: false, message: 'Lỗi hệ thống.' });
        }
    };

    static updateCover = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { coverUrl, coverId } = request.body;

            if (!userId) {
                return response
                    .status(401)
                    .json({ success: false, message: 'Chưa đăng nhập.' });
            }

            if (
                !coverUrl ||
                typeof coverUrl !== 'string' ||
                !coverUrl.trim()
            ) {
                return response.status(400).json({
                    success: false,
                    message: 'Thiếu đường dẫn ảnh bìa.',
                });
            }

            const updatedUser = await UserService.updateCover(
                userId.toString(),
                coverUrl.trim(),
                typeof coverId === 'string' ? coverId.trim() : undefined
            );

            if (!updatedUser) {
                return response.status(404).json({
                    success: false,
                    message: 'Không tìm thấy người dùng.',
                });
            }

            return response.status(200).json({
                success: true,
                message: 'Cập nhật ảnh bìa thành công.',
                data: updatedUser,
            });
        } catch (error) {
            console.error('Lỗi cập nhật ảnh bìa:', error);
            return response
                .status(500)
                .json({ success: false, message: 'Lỗi hệ thống.' });
        }
    };

    static deleteAvatar = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            if (!userId) {
                return response
                    .status(401)
                    .json({ success: false, message: 'Chưa đăng nhập.' });
            }

            const updatedUser = await UserService.deleteAvatar(
                userId.toString()
            );

            if (!updatedUser) {
                return response.status(404).json({
                    success: false,
                    message: 'Không tìm thấy người dùng.',
                });
            }

            return response.status(200).json({
                success: true,
                message: 'Đã xóa ảnh đại diện.',
                data: updatedUser,
            });
        } catch (error) {
            console.error('Lỗi xóa ảnh đại diện:', error);
            return response
                .status(500)
                .json({ success: false, message: 'Lỗi hệ thống.' });
        }
    };

    static deleteCover = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            if (!userId) {
                return response
                    .status(401)
                    .json({ success: false, message: 'Chưa đăng nhập.' });
            }

            const updatedUser = await UserService.deleteCover(
                userId.toString()
            );

            if (!updatedUser) {
                return response.status(404).json({
                    success: false,
                    message: 'Không tìm thấy người dùng.',
                });
            }

            return response.status(200).json({
                success: true,
                message: 'Đã xóa ảnh bìa.',
                data: updatedUser,
            });
        } catch (error) {
            console.error('Lỗi xóa ảnh bìa:', error);
            return response
                .status(500)
                .json({ success: false, message: 'Lỗi hệ thống.' });
        }
    };

    static updateProfile = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            if (!userId) {
                return response
                    .status(401)
                    .json({ success: false, message: 'Chưa đăng nhập.' });
            }

            const { displayName, bio, phone } = request.body;
            if (!displayName || typeof displayName !== 'string') {
                return response.status(400).json({
                    success: false,
                    message: 'Tên hiển thị không được để trống.',
                });
            }

            const updatedUser = await UserService.updateProfile(
                userId.toString(),
                { displayName, bio, phone }
            );

            if (!updatedUser) {
                return response.status(404).json({
                    success: false,
                    message: 'Không tìm thấy người dùng.',
                });
            }

            return response.status(200).json({
                success: true,
                message: 'Cập nhật thông tin cá nhân thành công.',
                data: updatedUser,
            });
        } catch (error: any) {
            if (error?.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ success: false, message: error.message });
            }
            console.error('Lỗi cập nhật thông tin cá nhân:', error);
            return response
                .status(500)
                .json({ success: false, message: 'Lỗi hệ thống.' });
        }
    };

    static changePassword = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            if (!userId) {
                return response
                    .status(401)
                    .json({ success: false, message: 'Chưa đăng nhập.' });
            }

            const { currentPassword, newPassword } = request.body;
            await UserService.changePassword(
                userId.toString(),
                currentPassword,
                newPassword,
                request.cookies?.refreshToken
            );

            return response.status(200).json({
                success: true,
                message: 'Đổi mật khẩu thành công.',
            });
        } catch (error: any) {
            if (error?.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ success: false, message: error.message });
            }
            console.error('Lỗi đổi mật khẩu:', error);
            return response
                .status(500)
                .json({ success: false, message: 'Lỗi hệ thống.' });
        }
    };

    static getPgpKeyBackup = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            if (!userId) {
                return response
                    .status(401)
                    .json({ success: false, message: 'Chưa đăng nhập.' });
            }

            const data = await UserService.getPgpKeyBackup(userId.toString());
            return response.status(200).json({ success: true, data });
        } catch (error) {
            console.error('Lỗi lấy bản sao lưu khóa E2EE:', error);
            return response
                .status(500)
                .json({ success: false, message: 'Lỗi hệ thống.' });
        }
    };

    static savePgpKeyBackup = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            if (!userId) {
                return response
                    .status(401)
                    .json({ success: false, message: 'Chưa đăng nhập.' });
            }

            const data = await UserService.savePgpKeyBackup(
                userId.toString(),
                request.body
            );
            return response.status(200).json({
                success: true,
                message: 'Đã lưu bản sao lưu khóa mã hóa E2EE.',
                data,
            });
        } catch (error: any) {
            if (error?.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ success: false, message: error.message });
            }
            console.error('Lỗi lưu bản sao lưu khóa E2EE:', error);
            return response
                .status(500)
                .json({ success: false, message: 'Lỗi hệ thống.' });
        }
    };

    static deletePgpKeyBackup = async (
        request: Request,
        response: Response
    ) => {
        try {
            const userId = request.user?._id;
            if (!userId) {
                return response
                    .status(401)
                    .json({ success: false, message: 'Chưa đăng nhập.' });
            }

            await UserService.deletePgpKeyBackup(userId.toString());
            return response.status(200).json({
                success: true,
                message: 'Đã xóa bản sao lưu khóa mã hóa E2EE.',
            });
        } catch (error) {
            console.error('Lỗi xóa bản sao lưu khóa E2EE:', error);
            return response
                .status(500)
                .json({ success: false, message: 'Lỗi hệ thống.' });
        }
    };
}

export default UserController;
