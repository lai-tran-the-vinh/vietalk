/**
 * E2EE Service - End-to-End Encryption using OpenPGP.js
 * - Keypair được lưu trong IndexedDB trên thiết bị.
 * - Hỗ trợ sao lưu Zero-Knowledge bằng mã PIN 6 chữ số (PBKDF2-SHA256 310.000 vòng + AES-256-GCM).
 *   Server CHỈ nhận bản mã của khóa riêng tư, salt và IV — không bao giờ thấy mã PIN hay khóa gốc.
 * - Khi đăng nhập trên thiết bị/trình duyệt mới: nếu server đã có bản sao lưu, hệ thống sẽ yêu cầu
 *   nhập mã PIN để khôi phục khóa cũ thay vì tự tạo khóa mới ghi đè.
 */
import * as openpgp from 'openpgp';
import api from '@/helpers/axios.helper';
import UserService from '@/services/user.service';
import type { E2EEStatus, PgpKeyBackupData } from '@/interfaces/authentication.interface';

const DB_NAME = 'VietalkE2EE';
const STORE_NAME = 'keys';
const PBKDF2_ITERATIONS = 310_000;
const BACKUP_VERSION = 1;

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

// --- Web Crypto helpers (Zero-Knowledge PIN Backup) ---
function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(length);
  const bytes = new Uint8Array(buffer);
  window.crypto.getRandomValues(bytes);
  return bytes;
}

async function deriveAesKeyFromPin(
  pin: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  if (!window.crypto?.subtle) {
    throw new Error('Trình duyệt cần chạy trên HTTPS để sử dụng tính năng mã hóa sao lưu.');
  }
  const encoder = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encryptPrivateKeyWithPin(
  privateKeyArmored: string,
  pin: string,
): Promise<{ encryptedPrivateKey: string; salt: string; iv: string; version: number }> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const aesKey = await deriveAesKeyFromPin(pin, salt);
  const encoded = new TextEncoder().encode(privateKeyArmored);

  const cipherBuffer = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encoded);

  return {
    encryptedPrivateKey: bytesToBase64(new Uint8Array(cipherBuffer)),
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    version: BACKUP_VERSION,
  };
}

async function decryptPrivateKeyWithPin(
  backup: PgpKeyBackupData,
  pin: string,
): Promise<string> {
  const salt = base64ToBytes(backup.salt);
  const iv = base64ToBytes(backup.iv);
  const ciphertext = base64ToBytes(backup.encryptedPrivateKey);
  const aesKey = await deriveAesKeyFromPin(pin, salt);

  try {
    const plainBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      ciphertext,
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    throw new Error('Mã PIN khôi phục không chính xác.');
  }
}

export interface E2EEInitializeResult {
  status: E2EEStatus;
  hasBackup: boolean;
  updatedAt: string | null;
}

// --- Cache for public keys (in-memory) ---
const publicKeyCache = new Map<string, openpgp.PublicKey>();

class E2EEService {
  private static privateKeyArmored: string | null = null;
  private static privateKey: openpgp.PrivateKey | null = null;
  private static publicKeyArmored: string | null = null;
  private static ownPublicKey: openpgp.PublicKey | null = null;

  private static async generateAndStoreFreshKey(
    userId: string,
    userEmail: string,
    displayName: string,
  ): Promise<void> {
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

    await putToKeyDB(`privateKey_${userId}`, privateKey);
    await putToKeyDB(`publicKey_${userId}`, publicKey);

    publicKeyCache.delete(userId);
    await api.post('/user/pgp-key', { pgpPublicKey: publicKey }, { withCredentials: true });
  }

