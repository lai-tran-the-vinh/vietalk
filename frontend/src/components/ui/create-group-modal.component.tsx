import { Modal, Input, List, Checkbox, Avatar, Typography, Flex, Button, message } from 'antd';
import { SearchOutlined, UsergroupAddOutlined } from '@ant-design/icons';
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
      title={
        <Flex align="center" gap={8}>
          <UsergroupAddOutlined style={{ color: 'var(--color-primary)', fontSize: 20 }} />
          <Typography.Text strong style={{ fontSize: 18 }}>Tạo nhóm mới</Typography.Text>
        </Flex>
      }
      open={open}
      onCancel={onClose}
      footer={[
        <Button key="cancel" onClick={onClose}>
          Hủy
        </Button>,
        <Button
          key="create"
          type="primary"
          loading={creating}
          onClick={handleCreateGroup}
          disabled={!groupName.trim() || selectedFriends.length < 2}
          style={{ backgroundColor: 'var(--color-primary)' }}
        >
          Tạo nhóm ({selectedFriends.length})
        </Button>,
      ]}
      width={450}
      centered
      styles={{
        header: { borderBottom: '1px solid #f0f0f0', paddingBottom: 12 },
        body: { padding: '20px 0' },
      }}
    >
      <div style={{ padding: '0 24px' }}>
        <Input
          placeholder="Nhập tên nhóm..."
          value={groupName}
          onChange={(e) => setGroupName(e.target.value)}
          size="large"
          variant="filled"
          className="mb-4!"
          style={{ borderRadius: 8 }}
        />

        <Input
          placeholder="Tìm kiếm bạn bè..."
          prefix={<SearchOutlined />}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          variant="filled"
          className="mb-4!"
          style={{ borderRadius: 8 }}
        />
        
        <Typography.Text type="secondary" className="block! mb-2!">
          Đã chọn {selectedFriends.length} thành viên (tối thiểu 2)
        </Typography.Text>
      </div>

      <div 
        className="custom-scrollbar" 
        style={{ 
          maxHeight: 300, 
          overflowY: 'auto',
          borderTop: '1px solid #f0f0f0',
          padding: '0 8px'
        }}
      >
        <List
          loading={loading}
          dataSource={filteredFriends}
          renderItem={(friend) => (
            <List.Item
              className="hover:bg-gray-50! cursor-pointer px-4! py-3! rounded-lg!"
              onClick={() => handleToggleFriend(friend._id)}
              style={{ borderBottom: 'none' }}
            >
              <Flex align="center" justify="space-between" className="w-full!">
                <Flex align="center" gap={12}>
                  <Avatar src={friend.avatarUrl} size={40}>
                    {friend.displayName?.charAt(0)}
                  </Avatar>
                  <Typography.Text>{friend.displayName}</Typography.Text>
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
