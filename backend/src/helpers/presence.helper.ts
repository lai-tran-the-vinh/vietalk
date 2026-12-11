// Quản lý danh sách kết nối theo nhiều tab/thiết bị: userId -> Set<socketId>
const onlineUsers = new Map<string, Set<string>>();

export const addUserSocket = (
    userId: string,
    socketId: string
): { wasOffline: boolean } => {
    const existing = onlineUsers.get(userId);
    const wasOffline = !existing || existing.size === 0;
    if (existing) {
        existing.add(socketId);
    } else {
        onlineUsers.set(userId, new Set([socketId]));
    }
    return { wasOffline };
};

export const removeUserSocket = (
    userId: string,
    socketId: string
): { hasRemainingSockets: boolean } => {
    const existing = onlineUsers.get(userId);
    if (!existing) {
        return { hasRemainingSockets: false };
    }
    existing.delete(socketId);
    if (existing.size > 0) {
        return { hasRemainingSockets: true };
    }
    onlineUsers.delete(userId);
    return { hasRemainingSockets: false };
};

export const isUserOnline = (userId: string): boolean => {
    const sockets = onlineUsers.get(userId);
    return !!sockets && sockets.size > 0;
};

export const getOnlineUserIds = (): string[] => {
    return Array.from(onlineUsers.keys());
};
