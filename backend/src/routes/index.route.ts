import userRouter from './user.route';
import { Application } from 'express';
import friendRouter from './friend.route';
import messageRouter from './message.route';
import conversationRouter from './conversation.route';
import authenticationRoute from './authentication.route';
import uploadRouter from './upload.route';
import notificationRouter from './notification.route';
import storyRouter from './story.route';
import postRouter from './post.route';
import protectedRoute from '../middlewares/authorization.middleware';

const route = (app: Application) => {
    // Đường dẫn công khai
    app.use('/api/authentication', authenticationRoute);

    // Đường dẫn yêu cầu xác thực
    app.use(protectedRoute);
    app.use('/api/upload', uploadRouter);
    app.use('/api/user', userRouter);
    app.use('/api/friend', friendRouter);
    app.use('/api/message', messageRouter);
    app.use('/api/conversation', conversationRouter);
    app.use('/api/notification', notificationRouter);
    app.use('/api/story', storyRouter);
    app.use('/api/post', postRouter);
};

export default route;
