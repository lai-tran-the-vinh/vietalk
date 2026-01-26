import api from '@/helpers/axios.helper';

class ConversationService {
    static getAllConversations = async () => {
        const response = await api.get('/conversation', {
            withCredentials: true,
        });
        return response.data.conversations;
    };

    static getConversationMessages = async (
        conversationId: string,
        cursor: string | null = null
    ) => {
        const response = await api.get(
            '/conversation/' + conversationId + '/messages',
            {
                withCredentials: true,
                params: {
                    limit: 20,
                    cursor,
                },
            }
        );
        return response.data;
    };
}

export default ConversationService;
