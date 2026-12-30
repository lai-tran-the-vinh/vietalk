import { message } from 'antd';
import useChatStore from '@/stores/chat.store';
import ConfirmModal from './confirm-modal.component';

interface ConversationDeleteModalProps {
  open: boolean;
  onClose: () => void;
  conversationId: string | null;
}

const ConversationDeleteModal = ({
  open,
  onClose,
  conversationId,
}: ConversationDeleteModalProps) => {
  const handleDeleteConversation = useChatStore((state) => state.handleDeleteConversation);

  const onConfirm = async () => {
    if (!conversationId) return;

    try {
      await handleDeleteConversation(conversationId);
    } catch (error) {
      console.error('Lỗi khi xóa hội thoại:', error);
      message.error('Không thể xóa cuộc hội thoại. Vui lòng thử lại sau.');
      throw error;
    }
  };

  return (
    <ConfirmModal
      open={open}
      title="Xóa hội thoại"
      description="Bạn có chắc chắn muốn xóa đoạn hội thoại này? Tất cả tin nhắn sẽ bị xóa vĩnh viễn và không thể khôi phục."
      confirmText="Xóa hội thoại"
      danger
      onCancel={onClose}
      onConfirm={onConfirm}
    />
  );
};

export default ConversationDeleteModal;
