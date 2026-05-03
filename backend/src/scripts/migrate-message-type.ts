/**
 * Migration Script: Cập nhật tất cả tin nhắn cũ chưa có trường `type` → 'text'
 *
 * Cách chạy:
 *   npx ts-node src/scripts/migrate-message-type.ts
 *
 * Script này an toàn để chạy nhiều lần (idempotent).
 */

import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

async function migrate() {
    const mongoUrl = process.env.MONGODB_URL;
    if (!mongoUrl) {
        console.error('❌  MONGODB_URL không tìm thấy trong .env');
        process.exit(1);
    }

    console.log('🔌  Đang kết nối MongoDB...');
    await mongoose.connect(mongoUrl);
    console.log('✅  Kết nối thành công.\n');

    const collection = mongoose.connection.collection('messages');

    // Cập nhật tất cả document thiếu trường `type`
    const result = await collection.updateMany(
        { type: { $exists: false } },
        { $set: { type: 'text' } }
    );

    console.log(
        `🔄  Đã cập nhật ${result.modifiedCount} tin nhắn cũ → type: 'text'`
    );

    // Cũng xử lý trường hợp type là null hoặc ''
    const result2 = await collection.updateMany(
        { type: { $in: [null, ''] } },
        { $set: { type: 'text' } }
    );

    console.log(
        `🔄  Đã cập nhật thêm ${result2.modifiedCount} tin nhắn có type rỗng → type: 'text'`
    );

    await mongoose.disconnect();
    console.log('\n✅  Migration hoàn tất. Đã ngắt kết nối.');
}

migrate().catch((err) => {
    console.error('❌  Migration thất bại:', err);
    process.exit(1);
});
