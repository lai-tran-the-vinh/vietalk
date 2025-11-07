import authenticationRoute from './authentication.route.js';
import userRoute from './user.route.js';
import protectedRoute from '../middlewares/authorization.middleware.js';

const route = (app) => {
    // Đường dẫn công khai
    app.use('/api/authentication', authenticationRoute);

    // Đường dẫn yêu cầu xác thực
    app.use(protectedRoute);
    app.use('/api/user', userRoute);
}

export default route;