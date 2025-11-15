import { Request, Response } from 'express';

class UserController {
    static getInformation = async (request: Request, response: Response) => {
        try {
            const user = request.user;
            return response.status(200).json({ user });
        } catch (error) {
            console.error('Lỗi khi lấy thông tin người dùng:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    static test = async (request: Request, response: Response) => {
        return response.sendStatus(204);
    };
}

export default UserController;
