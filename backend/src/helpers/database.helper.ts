import mongoose from 'mongoose';

const connectToDatabase = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URL as string);
        console.log('Kết nối đến cơ sở dữ liệu thành công.');
    } catch (error) {
        console.log('Lỗi kết nối đến cơ sở dữ liệu:', error);
    }
};

export default connectToDatabase;
