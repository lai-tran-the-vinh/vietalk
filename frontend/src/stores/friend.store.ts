import { create } from 'zustand';
import FriendService from '@/services/friend.service';
import database from '@/database/index.database';
import type { UserInterface } from '@/interfaces/user.interface';
import useMessageStore from './message.store';
import useChatStore from './chat.store';

export type FriendType = Partial<UserInterface>;

export interface FriendRequest {
  _id: string;
  from?: FriendType | string;
  to?: FriendType | string;
  message?: string;
  createdAt?: Date | string | number;
}

interface FriendStoreInterface {
  friendsList: FriendType[];
  sentRequests: FriendRequest[];
  receivedRequests: FriendRequest[];
  loading: boolean;
  actionLoadingId: string | null;

  // Actions
  fetchData: (options?: { silent?: boolean }) => Promise<void>;
  loadFromLocal: () => Promise<void>;
  sendRequest: (to: string, message?: string) => Promise<boolean>;
  removeFriend: (userId: string) => Promise<void>;
  cancelRequest: (requestId: string) => Promise<void>;
  acceptRequest: (requestId: string) => Promise<void>;
  declineRequest: (requestId: string) => Promise<void>;
  clearState: () => void;
}

const useFriendStore = create<FriendStoreInterface>((set, get) => ({
  friendsList: [],
  sentRequests: [],
  receivedRequests: [],
  loading: false,
  actionLoadingId: null,

  clearState: () => {
    set({
      friendsList: [],
      sentRequests: [],
      receivedRequests: [],
      loading: false,
      actionLoadingId: null,
    });
  },

  loadFromLocal: async () => {
    try {
      const localFriends = await database.friends.toArray();
      const localRequests = await database.friendRequests.toArray();

      // Note: We need to map the local DB structure to the store structure
      // For simplicity, we assume we store the full objects in DB for now
      // (I will update index.database.ts to support this better if needed)

      set({
        friendsList: localFriends as unknown as FriendType[],
        sentRequests: localRequests.filter(
          (r) => typeof r.to === 'object',
        ) as unknown as FriendRequest[],
        receivedRequests: localRequests.filter(
          (r) => typeof r.from === 'object',
        ) as unknown as FriendRequest[],
      });
    } catch (error) {
      console.error('Failed to load friends from local:', error);
    }
  },

  fetchData: async (options) => {
    try {
      // Chỉ hiện skeleton nếu chưa có dữ liệu trong store
      const hasData =
        get().friendsList.length > 0 ||
        get().sentRequests.length > 0 ||
        get().receivedRequests.length > 0;

      if (!options?.silent && !hasData) {
        set({ loading: true });
      }

      // Tải từ local DB
      await get().loadFromLocal();

      // Nếu sau khi tải local mà đã có dữ liệu thì tắt loading ngay để hiện data
      const hasLocalData =
        get().friendsList.length > 0 ||
        get().sentRequests.length > 0 ||
        get().receivedRequests.length > 0;
      if (hasLocalData) {
        set({ loading: false });
      }

      const [friendsRes, requestsRes] = await Promise.all([
        FriendService.getAllFriends(),
        FriendService.getAllRequests(),
      ]);

      const friends = friendsRes.friends;
      const sent = requestsRes.sent;
      const received = requestsRes.received;

      set({
        friendsList: friends,
        sentRequests: sent,
        receivedRequests: received,
        loading: false,
      });

      // Sync to IndexedDB
      await database.transaction('rw', database.friends, database.friendRequests, async () => {
        await database.friends.clear();
        await database.friends.bulkAdd(friends as any);

        await database.friendRequests.clear();
        await database.friendRequests.bulkAdd([...sent, ...received] as any);
      });
    } catch (error) {
      console.error('Lỗi khi lấy dữ liệu:', error);
      set({ loading: false });
      throw error;
    }
  },

  sendRequest: async (to: string, note?: string) => {
    const message = useMessageStore.getState();
    try {
      set({ actionLoadingId: to });
      await FriendService.sendFriendRequest({ to, message: note });
      message.success('Đã gửi lời mời kết bạn.');
      await get().fetchData({ silent: true });
      return true;
    } catch (error) {
      console.error('Lỗi khi gửi lời mời kết bạn:', error);
      message.error('Không thể gửi lời mời kết bạn.');
      return false;
    } finally {
      set({ actionLoadingId: null });
    }
  },

  removeFriend: async (userId: string) => {
    const message = useMessageStore.getState();
    try {
      set({ actionLoadingId: userId });
      await FriendService.removeFriend(userId);
      set((state) => ({
        friendsList: state.friendsList.filter((f) => f._id !== userId),
      }));
      await database.friends.delete(userId);
      message.success('Đã hủy kết bạn');
      await get().fetchData({ silent: true });
    } catch (error) {
      console.error('Lỗi khi hủy kết bạn:', error);
      message.error('Không thể hủy kết bạn');
    } finally {
      set({ actionLoadingId: null });
    }
  },

  cancelRequest: async (requestId: string) => {
    const message = useMessageStore.getState();
    try {
      set({ actionLoadingId: requestId });
      await FriendService.cancelRequest(requestId);
      set((state) => ({
        sentRequests: state.sentRequests.filter((r) => r._id !== requestId),
      }));
      await database.friendRequests.delete(requestId);
      message.success('Đã hủy lời mời');
      await get().fetchData({ silent: true });
    } catch (error) {
      console.error('Lỗi khi hủy lời mời:', error);
      message.error('Không thể hủy lời mời');
    } finally {
      set({ actionLoadingId: null });
    }
  },

  acceptRequest: async (requestId: string) => {
    const message = useMessageStore.getState();
    try {
      set({ actionLoadingId: requestId });
      const res = await FriendService.acceptRequest(requestId);
      await database.friendRequests.delete(requestId);
      if (res.conversation) {
        await useChatStore.getState().addNewConversation(res.conversation);
      }
      message.success('Đã chấp nhận lời mời');
      await get().fetchData({ silent: true });
    } catch (error) {
      console.error('Lỗi khi chấp nhận lời mời:', error);
      message.error('Không thể chấp nhận lời mời');
    } finally {
      set({ actionLoadingId: null });
    }
  },

  declineRequest: async (requestId: string) => {
    const message = useMessageStore.getState();
    try {
      set({ actionLoadingId: requestId });
      await FriendService.declineRequest(requestId);
      set((state) => ({
        receivedRequests: state.receivedRequests.filter((r) => r._id !== requestId),
      }));
      await database.friendRequests.delete(requestId);
      message.success('Đã từ chối lời mời');
      await get().fetchData({ silent: true });
    } catch (error) {
      console.error('Lỗi khi từ chối lời mời:', error);
      message.error('Không thể từ chối lời mời');
    } finally {
      set({ actionLoadingId: null });
    }
  },
}));

export default useFriendStore;