  /**
   * Khởi tạo E2EE cho user:
   * 1. Nếu thiết bị đã có keypair trong IndexedDB -> nạp ngay & đồng bộ trạng thái sao lưu.
   * 2. Nếu chưa có keypair local -> kiểm tra server có bản sao lưu không:
   *    - Có bản sao lưu -> trả về 'needs_restore' để người dùng nhập mã PIN khôi phục.
   *    - Chưa có bản sao lưu -> tạo keypair mới và upload public key.
   */
  static async initialize(
    userId: string,
    userEmail: string,
    displayName: string,
  ): Promise<E2EEInitializeResult> {
    const storedPrivKey = await getFromKeyDB(`privateKey_${userId}`);
    const storedPubKey = await getFromKeyDB(`publicKey_${userId}`);

    if (storedPrivKey && storedPubKey) {
      E2EEService.privateKeyArmored = storedPrivKey;
      E2EEService.publicKeyArmored = storedPubKey;
      E2EEService.privateKey = await openpgp.readPrivateKey({ armoredKey: storedPrivKey });
      E2EEService.ownPublicKey = await openpgp.readKey({ armoredKey: storedPubKey });

      api
        .post('/user/pgp-key', { pgpPublicKey: storedPubKey }, { withCredentials: true })
        .catch(() => {});

      try {
        const backupRes = await UserService.getPgpKeyBackup();
        return {
          status: 'ready',
          hasBackup: backupRes.hasBackup,
          updatedAt: backupRes.backup?.updatedAt ?? null,
        };
      } catch {
        return { status: 'ready', hasBackup: false, updatedAt: null };
      }
    }

    // Thiết bị chưa có khóa local -> kiểm tra bản sao lưu trên server trước khi tạo khóa mới
    try {
      const backupRes = await UserService.getPgpKeyBackup();
      if (backupRes.hasBackup && backupRes.backup) {
        return {
          status: 'needs_restore',
          hasBackup: true,
          updatedAt: backupRes.backup.updatedAt ?? null,
        };
      }
    } catch {
      // Nếu lỗi mạng khi kiểm tra backup thì fallback tạo mới bên dưới
    }

    await E2EEService.generateAndStoreFreshKey(userId, userEmail, displayName);
    return { status: 'ready', hasBackup: false, updatedAt: null };
  }

  /**
   * Mã hóa khóa riêng tư hiện tại bằng mã PIN (client-side) rồi đẩy bản mã lên server.
   */
  static async backupCurrentKeyWithPin(
    pin: string,
  ): Promise<{ hasBackup: boolean; updatedAt: string | null }> {
    if (!E2EEService.privateKeyArmored) {
      throw new Error('Chưa tìm thấy khóa mã hóa trên thiết bị này.');
    }

    const encrypted = await encryptPrivateKeyWithPin(E2EEService.privateKeyArmored, pin);
    return UserService.savePgpKeyBackup({
      ...encrypted,
      pgpPublicKey: E2EEService.publicKeyArmored || undefined,
    });
  }

  /**
   * Tải bản sao lưu từ server, giải mã bằng mã PIN trên trình duyệt và nạp lại vào IndexedDB.
   */
  static async restoreKeyWithPin(
    userId: string,
    pin: string,
  ): Promise<{ updatedAt: string | null }> {
    const backupRes = await UserService.getPgpKeyBackup();
    if (!backupRes.hasBackup || !backupRes.backup) {
      throw new Error('Không tìm thấy bản sao lưu khóa mã hóa trên máy chủ.');
    }

    const decryptedPrivateArmored = await decryptPrivateKeyWithPin(backupRes.backup, pin);
    const parsedPrivateKey = await openpgp.readPrivateKey({
      armoredKey: decryptedPrivateArmored,
    });
    const derivedPublicArmored = parsedPrivateKey.toPublic().armor();
    const parsedPublicKey = await openpgp.readKey({ armoredKey: derivedPublicArmored });

    E2EEService.privateKeyArmored = decryptedPrivateArmored;
    E2EEService.publicKeyArmored = derivedPublicArmored;
    E2EEService.privateKey = parsedPrivateKey;
    E2EEService.ownPublicKey = parsedPublicKey;

    await putToKeyDB(`privateKey_${userId}`, decryptedPrivateArmored);
    await putToKeyDB(`publicKey_${userId}`, derivedPublicArmored);

    publicKeyCache.delete(userId);
    api
      .post('/user/pgp-key', { pgpPublicKey: derivedPublicArmored }, { withCredentials: true })
      .catch(() => {});

    return { updatedAt: backupRes.backup.updatedAt ?? null };
  }

  /**
   * Dành cho trường hợp người dùng quên mã PIN khôi phục: xóa bản sao lưu cũ và tạo cặp khóa mới.
   */
  static async resetAndGenerateNewKey(
    userId: string,
    userEmail: string,
    displayName: string,
  ): Promise<void> {
    await UserService.deletePgpKeyBackup().catch(() => {});
    await E2EEService.generateAndStoreFreshKey(userId, userEmail, displayName);
  }

  static async deleteBackup(): Promise<void> {
    await UserService.deletePgpKeyBackup();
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
