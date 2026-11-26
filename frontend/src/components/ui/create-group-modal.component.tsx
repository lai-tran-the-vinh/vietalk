import { Modal, Input, List, Checkbox, Typography, Flex, Button, message } from 'antd';
import Avatar from 'react-avatar';
import { Search } from 'lucide-react';
import { useState, useEffect, useMemo } from 'react';
import FriendService from '@/services/friend.service';
import useChatStore from '@/stores/chat.store';
import ConversationService from '@/services/conversation.service';

interface CreateGroupModalProps {
  open: boolean;
  onClose: () => void;
}

interface FriendItem {
  _id: string;
  displayName?: string;
  avatarUrl?: string;
}

const CreateGroupModal = ({ open, onClose }: CreateGroupModalProps) => {
  const [groupName, setGroupName] = useState('');
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);

  const setSelectedConversation = useChatStore((state) => state.setSelectedConversation);
  const updateConversationSidebar = useChatStore((state) => state.updateConversationSidebar);

  useEffect(() => {
    if (open) {
      loadFriends();
      setGroupName('');
      setSelectedFriends([]);
      setSearchQuery('');
    }
  }, [open]);

  const loadFriends = async () => {
    setLoading(true);
    try {
      const response = await FriendService.getAllFriends();
      setFriends(response.friends);
    } catch (error) {
      console.error('Lỗi khi tải danh sách bạn bè:', error);
      message.error('Không thể tải danh sách bạn bè');
    } finally {
      setLoading(false);
    }
  };

  const filteredFriends = useMemo(() => {
    return friends.filter((friend) =>
      friend.displayName?.toLowerCase().includes(searchQuery.toLowerCase()),
    );
  }, [friends, searchQuery]);

  const handleToggleFriend = (friendId: string) => {
    setSelectedFriends((prev) =>
      prev.includes(friendId) ? prev.filter((id) => id !== friendId) : [...prev, friendId],
    );
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim()) {
      message.warning('Vui lòng nhập tên nhóm');
      return;
    }
    if (selectedFriends.length < 2) {
      message.warning('Vui lòng chọn ít nhất 2 thành viên');
      return;
    }

    setCreating(true);
    try {
      const newConversation = await ConversationService.createConversation(
        'group',
        selectedFriends,
        groupName.trim(),
      );

      updateConversationSidebar(newConversation);
      setSelectedConversation(newConversation);
      message.success(`Đã tạo nhóm "${groupName}" thành công`);
      onClose();
    } catch (error: any) {
      console.error('Lỗi khi tạo nhóm:', error);
      message.error(error.response?.data?.message || 'Không thể tạo nhóm');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal
      centered
      title={<Typography.Text className="text-lg! font-medium!">Tạo nhóm mới</Typography.Text>}
      open={open}
      onCancel={onClose}
      footer={[
        <Button key="cancel" onClick={onClose} className="shadow-none! px-20! h-40! rounded-lg!">
          Hủy
        </Button>,
        <Button
          key="create"
          type="primary"
          loading={creating}
          onClick={handleCreateGroup}
          disabled={!groupName.trim() || selectedFriends.length < 2}
          className="shadow-none! px-20! h-40! rounded-lg!"
        >
          Tạo nhóm ({selectedFriends.length})
        </Button>,
      ]}
    >
      <div className="flex flex-col gap-16 my-20">
        <Input
          placeholder="Nhập tên nhóm..."
          value={groupName}
          onChange={(e) => setGroupName(e.target.value)}
          className="h-40! rounded-lg!"
        />

        <Input
          placeholder="Tìm kiếm bạn bè..."
          prefix={<Search size={15} className="text-gray-400" />}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="h-40! rounded-lg!"
          allowClear
        />

        <Typography.Text className="text-gray-500! text-sm!">
          Đã chọn {selectedFriends.length} thành viên (tối thiểu 2)
        </Typography.Text>
      </div>

      <div
        className="custom-scrollbar"
        style={{
          maxHeight: 300,
          overflowY: 'auto',
        }}
      >
        <List
          loading={loading}
          dataSource={filteredFriends}
          renderItem={(friend) => (
            <List.Item
              className="hover:bg-gray-50! cursor-pointer px-12! py-8! rounded-lg! border-none! transition-colors"
              onClick={() => handleToggleFriend(friend._id)}
            >
              <Flex align="center" justify="space-between" className="w-full!">
                <Flex align="center" gap={12}>
                  <Avatar size="40" src={friend.avatarUrl} name={friend.displayName} round={true} />
                  <Typography.Text className="font-medium! text-[16px]! leading-tight!">
                    {friend.displayName}
                  </Typography.Text>
                </Flex>
                <Checkbox
                  checked={selectedFriends.includes(friend._id)}
                  onChange={() => {}} // Handle via List.Item onClick
                />
              </Flex>
            </List.Item>
          )}
          locale={{ emptyText: 'Không tìm thấy bạn bè' }}
        />
      </div>
    </Modal>
  );
};

export default CreateGroupModal;
