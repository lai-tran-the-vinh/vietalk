const timeAgo = (time: Date) => {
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

export default timeAgo;
