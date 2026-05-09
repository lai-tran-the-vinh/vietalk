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

  static searchMessages = async (query: string) => {
    const response = await api.get(`/message/search?q=${query}`, {
      withCredentials: true,
    });
    return response.data;
  };
}

export default MessageService;
