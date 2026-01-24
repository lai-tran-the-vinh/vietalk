import api from '@/helpers/axios.helper';

class ConversationService {
    static getAllConversation = async () => {
        const response = await api.get('/conversation', {
            withCredentials: true,
        });
        return response.data.conversations;
    };
}

export default ConversationService;
