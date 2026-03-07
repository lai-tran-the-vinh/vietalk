import { create } from 'zustand';
import type { MessageInstance } from 'antd/es/message/interface';

interface MessageStoreInterface {
    messageApi: MessageInstance | null;
    success: (content: string) => void;
    error: (content: string, duration?: number) => void;
    warning: (content: string, duration?: number) => void;
    setMessageApi: (message: MessageInstance) => void;
}

const useMessageStore = create<MessageStoreInterface>((set, get) => ({
    messageApi: null,
    success: (content) => {
        get().messageApi?.open({
            type: 'success',
            content,
        });
    },
    error: (content) => {
        get().messageApi?.open({
            type: 'error',
            content,
        });
    },
    warning: (content) => {
        get().messageApi?.open({
            type: 'warning',
            content,
        });
    },
    setMessageApi: (message) => {
        set({ messageApi: message });
    },
}));

export default useMessageStore;
