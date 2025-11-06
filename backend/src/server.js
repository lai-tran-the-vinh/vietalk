import express from 'express';
import dotenv from 'dotenv';
import connectToDatabase from './libs/database.js';
import route from './routes/index.js';
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
route(app);

connectToDatabase().then(() => {
    app.listen(PORT, () => console.log(`Ứng dụng đang chạy ở cổng ${PORT}`));
});
