# Vietalk

![React](https://img.shields.io/badge/React-19-20232A?style=flat&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat&logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?style=flat&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15+-4169E1?style=flat&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?style=flat&logo=prisma&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?style=flat&logo=socketdotio&logoColor=white)

Ứng dụng nhắn tin thời gian thực (full-stack) tích hợp mã hóa đầu cuối phía trình duyệt (**OpenPGP**), gọi thoại/video ngang hàng (**WebRTC**) và hệ quản trị dữ liệu quan hệ **PostgreSQL**.

## Tính năng chính

- **Nhắn tin thời gian thực:** Hỗ trợ trò chuyện 1-1 và nhóm qua Socket.IO kèm trạng thái đang nhập, online/truy cập lần cuối, đã xem, đếm tin chưa đọc, trả lời tin nhắn, thả cảm xúc, thu hồi và xóa phía cá nhân.
- **Mã hóa đầu cuối (E2EE) & sao lưu khóa:** Tin nhắn được mã hóa trực tiếp trên trình duyệt bằng OpenPGP (`Curve25519`) trước khi gửi đi. Hỗ trợ sao lưu khóa riêng tư theo cơ chế Zero-Knowledge bằng mã PIN 6 chữ số (`PBKDF2-SHA256` + `AES-256-GCM`) — máy chủ chỉ lưu bản mã, không bao giờ thấy khóa gốc hay mã PIN.
- **Gọi thoại & video:** Gọi âm thanh/hình ảnh ngang hàng qua WebRTC, thiết lập tín hiệu kết nối (signaling) qua Socket.IO.
- **Gửi tệp & sticker:** Chia sẻ ảnh, video, ghi âm giọng nói và tệp tin tối đa 50 MB lưu trữ trên Cloudinary; tích hợp bộ sticker có sẵn và tìm kiếm Giphy.
- **Lưu đệm cục bộ & tìm kiếm:** Cache hội thoại và tin nhắn trong IndexedDB (`Dexie.js`) giúp tải nhanh và tìm kiếm trực tiếp trên nội dung đã giải mã ngay phía client.
- **Thông báo thời gian thực & Web Push:** Popup thông báo trong ứng dụng, âm thanh Web Audio, đếm tin chưa đọc trên tiêu đề tab, tắt thông báo (mute) từng hội thoại, và Web Push (Service Worker + VAPID) nhận thông báo kể cả khi đã đóng trình duyệt mà không lộ nội dung E2EE.
- **Tài khoản & bạn bè:** Đăng ký và đặt lại mật khẩu xác thực OTP qua email, phiên đăng nhập JWT kết hợp HTTP-only refresh cookie, quản lý lời mời kết bạn, tìm kiếm người dùng và cập nhật hồ sơ (ảnh đại diện, ảnh bìa).

## Công nghệ sử dụng

| Thành phần | Công nghệ |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, Ant Design, Lucide React, Zustand, React Router, Dexie.js |
| Backend | Node.js, Express 5, TypeScript, Socket.IO, Prisma ORM, Nodemailer, Multer |
| Cơ sở dữ liệu & Lưu trữ | PostgreSQL (Neon), Cloudinary |
| Bảo mật & Thời gian thực | OpenPGP.js, Web Crypto API, WebRTC, bcrypt, JWT |

## Điểm nhấn kỹ thuật

- **Thiết kế CSDL quan hệ chuẩn hóa:** 12 bảng PostgreSQL được quản lý bằng Prisma migration (`users`, `sessions`, `pending_signups`, `password_resets`, `push_subscriptions`, `friends`, `friend_requests`, `conversations`, `conversation_participants`, `messages`, `message_reactions`, `message_deletions`), sử dụng transaction cho các thao tác ghi đa bảng như gửi tin nhắn và cập nhật bộ đếm chưa đọc.
- **Tối ưu kiểm tra tài khoản & chống spam:** Tích hợp Bloom Filter lưu trên RAM để lọc nhanh yêu cầu kiểm tra `username`/`email` trùng trước khi truy vấn PostgreSQL, kết hợp giới hạn tần suất (rate limit) theo IP cho các API xác thực và OTP.
- **Môi trường phát triển HTTPS cục bộ:** Vite chạy chứng chỉ tự ký (`@vitejs/plugin-basic-ssl`) kèm proxy `/api` và `/socket.io` về backend, đảm bảo Web Crypto API và WebRTC (micro/camera) hoạt động khi thử nghiệm trên các thiết bị cùng mạng LAN.

## Cấu trúc thư mục

```text
vietalk/
├── backend/
│   ├── prisma/          # Schema PostgreSQL và lịch sử migration SQL
│   └── src/             # Express REST API, services, middlewares, Socket.IO server
└── frontend/
    └── src/             # Giao diện React, Zustand stores, Dexie IndexedDB, E2EE & WebRTC
```

## Cài đặt và chạy dự án

### Yêu cầu môi trường

- Node.js 20 trở lên
- PostgreSQL 15 trở lên (cài cục bộ hoặc dùng cloud như [Neon](https://neon.tech))
- Tài khoản [Cloudinary](https://cloudinary.com) để lưu trữ ảnh/video/tệp đính kèm
- Tài khoản SMTP để gửi mã OTP qua email *(không bắt buộc khi phát triển — nếu bỏ trống, mã OTP sẽ tự động in ra terminal backend)*

### 1. Tải mã nguồn và cài đặt thư viện

```bash
git clone https://github.com/lai-tran-the-vinh/vietalk.git
cd vietalk

cd backend && npm install
cd ../frontend && npm install
```

### 2. Cấu hình biến môi trường

Tạo tệp `backend/.env`:

```env
PORT=3000
NODE_ENV=development
CLIENT_URL=https://localhost:5173

DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/vietalk?sslmode=require
ACCESS_TOKEN_SECRET=your_random_secret

CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Tùy chọn khi dev (nếu để trống, mã OTP sẽ in trực tiếp ra console)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=
SMTP_PASS=
SMTP_FROM="Vietalk <noreply@example.com>"

# Web Push (tạo cặp khóa bằng: npx web-push generate-vapid-keys)
VAPID_SUBJECT=mailto:admin@vietalk.app
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
```

Tạo tệp `frontend/.env`:

```env
VITE_BACKEND_URL=/api
VITE_SOCKET_URL=
VITE_UPLOAD_URL=/api/upload
VITE_GIPHY_API_KEY=

# Tùy chọn: TURN server cho cuộc gọi WebRTC qua mạng 4G/firewall
VITE_TURN_URL=
VITE_TURN_USERNAME=
VITE_TURN_CREDENTIAL=
```

### 3. Khởi tạo cơ sở dữ liệu và chạy ứng dụng

```bash
# Terminal 1 — Khởi tạo bảng PostgreSQL và chạy backend
cd backend
npm run prisma:migrate
npm run dev

# Terminal 2 — Chạy frontend
cd frontend
npm run dev
```

Truy cập `https://localhost:5173` (chấp nhận cảnh báo chứng chỉ tự ký của trình duyệt trong môi trường dev). Để xem dữ liệu các bảng PostgreSQL trực quan, chạy `npm run prisma:studio` trong thư mục `backend/`.
