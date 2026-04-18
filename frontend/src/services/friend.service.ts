import api from "@/helpers/axios.helper";

export interface SendFriendRequestPayload {
    to: string;
    message?: string;
}

export interface SendFriendRequestResponse {
    message: string;
    friendRequest: {
        _id: string;
        from: string;
        to: string;
        message?: string;
    };
}

class FriendService {
    static async sendFriendRequest(
        payload: SendFriendRequestPayload
    ): Promise<SendFriendRequestResponse> {
        const response = await api.post("/friends/request", payload);
        return response.data;
    }
}

export default FriendService;