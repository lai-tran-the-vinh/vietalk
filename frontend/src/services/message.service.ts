import api from '@/helpers/axios.helper';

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
}

export default MessageService;
