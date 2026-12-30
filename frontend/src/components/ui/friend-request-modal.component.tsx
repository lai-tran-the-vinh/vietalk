import React, { useState } from 'react';
import { Modal, Input, Button, List, message, Typography, Image, Skeleton, Flex } from 'antd';
import Avatar from 'react-avatar';
import { ArrowLeft } from 'lucide-react';
import UserService, { type UserSearchItem } from '@/services/user.service';
import FriendService from '@/services/friend.service';
import useChatStore from '@/stores/chat.store';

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
    if (!requestMessage.trim()) {
      message.warning('Vui lòng nhập lời nhắn kết bạn');
      return;
    }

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
          const res = await FriendService.acceptRequest(user.requestId);
          if (res.conversation) {
            await useChatStore.getState().addNewConversation(res.conversation);
          }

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
      title={
        <Flex align="center" gap={8}>
          {!!requestUser && (
            <Button
              type="text"
              icon={<ArrowLeft size={17} strokeWidth={1.65} />}
              onClick={() => setRequestUser(null)}
              className="p-0! min-w-0! h-auto! flex items-center justify-center mr-4!"
            />
          )}
          <Typography.Text className="text-[15.5px]! font-[520]! text-[#18202A]!">
            {requestUser ? 'Lời nhắn kết bạn' : 'Thêm bạn'}
          </Typography.Text>
        </Flex>
      }
      open={open}
      onCancel={() => {
        if (requestUser) {
          setRequestUser(null);
        } else {
          onClose();
          setKeyword('');
          setUsers([]);
          setHasSearched(false);
          setRequestUser(null);
        }
      }}
      footer={
        requestUser ? (
          <Flex justify="end" gap={12} className="mt-20">
            <Button
              onClick={() => setRequestUser(null)}
              className="shadow-none! min-w-100! h-40! rounded-lg!"
            >
              Hủy
            </Button>
            <Button
              type="primary"
              onClick={handleSendRequest}
              loading={actionLoadingId === requestUser?._id}
              disabled={!requestMessage.trim()}
              className="shadow-none! min-w-100! h-40! rounded-lg!"
            >
              Gửi
            </Button>
          </Flex>
        ) : null
      }
    >
      {!requestUser ? (
        <>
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

          <List<any>
            dataSource={hasSearched && loading ? [1, 2, 3] : users}
            locale={{
              emptyText: !hasSearched ? (
                <div className="flex flex-col w-full min-h-250 justify-center items-center">
                  <Image
                    src="/add-friend.svg"
                    preview={false}
                    alt="No conversation"
                    width={150}
                    className="my-16!"
                  />
                  <Typography.Text className="text-[15.5px]! font-medium! text-primary!">
                    Kết nối thêm nhiều bạn mới
                  </Typography.Text>
                  <Typography.Text className="text-[#4B5563]! font-[450]! text-[13.5px]! mt-4!">
                    Hãy tìm bạn bè bằng cách nhập tên người dùng
                  </Typography.Text>
                </div>
              ) : (
                <div className="flex flex-col w-full min-h-250 justify-center items-center">
                  <Image src="/empty.svg" preview={false} alt="No conversation" width={150} />
                  <Typography.Text className="text-[15.5px]! font-medium! text-primary!">
                    Không tìm thấy người dùng
                  </Typography.Text>
                  <Typography.Text className="text-[#4B5563]! font-[450]! text-[13.5px]! mt-4!">
                    Rất tiếc, không có người dùng nào phù hợp với từ khóa của bạn
                  </Typography.Text>
                </div>
              ),
            }}
            renderItem={(item) => {
              if (hasSearched && loading) {
                return (
                  <List.Item
                    actions={[
                      <Skeleton.Button key="btn" active size="small" style={{ width: 80 }} />,
                    ]}
                  >
                    <Flex align="center" gap={12} className="flex-1 min-w-0 w-full">
                      <Skeleton.Avatar active size={48} shape="circle" className="shrink-0!" />
                      <Flex vertical gap={4} className="flex-1 min-w-0">
                        <Skeleton.Input
                          active
                          size="small"
                          style={{ width: '100%', maxWidth: 120, height: 18 }}
                        />
                        <Skeleton.Input
                          active
                          size="small"
                          style={{ width: '80%', maxWidth: 80, height: 14 }}
                        />
                      </Flex>
                    </Flex>
                  </List.Item>
                );
              }

              const user = item;
              return (
                <List.Item
                  actions={[
                    <Button
                      className={`shadow-none! min-w-110! h-36! rounded-lg! ${
                        user.status === 'friend' || user.status === 'sent'
                          ? 'border-none! hover:bg-red-50!'
                          : ''
                      }`}
                      key={user._id}
                      loading={actionLoadingId === user._id}
                      type={user.status === 'none' ? 'primary' : 'default'}
                      danger={user.status === 'friend' || user.status === 'sent'}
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
                    <Avatar
                      name={user.displayName || user.username}
                      size="40"
                      src={user.avatarUrl}
                      round={true}
                      maxInitials={2}
                      className="shrink-0!"
                    />
                    <Flex vertical gap={0} className="flex-1 min-w-0">
                      <Typography.Text className="font-medium! text-[14.5px]! text-[#18202A]! leading-snug! truncate!">
                        {user.displayName || user.username}
                      </Typography.Text>
                      <Typography.Text className="text-[#4B5563]! font-[450]! text-[12.5px]! truncate!">
                        @{user.username}
                      </Typography.Text>
                    </Flex>
                  </Flex>
                </List.Item>
              );
            }}
          />
        </>
      ) : (
        <div className="py-20">
          <Flex align="center" gap={12} className="mb-20">
            <Avatar
              name={requestUser.displayName || requestUser.username}
              size="48"
              src={requestUser.avatarUrl}
              round={true}
              maxInitials={2}
              className="shrink-0!"
            />
            <Flex vertical gap={0} className="flex-1 min-w-0">
              <Typography.Text className="font-medium! text-[14.5px]! text-[#18202A]! leading-snug! truncate!">
                {requestUser.displayName || requestUser.username}
              </Typography.Text>
              <Typography.Text className="text-[#4B5563]! font-[450]! text-[12.5px]! truncate!">
                @{requestUser.username}
              </Typography.Text>
            </Flex>
          </Flex>
          <Typography.Text className="block! mb-8! text-[#4B5563]! font-[450]! text-[13.5px]!">
            Bạn muốn gửi lời nhắn gì đến{' '}
            <span className="font-medium text-[#18202A]">
              {requestUser?.displayName || requestUser?.username}
            </span>
            ?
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
      )}
    </Modal>
  );
};

export default FriendRequestModal;
