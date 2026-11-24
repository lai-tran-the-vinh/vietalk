/**
 * E2EE Service - End-to-End Encryption using OpenPGP.js
 * - keypair được tạo khi user đăng nhập lần đầu, lưu private key vào IndexedDB (không bao giờ rời thiết bị)
 * - public key được upload lên server để người khác dùng mã hóa tin nhắn gửi đến mình
 * - encrypt: dùng public key của recipient VÀ public key của sender (để tự đọc lại được)
 * - decrypt: dùng private key của chính mình
 */
import * as openpgp from 'openpgp';
import api from '@/helpers/axios.helper';

const DB_NAME = 'VietalkE2EE';
const STORE_NAME = 'keys';

// --- IndexedDB helpers for private key storage ---
function openKeyDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE_NAME);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getFromKeyDB(key: string): Promise<string | undefined> {
  const db = await openKeyDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putToKeyDB(key: string, value: string): Promise<void> {
  const db = await openKeyDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// --- Cache for public keys (in-memory) ---
const publicKeyCache = new Map<string, openpgp.PublicKey>();

class E2EEService {
  private static privateKeyArmored: string | null = null;
  private static privateKey: openpgp.PrivateKey | null = null;
  private static publicKeyArmored: string | null = null;
  private static ownPublicKey: openpgp.PublicKey | null = null;

  /**
   * Khởi tạo E2EE cho user: load keypair từ DB hoặc tạo mới rồi upload public key lên server.
   */
  static async initialize(userId: string, userEmail: string, displayName: string): Promise<void> {
    const storedPrivKey = await getFromKeyDB(`privateKey_${userId}`);
    const storedPubKey = await getFromKeyDB(`publicKey_${userId}`);

    if (storedPrivKey && storedPubKey) {
      // Đã có keypair cũ
      E2EEService.privateKeyArmored = storedPrivKey;
      E2EEService.publicKeyArmored = storedPubKey;
      E2EEService.privateKey = await openpgp.readPrivateKey({ armoredKey: storedPrivKey });
      E2EEService.ownPublicKey = await openpgp.readKey({ armoredKey: storedPubKey });
      // Đảm bảo server luôn có public key tương ứng với thiết bị này
      api
        .post('/user/pgp-key', { pgpPublicKey: storedPubKey }, { withCredentials: true })
        .catch(() => {});
      return;
    }

    // Tạo keypair mới
    const { privateKey, publicKey } = await openpgp.generateKey({
      type: 'ecc',
      curve: 'curve25519Legacy',
      userIDs: [{ name: displayName, email: userEmail }],
      format: 'armored',
    });

    E2EEService.privateKeyArmored = privateKey;
    E2EEService.publicKeyArmored = publicKey;
    E2EEService.privateKey = await openpgp.readPrivateKey({ armoredKey: privateKey });
    E2EEService.ownPublicKey = await openpgp.readKey({ armoredKey: publicKey });

    // Lưu vào IndexedDB
    await putToKeyDB(`privateKey_${userId}`, privateKey);
    await putToKeyDB(`publicKey_${userId}`, publicKey);

    // Upload public key lên server
    await api.post('/user/pgp-key', { pgpPublicKey: publicKey }, { withCredentials: true });
  }

  /**
   * Lấy public key của user khác từ server (có cache in-memory).
   */
  static async getPublicKeyOfUser(userId: string): Promise<openpgp.PublicKey | null> {
    if (publicKeyCache.has(userId)) return publicKeyCache.get(userId)!;
    try {
      const res = await api.get(`/user/pgp-key/${userId}`, { withCredentials: true });
      const armoredKey = res.data?.data?.pgpPublicKey;
      if (!armoredKey) return null;
      const pubKey = await openpgp.readKey({ armoredKey });
      publicKeyCache.set(userId, pubKey);
      return pubKey;
    } catch {
      return null;
    }
  }

  /**
   * Mã hóa tin nhắn cho recipient. Cũng encrypt cho chính sender để tự đọc lại được.
   * Trả về armored ciphertext hoặc plaintext nếu không có public key của recipient.
   */
  static async encryptMessage(
    plaintext: string,
    recipientUserId: string,
    senderUserId?: string,
  ): Promise<{ ciphertext: string; isEncrypted: boolean }> {
    if (!E2EEService.privateKey || !E2EEService.publicKeyArmored) {
      return { ciphertext: plaintext, isEncrypted: false };
    }

    const recipientPubKey = await E2EEService.getPublicKeyOfUser(recipientUserId);
    if (!recipientPubKey) {
      return { ciphertext: plaintext, isEncrypted: false };
    }

    // Lấy public key của chính mình để tự đọc lại được (dùng cached instance trước)
    const senderPubKey =
      E2EEService.ownPublicKey ||
      (senderUserId ? await E2EEService.getPublicKeyOfUser(senderUserId) : null);
    const encryptionKeys = senderPubKey ? [recipientPubKey, senderPubKey] : [recipientPubKey];

    const message = await openpgp.createMessage({ text: plaintext });
    const ciphertext = (await openpgp.encrypt({
      message,
      encryptionKeys,
      signingKeys: E2EEService.privateKey,
    })) as string;

    return { ciphertext, isEncrypted: true };
  }

  static readonly UNDECRYPTABLE_TEXT = '[Tin nhắn được mã hóa – không thể giải mã]';

  static isCiphertext(content?: string): boolean {
    return !!content && content.includes('-----BEGIN PGP MESSAGE-----');
  }

  /**
   * Giải mã tin nhắn. Nếu không decrypt được (không phải E2EE), trả về nguyên văn.
   */
  static async decryptMessage(ciphertext: string): Promise<string> {
    if (!E2EEService.privateKey) return ciphertext;
    if (!E2EEService.isCiphertext(ciphertext)) return ciphertext;

    try {
      const message = await openpgp.readMessage({ armoredMessage: ciphertext });
      const { data } = await openpgp.decrypt({
        message,
        decryptionKeys: E2EEService.privateKey,
      });
      return data as string;
    } catch {
      return E2EEService.UNDECRYPTABLE_TEXT;
    }
  }

  /**
   * Giải mã nội dung tin nhắn để phục vụ tìm kiếm:
   * - Nếu là PGP và giải mã thành công → trả về chữ thuần (wasCiphertext = true)
   * - Nếu là PGP nhưng không thể giải mã (hoặc thông báo không giải mã được) → trả về null để bỏ qua
   * - Nếu là chữ thuần → trả về nguyên văn
   */
  static async decryptForSearch(content?: string): Promise<{
    searchableText: string | null;
    wasCiphertext: boolean;
  }> {
    if (!content) return { searchableText: '', wasCiphertext: false };
    if (content === E2EEService.UNDECRYPTABLE_TEXT) {
      return { searchableText: null, wasCiphertext: false };
    }
    if (!E2EEService.isCiphertext(content)) {
      return { searchableText: content, wasCiphertext: false };
    }
    if (!E2EEService.privateKey) {
      return { searchableText: null, wasCiphertext: true };
    }

    try {
      const message = await openpgp.readMessage({ armoredMessage: content });
      const { data } = await openpgp.decrypt({
        message,
        decryptionKeys: E2EEService.privateKey,
      });
      return { searchableText: data as string, wasCiphertext: true };
    } catch {
      return { searchableText: null, wasCiphertext: true };
    }
  }

  static isInitialized(): boolean {
    return !!E2EEService.privateKey;
  }

  static getPublicKeyArmored(): string | null {
    return E2EEService.publicKeyArmored;
  }

  static getPrivateKeyArmored(): string | null {
    return E2EEService.privateKeyArmored;
  }

  /** Xóa private key khỏi memory (khi logout) */
  static clearSession(): void {
    E2EEService.privateKey = null;
    E2EEService.privateKeyArmored = null;
    E2EEService.publicKeyArmored = null;
    E2EEService.ownPublicKey = null;
    publicKeyCache.clear();
  }
}

export default E2EEService;
