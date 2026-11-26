import crypto from 'crypto';
import UserModel from '../models/user.model';

/**
 * Bloom Filter bản gọn, dễ đọc:
 * - `bits`: mảng gồm `size` ô, mỗi ô chỉ mang giá trị 0 (chưa bật) hoặc 1 (đã bật).
 * - Dùng `hashCount` hàm băm SHA-256 (có sẵn của Node.js) để ánh xạ 1 chuỗi thành `hashCount` vị trí.
 * - Quy ước chuẩn: ~10 ô cho mỗi user + 7 hàm băm => tỷ lệ dương tính giả < 1%.
 */
export class BloomFilter {
    private readonly bits: Uint8Array;
    private readonly size: number;
    private readonly hashCount: number;
    private itemCount = 0;

    constructor(size = 1_000_000, hashCount = 7) {
        this.size = size;
        this.hashCount = hashCount;
        // Mảng gồm đúng `size` phần tử, mỗi phần tử khởi tạo bằng 0 (chỉ lưu 0 hoặc 1)
        this.bits = new Uint8Array(size);
    }

    /**
     * Băm chuỗi qua `hashCount` hàm băm khác nhau (bằng cách gắn tiền tố "0:", "1:", "2:"...)
     * và trả về danh sách các vị trí nằm trong khoảng [0, size - 1].
     */
    private getHashPositions(value: string): number[] {
        const positions: number[] = [];

        for (let i = 0; i < this.hashCount; i++) {
            const hash = crypto
                .createHash('sha256')
                .update(`${i}:${value}`)
                .digest();

            // Lấy 4 byte đầu đổi sang số nguyên dương, chia lấy dư để nằm gọn trong mảng
            const position = hash.readUInt32BE(0) % this.size;
            positions.push(position);
        }

        return positions;
    }

    add(rawValue: string): void {
        const value = rawValue.trim().toLowerCase();
        if (!value) return;

        const positions = this.getHashPositions(value);
        for (const pos of positions) {
            this.bits[pos] = 1;
        }
        this.itemCount += 1;
    }

    mightContain(rawValue: string): boolean {
        const value = rawValue.trim().toLowerCase();
        if (!value) return false;

        const positions = this.getHashPositions(value);
        for (const pos of positions) {
            // Chỉ cần 1 vị trí bằng 0 => CHẮC CHẮN 100% chưa từng được thêm
            if (this.bits[pos] === 0) {
                return false;
            }
        }
        // Tất cả vị trí đều bằng 1 => CÓ THỂ đã tồn tại (sẽ hỏi lại MongoDB để chắc chắn)
        return true;
    }

    getStats() {
        return {
            size: this.size,
            bytes: this.bits.byteLength,
            hashCount: this.hashCount,
            itemCount: this.itemCount,
        };
    }
}

const DEFAULT_FILTER_SIZE = 1_000_000; // 1 triệu ô (~1 MB RAM, đủ cho ~100.000 user với sai số < 1%)
const DEFAULT_HASH_COUNT = 7; // 7 hàm băm
const DEFAULT_REBUILD_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 giờ rebuild lại 1 lần

/**
 * Quản lý 2 Bloom Filter cho `username` và `email`:
 * - Tự nạp từ MongoDB lúc khởi động server
 * - Tự rebuild lại bản mới sạch mỗi 6 giờ rồi thay thế bản cũ (không mất user đăng ký xen ngang)
 */
class IdentityBloomRegistry {
    private static usernameFilter = new BloomFilter(
        DEFAULT_FILTER_SIZE,
        DEFAULT_HASH_COUNT
    );
    private static emailFilter = new BloomFilter(
        DEFAULT_FILTER_SIZE,
        DEFAULT_HASH_COUNT
    );
    private static isReady = false;
    private static isRebuilding = false;
    private static pendingUsernames = new Set<string>();
    private static pendingEmails = new Set<string>();
    private static rebuildTimer: ReturnType<typeof setInterval> | null = null;

    static async rebuild(): Promise<void> {
        if (this.isRebuilding) return;
        this.isRebuilding = true;

        try {
            const users = await UserModel.find(
                {},
                { username: 1, email: 1, _id: 0 }
            ).lean();

            // Giữ tối thiểu 10 ô cho mỗi user để tỷ lệ dương tính giả luôn < 1%
            const nextSize = Math.max(DEFAULT_FILTER_SIZE, users.length * 10);
            const nextUsernameFilter = new BloomFilter(
                nextSize,
                DEFAULT_HASH_COUNT
            );
            const nextEmailFilter = new BloomFilter(
                nextSize,
                DEFAULT_HASH_COUNT
            );

            for (const user of users) {
                if (user.username) nextUsernameFilter.add(user.username);
                if (user.email) nextEmailFilter.add(user.email);
            }

            // Nạp bù những tài khoản vừa đăng ký thành công trong lúc đang rebuild
            for (const u of this.pendingUsernames) nextUsernameFilter.add(u);
            for (const e of this.pendingEmails) nextEmailFilter.add(e);

            // Thay thế bộ lọc cũ bằng bộ lọc mới sạch
            this.usernameFilter = nextUsernameFilter;
            this.emailFilter = nextEmailFilter;
            this.isReady = true;

            const stats = this.usernameFilter.getStats();
            console.log(
                `[BloomFilter] Đã nạp ${users.length} tài khoản (${(stats.bytes / 1024).toFixed(0)} KB/bộ lọc, k=${stats.hashCount}).`
            );
        } catch (error) {
            console.error('[BloomFilter] Lỗi khi khởi tạo/rebuild:', error);
        } finally {
            this.isRebuilding = false;
            this.pendingUsernames.clear();
            this.pendingEmails.clear();
        }
    }

    static async initAndSchedule(
        intervalMs = DEFAULT_REBUILD_INTERVAL_MS
    ): Promise<void> {
        await this.rebuild();

        if (this.rebuildTimer) {
            clearInterval(this.rebuildTimer);
        }
        this.rebuildTimer = setInterval(() => {
            this.rebuild();
        }, intervalMs);
        this.rebuildTimer.unref?.();
    }

    static mightContainUsername(username: string): boolean {
        // Chưa nạp xong DB thì trả true để fallback xuống hỏi thẳng MongoDB
        if (!this.isReady) return true;
        return this.usernameFilter.mightContain(username);
    }

    static mightContainEmail(email: string): boolean {
        if (!this.isReady) return true;
        return this.emailFilter.mightContain(email);
    }

    static addUsername(username: string): void {
        const normalized = username.trim().toLowerCase();
        if (!normalized) return;
        this.usernameFilter.add(normalized);
        if (this.isRebuilding) {
            this.pendingUsernames.add(normalized);
        }
    }

    static addEmail(email: string): void {
        const normalized = email.trim().toLowerCase();
        if (!normalized) return;
        this.emailFilter.add(normalized);
        if (this.isRebuilding) {
            this.pendingEmails.add(normalized);
        }
    }
}

export default IdentityBloomRegistry;
