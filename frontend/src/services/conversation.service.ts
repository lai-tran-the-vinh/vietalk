import api from '@/helpers/axios.helper';

class ConversationService {
  static getAllConversations = async () => {
    const response = await api.get('/conversation', {
      withCredentials: true,
    });
    return response.data.conversations;
  };

  static createConversation = async (
    type: 'direct' | 'group',
    memberIds: string[],
    name?: string,
  ) => {
    const response = await api.post(
      '/conversation',
      { type, memberIds, name },
      { withCredentials: true },
    );
    return response.data.conversation;
  };

  static getConversationMessages = async (conversationId: string, cursor: string | null = null) => {
    const response = await api.get('/conversation/' + conversationId + '/messages', {
      withCredentials: true,
      params: {
        limit: 20,
        cursor,
      },
    });
    return response.data;
  };
  static deleteConversation = async (conversationId: string) => {
    const response = await api.delete('/conversation/' + conversationId, {
      withCredentials: true,
    });
    return response.data;
  };

  static setConversationMuted = async (conversationId: string, muted: boolean) => {
    const response = await api.patch(
      `/conversation/${conversationId}/mute`,
      { muted },
      { withCredentials: true },
    );
    return response.data;
  };
}

export default ConversationService;
