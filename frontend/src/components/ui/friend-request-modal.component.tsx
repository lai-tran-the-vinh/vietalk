import React, { useState } from 'react';
import {
  Modal,
  Input,
  Button,
  List,
  message,
  Typography,
  Image,
  Skeleton,
  Avatar,
  Flex,
} from 'antd';
import { UserOutlined } from '@ant-design/icons';
import UserService, { type UserSearchItem } from '@/services/user.service';
import FriendService from '@/services/friend.service';

interface FriendRequestModalProps {
  open: boolean;
  onClose: () => void;
}

enum FriendRequestStatus {
  NONE = 'none',
  FRIEND = 'friend',
  SENT = 'sent',
  RECEIVED = 'received',
}

const FriendRequestModal: React.FC<FriendRequestModalProps> = ({ open, onClose }) => {
  const [keyword, setKeyword] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [users, setUsers] = useState<UserSearchItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const [requestUser, setRequestUser] = useState<any>(null);
  const [requestMessage, setRequestMessage] = useState<string>('Xin chào, mình kết bạn nhé!');

  const handleSearch = async () => {
    if (!keyword.trim()) return;

    setLoading(true);
    setHasSearched(true);

    try {
      const res = await UserService.searchUsers(keyword);
      setUsers(res.data);
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Lỗi tìm kiếm');
    } finally {
      setLoading(false);
    }
  };

  // Helper
  const updateUser = (id: string, data: Partial<any>) => {
    setUsers((prev) => prev.map((u) => (u._id === id ? { ...u, ...data } : u)));
  };

  const handleSendRequest = async () => {
    if (!requestUser) return;
    try {
      setActionLoadingId(requestUser._id);
      const res = await FriendService.sendFriendRequest({
        to: requestUser._id,
        message: requestMessage.trim(),
      });

      message.success('Đã gửi lời mời');

      updateUser(requestUser._id, {
        status: FriendRequestStatus.SENT,
        requestId: res.friendRequest._id,
      });
      setRequestUser(null);
      setRequestMessage('Xin chào, mình kết bạn nhé!');
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Lỗi gửi lời mời');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAction = async (user: any) => {
    try {
      if (user.status !== FriendRequestStatus.NONE) {
        setActionLoadingId(user._id);
      }

      switch (user.status) {
        case FriendRequestStatus.NONE: {
          setRequestUser(user);
          break;
        }

        case FriendRequestStatus.SENT: {
          await FriendService.cancelRequest(user.requestId);

          message.success('Đã hủy lời mời');

          updateUser(user._id, {
            status: FriendRequestStatus.NONE,
            requestId: undefined,
          });
          break;
        }

        case FriendRequestStatus.RECEIVED: {
          await FriendService.acceptRequest(user.requestId);

          message.success('Đã trở thành bạn bè');

          updateUser(user._id, {
            status: FriendRequestStatus.FRIEND,
            requestId: undefined,
          });
          break;
        }

        case FriendRequestStatus.FRIEND: {
          await FriendService.removeFriend(user._id);

          message.success('Đã hủy kết bạn');

          updateUser(user._id, {
            status: FriendRequestStatus.NONE,
          });
          break;
        }
      }
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Lỗi thao tác');
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <Modal
      centered
      title={<Typography.Text className="text-lg! font-medium!">Thêm bạn</Typography.Text>}
      open={open}
      onCancel={onClose}
      footer={null}
    >
      <div className="flex gap-8 my-20">
        <Input
          placeholder="Nhập tên người dùng"
          allowClear
          onClear={() => {
            setUsers([]);
            setKeyword('');
            setHasSearched(false);
          }}
          value={keyword}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
            const value = e.target.value;
            setKeyword(value);

            if (!value.trim()) {
              setHasSearched(false);
              setUsers([]);
            }
          }}
          onPressEnter={handleSearch}
          className="h-40! rounded-lg! flex-1! min-w-0!"
        />
        <Button
          type="primary"
          onClick={handleSearch}
          loading={loading}
          disabled={loading || !keyword.trim()}
          className="shadow-none! px-20! h-40! rounded-lg!"
        >
          Tìm kiếm
        </Button>
      </div>

      {/* Skeleton loading */}
      {hasSearched && loading && (
        <List
          dataSource={[1, 2, 3]}
          renderItem={() => (
            <List.Item
              actions={[<Skeleton.Button key="btn" active size="small" style={{ width: 80 }} />]}
            >
              <Flex align="center" gap={12} className="flex-1 min-w-0 w-full">
                <Skeleton.Avatar active size={48} shape="circle" className="shrink-0!" />
                <Flex vertical gap={4} className="flex-1 min-w-0">
                  <Skeleton.Input active size="small" style={{ width: '100%', maxWidth: 120, height: 18 }} />
                  <Skeleton.Input active size="small" style={{ width: '80%', maxWidth: 80, height: 14 }} />
                </Flex>
              </Flex>
            </List.Item>
          )}
        />
      )}

      {hasSearched && !loading && (
        <List<any>
          dataSource={users}
          locale={{
            emptyText: (
              <div className="flex flex-col w-full h-full justify-center items-center">
                <Image src="/empty.svg" preview={false} alt="No conversation" width={150} />
                <Typography.Text className="text-[16px]! text-primary! font-medium!">
                  Không tìm thấy người dùng
                </Typography.Text>
                <Typography.Text className="text-gray-700! text-sm!">
                  Rất tiếc, không có người dùng nào phù hợp với từ khóa của bạn
                </Typography.Text>
              </div>
            ),
          }}
          renderItem={(user) => (
            <List.Item
              actions={[
                <Button
                  className="shadow-none! min-w-100! min-h-35! rounded-lg!"
                  key={user._id}
                  loading={actionLoadingId === user._id}
                  type={user.status === 'none' ? 'primary' : 'default'}
                  danger={user.status === 'friend'}
                  onClick={() => handleAction(user)}
                >
                  {user.status === 'none' && 'Kết bạn'}
                  {user.status === 'sent' && 'Hủy lời mời'}
                  {user.status === 'received' && 'Chấp nhận'}
                  {user.status === 'friend' && 'Hủy kết bạn'}
                </Button>,
              ]}
            >
              <Flex align="center" gap={12} className="flex-1 min-w-0 w-full">
                <Avatar size={40} src={user.avatarUrl} icon={<UserOutlined />} className="shrink-0!" />
                <Flex vertical gap={0} className="flex-1 min-w-0">
                  <Typography.Text className="font-medium! text-[16px]! leading-tight! truncate!">
                    {user.displayName || user.username}
                  </Typography.Text>
                  <Typography.Text className="text-gray-500! text-sm! truncate!">
                    @{user.username}
                  </Typography.Text>
                </Flex>
              </Flex>
            </List.Item>
          )}
        />
      )}

      {!hasSearched && (
        <div className="flex flex-col w-full h-full justify-center items-center">
          <Image
            src="/add-friend.svg"
            preview={false}
            alt="No conversation"
            width={150}
            className="my-16!"
          />
          <Typography.Text className="text-[16px]! text-primary!">
            Kết nối thêm nhiều bạn mới
          </Typography.Text>
          <Typography.Text className="text-gray-700! text-sm!">
            Hãy tìm bạn bè bằng cách nhập tên người dùng
          </Typography.Text>
        </div>
      )}

      {/* Secondary modal for friend request message */}
      <Modal
        title={<Typography.Text className="text-base! font-medium!">Lời nhắn kết bạn</Typography.Text>}
        open={!!requestUser}
        onCancel={() => setRequestUser(null)}
        onOk={handleSendRequest}
        okText="Gửi"
        cancelText="Hủy"
        okButtonProps={{ className: 'shadow-none!' }}
      >
        <div className="py-10">
          <Typography.Text className="block mb-8 text-gray-600!">
            Bạn muốn gửi lời nhắn gì đến <strong>{requestUser?.displayName || requestUser?.username}</strong>?
          </Typography.Text>
          <Input.TextArea
            value={requestMessage}
            onChange={(e) => setRequestMessage(e.target.value)}
            rows={4}
            maxLength={300}
            showCount
            placeholder="Xin chào, mình kết bạn nhé!"
            className="rounded-lg!"
          />
        </div>
      </Modal>
    </Modal>
  );
};

export default FriendRequestModal;
