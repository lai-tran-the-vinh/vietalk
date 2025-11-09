import express from 'express';
import dotenv from 'dotenv';
import connectToDatabase from './libs/database.lib.js';
import cookiesParser from 'cookie-parser';
import route from './routes/index.route.js';
import cors from 'cors';
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(cookiesParser());
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));

route(app);

connectToDatabase().then(() => {
    app.listen(PORT, () => console.log(`Ứng dụng đang chạy ở cổng ${PORT}`));
});
