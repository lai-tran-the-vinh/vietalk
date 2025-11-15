import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import cookiesParser from 'cookie-parser';
import route from './routes/index.route.js';
import connectToDatabase from './helpers/database.helper.js';
import { UserInterface } from './interfaces/user.interface.js';
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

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

connectToDatabase().then(() => {
    app.listen(PORT, () => console.log(`Ứng dụng đang chạy ở cổng ${PORT}`));
});
