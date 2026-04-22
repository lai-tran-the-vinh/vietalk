import api from '@/helpers/axios.helper';

export interface SendFriendRequestPayload {
    to: string;
    message?: string;
}

export interface FriendRequest {
    _id: string;
    from: string;
    to: string;
    message?: string;
}

export interface SendFriendRequestResponse {
    message: string;
    friendRequest: FriendRequest;
}

export interface AcceptFriendResponse {
    message: string;
    newFriend: {
        _id: string;
        displayName?: string;
        avatarUrl?: string;
    };
}

export interface GetAllFriendsResponse {
    friends: Array<{
        _id: string;
        displayName?: string;
        avatarUrl?: string;
    }>;
}

export interface GetAllRequestsResponse {
    sent: any[];
    received: any[];
}

class FriendService {
    static async sendFriendRequest(
        payload: SendFriendRequestPayload
    ): Promise<SendFriendRequestResponse> {
        const res = await api.post('/friend/request', payload);
        return res.data;
    }

    static async acceptRequest(
        requestId: string
    ): Promise<AcceptFriendResponse> {
        const res = await api.post(`/friend/request/${requestId}/accept`);
        return res.data;
    }

    static async declineRequest(requestId: string): Promise<void> {
        await api.post(`/friend/request/${requestId}/decline`);
    }

    static async cancelRequest(
        requestId: string
    ): Promise<{ message: string }> {
        const res = await api.delete(`/friend/request/${requestId}`);
        return res.data;
    }

    static async removeFriend(userId: string): Promise<{ message: string }> {
        const res = await api.delete(`/friend/${userId}`);
        return res.data;
    }

    static async getAllFriends(): Promise<GetAllFriendsResponse> {
        const res = await api.get('/friend');
        return res.data;
    }

    static async getAllRequests(): Promise<GetAllRequestsResponse> {
        const res = await api.get('/friend/requests');
        return res.data;
    }
}

export default FriendService;
