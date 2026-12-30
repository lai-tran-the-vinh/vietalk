import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import http from 'http';
import cookiesParser from 'cookie-parser';
import route from './routes/index.route';
import connectToDatabase from './helpers/database.helper';
import UserInterface from './interfaces/user.interface';
import runSocket from './sockets/index.socket';
import IdentityBloomRegistry from './helpers/bloom-filter.helper';
import StoryService from './services/story.service';

const app = express();
const PORT = process.env.PORT || 3000;
const server = http.createServer(app);

runSocket(server);

app.use(express.json());
app.use(cookiesParser());
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));

declare global {
    namespace Express {
        interface Request {
            user?: UserInterface;
        }
    }
}

route(app);

connectToDatabase()
    .then(async () => {
        await IdentityBloomRegistry.initAndSchedule();
        StoryService.scheduleExpiredCleanup();
        server.listen(PORT, () => {
            console.log(`Ứng dụng đang được chạy ở cổng ${PORT}`);
        });
    })
    .catch((err) => {
        console.error('Không thể khởi động server do lỗi kết nối DB:', err);
        process.exit(1);
    });
