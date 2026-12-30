import { Modal, Typography, Button, message } from 'antd';
import useChatStore from '@/stores/chat.store';
import { useState } from 'react';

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
  const [loading, setLoading] = useState(false);
  const handleDeleteConversation = useChatStore((state) => state.handleDeleteConversation);

  const onConfirm = async () => {
    if (!conversationId) return;

    setLoading(true);
    try {
      await handleDeleteConversation(conversationId);
      onClose();
    } catch (error) {
      console.error('Lỗi khi xóa hội thoại:', error);
      message.error('Không thể xóa cuộc hội thoại. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      centered
      title={<Typography.Text className="text-[15.5px]! font-[520]! text-[#18202A]!">Xóa hội thoại</Typography.Text>}
      open={open}
      onCancel={onClose}
      footer={[
        <Button key="cancel" onClick={onClose} className="shadow-none! px-20! h-40! rounded-lg!">
          Hủy
        </Button>,
        <Button
          key="delete"
          type="primary"
          danger
          loading={loading}
          onClick={onConfirm}
          className="shadow-none! px-20! h-40! rounded-lg!"
        >
          Xóa hội thoại
        </Button>,
      ]}
    >
      <div className="my-16">
        <Typography.Text className="text-[#4B5563]! font-[450]! text-[14px]! leading-relaxed!">
          Bạn có chắc chắn muốn xóa đoạn hội thoại này? Tất cả tin nhắn sẽ bị xóa vĩnh viễn và không
          thể khôi phục.
        </Typography.Text>
      </div>
    </Modal>
  );
};

export default ConversationDeleteModal;
