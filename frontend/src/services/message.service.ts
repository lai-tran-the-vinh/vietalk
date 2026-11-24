import api from '@/helpers/axios.helper';
import database from '@/database/index.database';
import E2EEService from '@/services/e2ee.service';
import { removeAccents } from '@/helpers/text.helper';
import useAuthenticationStore from '@/stores/authentication.store';
import type { MessageInterface } from '@/interfaces/message.interface';

class MessageService {
  static sendDirectMessage = async (
    recipientId: string,
    content: string,
    conversationId: string,
  ) => {
    const response = await api.post(
      '/message/direct',
      { recipientId, content, conversationId },
      { withCredentials: true },
    );
    return response.data.message;
  };

  static searchMessages = async (query: string, conversationId?: string) => {
    const params = new URLSearchParams({ q: query });
    if (conversationId) params.append('conversationId', conversationId);
    const response = await api.get(`/message/search?${params.toString()}`, {
      withCredentials: true,
    });
    return response.data;
  };

  /**
   * Tìm kiếm tin nhắn hỗ trợ E2EE (dùng chung cho SidebarSearch và ChatSearchPanel):
   * 1. Đảm bảo E2EEService đã khởi tạo
   * 2. Giải mã mọi tin nhắn còn ở dạng PGP trong IndexedDB rồi mới khớp từ khóa không dấu
   * 3. Nếu local trống → fallback API server, giải mã và lọc lại trên nội dung chữ thuần
   */
  static searchDecryptedMessages = async (
    rawQuery: string,
    conversationId?: string,
  ): Promise<MessageInterface[]> => {
    const trimmed = rawQuery.trim();
    if (!trimmed) return [];

    const currentUser = useAuthenticationStore.getState().user;
    if (!E2EEService.isInitialized() && currentUser) {
      await E2EEService.initialize(
        currentUser._id,
        currentUser.email,
        currentUser.displayName,
      ).catch(() => {});
    }

    const normalizedKeyword = removeAccents(trimmed).toLowerCase();
    const localPool = conversationId
      ? await database.messages.where('conversationId').equals(conversationId).toArray()
      : await database.messages.toArray();

    const decryptedUpdates: MessageInterface[] = [];
    const matched: MessageInterface[] = [];

    for (const msg of localPool) {
      const { searchableText, wasCiphertext } = await E2EEService.decryptForSearch(msg.content);
      if (searchableText === null) continue;

      const resolvedMsg: MessageInterface = wasCiphertext
        ? { ...msg, content: searchableText, isEncrypted: false }
        : msg;

      if (wasCiphertext) {
        decryptedUpdates.push(resolvedMsg);
      }

      if (removeAccents(searchableText).toLowerCase().includes(normalizedKeyword)) {
        matched.push(resolvedMsg);
      }
    }

    if (decryptedUpdates.length > 0) {
      await database.messages.bulkPut(decryptedUpdates);
    }

    let finalResults = matched;

    if (finalResults.length === 0) {
      try {
        const apiResponse = await MessageService.searchMessages(trimmed, conversationId);
        if (apiResponse.success && apiResponse.data?.length > 0) {
          const toCache: MessageInterface[] = [];
          const apiMatched: MessageInterface[] = [];

          for (const m of apiResponse.data as MessageInterface[]) {
            const { searchableText } = await E2EEService.decryptForSearch(m.content);
            if (searchableText === null) continue;

            const normalizedMsg: MessageInterface = {
              ...m,
              content: searchableText,
              conversationId: m.conversationId || conversationId || '',
              type: m.type || 'text',
              isEncrypted: false,
            };
            toCache.push(normalizedMsg);

            if (removeAccents(searchableText).toLowerCase().includes(normalizedKeyword)) {
              apiMatched.push(normalizedMsg);
            }
          }

          if (toCache.length > 0) {
            await database.messages.bulkPut(toCache);
          }
          finalResults = apiMatched;
        }
      } catch {
        // API lỗi không block UX
      }
    }

    finalResults.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    return finalResults;
  };

  static getConversationLocalMessages = async (
    conversationId: string,
  ): Promise<MessageInterface[]> => {
    if (!conversationId) return [];
    return database.messages.where('conversationId').equals(conversationId).toArray();
  };
}

export default MessageService;
