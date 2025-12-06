import authenticationRoute from './authentication.route';
import { Application } from 'express';
import userRoute from './user.route';
import friendRoute from './friend.route';
import protectedRoute from '../middlewares/authorization.middleware';

const route = (app: Application) => {
    // Đường dẫn công khai
    app.use('/api/authentication', authenticationRoute);

    // Đường dẫn yêu cầu xác thực
    app.use(protectedRoute);
    app.use('/api/user', userRoute);
    app.use('/api/friend', friendRoute);
};

export default route;
