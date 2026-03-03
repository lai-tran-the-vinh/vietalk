import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import http from "http";
import jwt from 'jsonwebtoken';
import { Server } from "socket.io";
import MessageService from './services/message.service';
import cookiesParser from 'cookie-parser';
import route from './routes/index.route';
import connectToDatabase from './helpers/database.helper';
import UserInterface from './interfaces/user.interface';
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: process.env.CLIENT_URL || "http://localhost:5173",
        credentials: true,
    },
});

io.use((socket: any, next) => {
    try {
        const token = socket.handshake.auth?.token;

        if (!token) {
            return next(new Error("Unauthorized"));
        }

        const decoded: any = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET as string); // hàm verify JWT của bạn

        socket.userId = decoded.userId;

        next();
    } catch (err) {
        next(new Error("Unauthorized"));
    }
});

io.on('connection', (socket) => {
    socket.on('join_room', (conversationId) => {
        socket.join(conversationId);
    });

    socket.on('send_message', async (data) => {
        try {
            const { recipientId, content, conversationId } = data;
            const messages = await MessageService.sendDirectMessage((socket as any).userId, recipientId, content, conversationId)
            io.to(messages.conversationId.toString()).emit('recieve_message', messages);
        } catch (error) {
            console.error('Có lỗi trong quá trình gửi tin nhắn:', error);
        }
    });
});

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
    server.listen(PORT, () => {
        console.log(`Ứng dụng đang được chạy ở cổng ${PORT}`);
    });
});
