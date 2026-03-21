class TimeHelper {
    static timeAgo = (time: Date) => {
        const now = Date.now();
        const past = new Date(time).getTime();
        const diffMs = now - past;
        const seconds = Math.floor(diffMs / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);
        const days = Math.floor(hours / 24);

        if (seconds < 60) {
            return `${seconds} giây`;
        }

        if (minutes < 60) {
            return `${minutes} phút`;
        }

        if (hours < 24) {
            return `${hours} giờ`;
        }

        if (days < 30) {
            return `${days} ngày`;
        }

        if (days < 365) {
            return `${Math.floor(days / 30)} tháng`;
        }

        return `${Math.floor(days / 365)} năm`;
    };

    static formatMongoDateToVNTime = (mongoDate: any): string => {
        if (!mongoDate) return '--:--';
        const date = new Date(mongoDate);
        if (isNaN(date.getTime())) return '--:--';

        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        if (diffMs < 0) {
            const day = date.getDate().toString().padStart(2, '0');
            const month = (date.getMonth() + 1).toString().padStart(2, '0');
            return `${day}/${month}/${date.getFullYear()}`;
        }

        const seconds = Math.floor(diffMs / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);

        if (seconds < 60) {
            return `${seconds} giây trước`;
        }

        if (minutes < 60) {
            return `${minutes} phút trước`;
        }

        if (hours < 24) {
            return `${hours} giờ trước`;
        }

        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear();
        const currentYear = new Date().getFullYear();

        return currentYear === year
            ? `${day}/${month}`
            : `${day}/${month}/${year}`;
    };

    static formatMongoDateToTime = (mongoDate: any): string => {
        if (!mongoDate) return '--:--';
        const date = new Date(mongoDate);
        if (isNaN(date.getTime())) return '--:--';

        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');
        return `${hours}:${minutes}`;
    };
}

export default TimeHelper;
