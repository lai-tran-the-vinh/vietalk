class TimeHelper {
  static timeAgo = (time: Date | string | number) => {
    const now = Date.now();
    const past = new Date(time).getTime();
    const diffMs = now - past;
    const seconds = Math.floor(diffMs / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (seconds < 60) {
      return seconds < 1 ? 'vừa mới' : `${seconds} giây`;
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
      return seconds < 1 ? 'vừa mới' : `${seconds} giây trước`;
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

    return currentYear === year ? `${day}/${month}` : `${day}/${month}/${year}`;
  };

  static formatMongoDateToTime = (mongoDate: any): string => {
    if (!mongoDate) return '--:--';
    const date = new Date(mongoDate);
    if (isNaN(date.getTime())) return '--:--';

    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
  };

  /**
   * Quyết định có hiển thị mốc phân cách thời gian giữa 2 tin nhắn liên tiếp hay không:
   * - Tin nhắn đầu tiên của hội thoại
   * - Sang ngày mới
   * - Cách tin nhắn trước từ 30 phút trở lên
   */
  static shouldShowTimeDivider = (
    prevDate: Date | string | number | undefined,
    currDate: Date | string | number | undefined,
  ): boolean => {
    if (!currDate) return false;
    const curr = new Date(currDate);
    if (isNaN(curr.getTime())) return false;
    if (!prevDate) return true;

    const prev = new Date(prevDate);
    if (isNaN(prev.getTime())) return true;

    const isDifferentDay =
      prev.getFullYear() !== curr.getFullYear() ||
      prev.getMonth() !== curr.getMonth() ||
      prev.getDate() !== curr.getDate();

    if (isDifferentDay) return true;
    return curr.getTime() - prev.getTime() >= 30 * 60 * 1000;
  };

  /**
   * Định dạng nhãn mốc thời gian gọn gàng:
   * - Hôm nay: "17:24 · Hôm nay"
   * - Hôm qua: "13:14 · Hôm qua"
   * - Ngày khác: "17:24 · 04/11/2026"
   */
  static formatMessageDivider = (mongoDate: Date | string | number): string => {
    const date = new Date(mongoDate);
    if (isNaN(date.getTime())) return '';

    const time = TimeHelper.formatMongoDateToTime(date);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfMsgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const diffDays = Math.round((startOfToday - startOfMsgDay) / (24 * 60 * 60 * 1000));

    if (diffDays === 0) return `${time} · Hôm nay`;
    if (diffDays === 1) return `${time} · Hôm qua`;

    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${time} · ${day}/${month}/${year}`;
  };
}

export default TimeHelper;
