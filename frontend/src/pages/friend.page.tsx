import { useEffect, useState, useMemo } from 'react';
import {
  Typography,
  List,
  Button,
  Skeleton,
  Flex,
  Dropdown,
  Tag,
  Input,
  Select,
} from 'antd';
import { Ellipsis, MailOpen, Search, Send, UserRound, Users, UsersRound } from 'lucide-react';
import Avatar from 'react-avatar';
import useChatStore from '@/stores/chat.store';
import useFriendStore from '@/stores/friend.store';
import { useNavigate } from 'react-router';
import type { UserInterface } from '@/interfaces/user.interface';
import type { ChatStoreInterface } from '@/interfaces/chat.interface';
import { removeAccents } from '@/helpers/text.helper';
import SidebarSearch from '@/components/ui/sidebar-search.component';

type TabType = 'friends-list' | 'groups-list' | 'sent-requests' | 'received-requests';

const EmptyState = ({ title, description }: { title: string; description: string }) => (
  <div className="flex-1 flex flex-col items-center justify-center text-center px-16 py-24 pb-56 select-none">
    <img
      src="/empty.svg"
      alt={title}
      draggable={false}
      className="w-190 sm:w-220 h-auto object-contain mb-12"
    />
    <div className="text-[16px] font-medium text-[#18202A] leading-snug">{title}</div>
    <div className="text-[14px] font-[450] text-[#4B5563] mt-6 max-w-360 leading-relaxed">
      {description}
    </div>
  </div>
);

const Friend: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabType>('friends-list');
  const [searchFriend, setSearchFriend] = useState('');
  const [sortOrder, setSortOrder] = useState<'A-Z' | 'Z-A'>('A-Z');
  const [isGlobalSearching, setIsGlobalSearching] = useState(false);

  const {
    friendsList,
    sentRequests,
    receivedRequests,
    loading,
    actionLoadingId,
    fetchData,
    removeFriend,
    cancelRequest,
    acceptRequest,
    declineRequest,
  } = useFriendStore();

  const openOrCreateDirectConversation = useChatStore(
    (store) => store.openOrCreateDirectConversation,
  );
  const conversations = useChatStore((store: ChatStoreInterface) => store.conversations);
  const setSelectedConversation = useChatStore(
    (store: ChatStoreInterface) => store.setSelectedConversation,
  );
  const groupConversations = conversations.filter((c) => c.type === 'group');

  useEffect(() => {
    fetchData();
  }, []);

  // Filter & sort cho danh sách bạn bè ở nội dung bên phải
  const filteredFriends = useMemo(() => {
    let list = [...friendsList];
    const query = removeAccents(searchFriend.toLowerCase().trim());
    if (query) {
      list = list.filter((f) => {
        const name = removeAccents((f.displayName || '').toLowerCase());
        const username = removeAccents((f.username || '').toLowerCase());
        return name.includes(query) || username.includes(query);
      });
    }
    list.sort((a, b) => {
      const nameA = a.displayName || '';
      const nameB = b.displayName || '';
      if (sortOrder === 'A-Z') {
        return nameA.localeCompare(nameB, 'vi', { sensitivity: 'base' });
      } else {
        return nameB.localeCompare(nameA, 'vi', { sensitivity: 'base' });
      }
    });
    return list;
  }, [friendsList, searchFriend, sortOrder]);

  const SkeletonLoader = () => (
    <div className="flex flex-col gap-12 mt-10">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center justify-between py-12 border-b border-gray-50">
          <div className="flex items-center gap-12 flex-1">
            <Skeleton.Avatar active size={44} shape="circle" />
            <div className="flex flex-col gap-4">
              <Skeleton.Input active style={{ width: 120, height: 18 }} size="small" />
              <Skeleton.Input active style={{ width: 80, height: 14 }} size="small" />
            </div>
          </div>
          <Skeleton.Button
            active
            size="small"
            style={{ width: 32, height: 32 }}
            className="rounded-lg! ml-auto"
          />
        </div>
      ))}
    </div>
  );

  const activeHeader =
    activeTab === 'friends-list'
      ? {
          title: 'Danh sách bạn bè',
          count: friendsList.length,
          icon: <UserRound size={18} strokeWidth={1.65} className="text-[#374151] shrink-0" />,
        }
      : activeTab === 'groups-list'
        ? {
            title: 'Danh sách nhóm',
            count: groupConversations.length,
            icon: <UsersRound size={18} strokeWidth={1.65} className="text-[#374151] shrink-0" />,
          }
        : activeTab === 'sent-requests'
          ? {
              title: 'Lời mời đã gửi',
              count: sentRequests.length,
              icon: <Send size={17} strokeWidth={1.65} className="text-[#374151] shrink-0" />,
            }
          : {
              title: 'Lời mời đã nhận',
              count: receivedRequests.length,
              icon: <MailOpen size={18} strokeWidth={1.65} className="text-[#374151] shrink-0" />,
            };

  return (
    <div className="w-full h-full flex flex-col bg-white">
      <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden">
        {/* Cột trái: Sử dụng SidebarSearch dùng chung */}
        <div
          className={`flex flex-col border-b md:border-b-0 md:border-r border-[#E5E7EB] w-full md:w-300 shrink-0 bg-white overflow-hidden ${
            isGlobalSearching ? 'flex-1 md:flex-none h-full' : 'h-auto md:h-full'
          }`}
        >
          <SidebarSearch onSearchChange={setIsGlobalSearching}>
            <div className="flex flex-row md:flex-col gap-6 md:gap-4 py-8 md:py-10 px-10 overflow-x-auto scrollbar-hide md:flex-1">
              <button
                type="button"
                onClick={() => setActiveTab('friends-list')}
                className={`cursor-pointer py-10 px-12 rounded-lg whitespace-nowrap text-[14px] text-left shrink-0 flex items-center gap-10 transition-colors ${
                  activeTab === 'friends-list'
                    ? 'bg-primary/12 text-primary font-medium'
                    : 'text-[#18202A] font-[450] hover:bg-gray-100/75'
                }`}
              >
                <UserRound
                  size={18}
                  strokeWidth={1.65}
                  className={activeTab === 'friends-list' ? 'text-primary shrink-0' : 'text-[#4B5563] shrink-0'}
                />
                <span>Danh sách bạn bè</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('groups-list')}
                className={`cursor-pointer py-10 px-12 rounded-lg whitespace-nowrap text-[14px] text-left shrink-0 flex items-center gap-10 transition-colors ${
                  activeTab === 'groups-list'
                    ? 'bg-primary/12 text-primary font-medium'
                    : 'text-[#18202A] font-[450] hover:bg-gray-100/75'
                }`}
              >
                <UsersRound
                  size={18}
                  strokeWidth={1.65}
                  className={activeTab === 'groups-list' ? 'text-primary shrink-0' : 'text-[#4B5563] shrink-0'}
                />
                <span>Danh sách nhóm</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sent-requests')}
                className={`cursor-pointer py-10 px-12 rounded-lg whitespace-nowrap text-[14px] text-left shrink-0 flex items-center gap-10 transition-colors ${
                  activeTab === 'sent-requests'
                    ? 'bg-primary/12 text-primary font-medium'
                    : 'text-[#18202A] font-[450] hover:bg-gray-100/75'
                }`}
              >
                <Send
                  size={17}
                  strokeWidth={1.65}
                  className={activeTab === 'sent-requests' ? 'text-primary shrink-0' : 'text-[#4B5563] shrink-0'}
                />
                <span>Lời mời đã gửi</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('received-requests')}
                className={`cursor-pointer py-10 px-12 rounded-lg whitespace-nowrap text-[14px] text-left shrink-0 flex items-center justify-between gap-10 transition-colors ${
                  activeTab === 'received-requests'
                    ? 'bg-primary/12 text-primary font-medium'
                    : 'text-[#18202A] font-[450] hover:bg-gray-100/75'
                }`}
              >
                <span className="flex items-center gap-10">
                  <MailOpen
                    size={18}
                    strokeWidth={1.65}
                    className={activeTab === 'received-requests' ? 'text-primary shrink-0' : 'text-[#4B5563] shrink-0'}
                  />
                  <span>Lời mời đã nhận</span>
                </span>
                {receivedRequests.length > 0 && (
                  <span className="min-w-18 h-18 px-5 bg-[#D43838] text-white text-[10px] font-medium tabular-nums rounded-full flex items-center justify-center leading-none">
                    {receivedRequests.length > 99 ? '99+' : receivedRequests.length}
                  </span>
                )}
              </button>
            </div>
          </SidebarSearch>
        </div>

        {/* Cột nội dung bên phải */}
        <div
          className={`flex-1 min-h-0 flex-col bg-white overflow-hidden ${
            isGlobalSearching ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* Thanh tiêu đề khớp chiều cao 64px với SidebarSearch */}
          <div className="h-54 md:h-64 px-16 md:px-20 border-b border-[#E5E7EB] flex items-center gap-10 shrink-0 bg-white">
            {activeHeader.icon}
            <div className="flex items-baseline gap-6 min-w-0">
              <h1 className="text-[15.5px] md:text-[16px] font-[520] text-[#18202A] leading-snug m-0 truncate">
                {activeHeader.title}
              </h1>
              <span className="text-[14px] font-[450] text-[#4B5563] leading-snug shrink-0">
                ({activeHeader.count})
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-16 py-16 md:px-20 md:py-20 flex flex-col">
            {activeTab === 'friends-list' && (
              <div className="flex-1 flex flex-col min-h-full">
                {/* Ô tìm bạn và bộ lọc sắp xếp A-Z */}
                <Flex gap={8} className="mb-16! w-full max-w-xl shrink-0" align="center">
                  <Input
                    placeholder="Tìm bạn"
                    prefix={<Search size={15} strokeWidth={1.65} className="text-[#4B5563]" />}
                    className="h-36! flex-1 min-w-0 rounded-lg! [&_.ant-input]:text-[13.5px]! [&_.ant-input]:font-[450]! [&_.ant-input]:text-[#18202A]! [&_.ant-input::placeholder]:text-[#5C6672]! [&_.ant-input::placeholder]:font-[450]!"
                    allowClear
                    value={searchFriend}
                    onChange={(e) => setSearchFriend(e.target.value)}
                  />
                  <Select
                    value={sortOrder}
                    onChange={(val) => setSortOrder(val)}
                    className="h-36! w-115! sm:w-130! shrink-0"
                    options={[
                      { value: 'A-Z', label: 'Tên (A-Z)' },
                      { value: 'Z-A', label: 'Tên (Z-A)' },
                    ]}
                  />
                </Flex>

                {loading ? (
                  <SkeletonLoader />
                ) : filteredFriends.length > 0 ? (
                  <List
                    dataSource={filteredFriends}
                    renderItem={(friend) => (
                      <List.Item className="border-b pb-4 mb-4 items-center">
                        <List.Item.Meta
                          avatar={
                            <Avatar
                              name={friend?.displayName}
                              size="40"
                              round={true}
                              maxInitials={2}
                              src={friend?.avatarUrl}
                            />
                          }
                          title={
                            <Flex vertical>
                              <Typography.Text className="font-medium! text-[14.5px]! text-[#18202A]!">
                                {friend.displayName}
                              </Typography.Text>
                              <Typography.Text className="font-[450]! text-[12.5px]! text-[#4B5563]!">
                                {'@' + friend.username}
                              </Typography.Text>
                            </Flex>
                          }
                        />
                        <div className="hidden sm:flex gap-10">
                          <Button
                            type="primary"
                            className="h-40! shadow-none!"
                            onClick={async () => {
                              try {
                                await openOrCreateDirectConversation(friend._id as string);
                                navigate('/chat');
                              } catch {
                                console.error('Không thể mở đoạn hội thoại');
                              }
                            }}
                          >
                            Nhắn tin
                          </Button>
                          <Button
                            type="text"
                            danger
                            className="h-40!"
                            loading={actionLoadingId === friend._id}
                            onClick={() => removeFriend(friend._id as string)}
                          >
                            Hủy kết bạn
                          </Button>
                        </div>
                        <div className="sm:hidden flex">
                          <Dropdown
                            menu={{
                              items: [
                                {
                                  key: 'message',
                                  label: 'Nhắn tin',
                                  onClick: async () => {
                                    try {
                                      await openOrCreateDirectConversation(friend._id as string);
                                      navigate('/chat');
                                    } catch {
                                      console.error('Không thể mở đoạn hội thoại');
                                    }
                                  },
                                },
                                {
                                  key: 'unfriend',
                                  label: 'Hủy kết bạn',
                                  danger: true,
                                  onClick: () => removeFriend(friend._id as string),
                                },
                              ],
                            }}
                            trigger={['click']}
                          >
                            <Button
                              type="text"
                              icon={<Ellipsis size={17} strokeWidth={1.65} className="text-[#4B5563]" />}
                            />
                          </Dropdown>
                        </div>
                      </List.Item>
                    )}
                  />
                ) : (
                  <EmptyState
                    title={
                      searchFriend.trim() ? 'Không tìm thấy bạn bè phù hợp' : 'Chưa có bạn bè nào'
                    }
                    description={
                      searchFriend.trim()
                        ? 'Thử tìm kiếm với tên hiển thị hoặc tên đăng nhập khác.'
                        : 'Thêm bạn bè bằng nút góc trên bên trái để bắt đầu trò chuyện cùng nhau.'
                    }
                  />
                )}
              </div>
            )}

            {activeTab === 'groups-list' && (
              <div className="flex-1 flex flex-col min-h-full">
                {groupConversations.length > 0 ? (
                  <List
                    dataSource={groupConversations}
                    renderItem={(group) => (
                      <List.Item className="border-b pb-4 mb-4 items-center">
                        <List.Item.Meta
                          avatar={
                            <Avatar
                              name={group.group?.name}
                              size="44"
                              round={true}
                              maxInitials={2}
                              color="var(--color-primary)"
                            />
                          }
                          title={
                            <Flex vertical gap={2}>
                              <Typography.Text className="font-medium! text-[14.5px]! text-[#18202A]!">
                                {group.group?.name}
                              </Typography.Text>
                              <Flex gap={6} align="center">
                                <Users size={13} strokeWidth={1.65} className="text-[#4B5563]" />
                                <Typography.Text className="text-[#4B5563]! font-[450]! text-[12.5px]!">
                                  {group.participants.length} thành viên
                                </Typography.Text>
                                {group.group?.ownerId && (
                                  <Tag color="blue" className="text-xs! py-0! px-4! ml-2!">
                                    Quản trị viên
                                  </Tag>
                                )}
                              </Flex>
                            </Flex>
                          }
                        />
                        <div className="hidden sm:flex gap-10">
                          <Button
                            type="primary"
                            className="h-40! shadow-none!"
                            onClick={() => {
                              setSelectedConversation(group);
                              navigate('/chat');
                            }}
                          >
                            Nhắn tin
                          </Button>
                        </div>
                        <div className="sm:hidden flex">
                          <Dropdown
                            menu={{
                              items: [
                                {
                                  key: 'message',
                                  label: 'Nhắn tin',
                                  onClick: () => {
                                    setSelectedConversation(group);
                                    navigate('/chat');
                                  },
                                },
                              ],
                            }}
                            trigger={['click']}
                          >
                            <Button
                              type="text"
                              icon={<Ellipsis size={17} strokeWidth={1.65} className="text-[#4B5563]" />}
                            />
                          </Dropdown>
                        </div>
                      </List.Item>
                    )}
                  />
                ) : (
                  <EmptyState
                    title="Chưa có nhóm nào"
                    description="Tạo nhóm trò chuyện mới để nhắn tin và chia sẻ cùng nhiều bạn bè hơn."
                  />
                )}
              </div>
            )}

            {activeTab === 'sent-requests' && (
              <div className="flex-1 flex flex-col min-h-full">
                {loading ? (
                  <SkeletonLoader />
                ) : sentRequests.length > 0 ? (
                  <List
                    dataSource={sentRequests}
                    renderItem={(request) => (
                      <List.Item className="border-b pb-4 mb-4 items-center">
                        <List.Item.Meta
                          avatar={
                            <Avatar
                              name={(request.to as Partial<UserInterface>)?.displayName}
                              size="50"
                              round={true}
                              maxInitials={2}
                              src={(request.to as Partial<UserInterface>)?.avatarUrl}
                            />
                          }
                          title={
                            <Typography.Text className="font-medium! text-[14.5px]! text-[#18202A]!">
                              {(request.to as Partial<UserInterface>)?.displayName}
                            </Typography.Text>
                          }
                          description={
                            request.message ? (
                              <Typography.Text className="text-[#4B5563]! font-[450]! text-[13px]! mt-4! block!">
                                "{request.message}"
                              </Typography.Text>
                            ) : null
                          }
                        />
                        <div className="hidden sm:flex gap-10">
                          <Button
                            type="text"
                            danger
                            className="h-40!"
                            loading={actionLoadingId === request._id}
                            onClick={() => cancelRequest(request._id)}
                          >
                            Hủy lời mời
                          </Button>
                        </div>
                        <div className="sm:hidden flex">
                          <Dropdown
                            menu={{
                              items: [
                                {
                                  key: 'cancel',
                                  label: 'Hủy lời mời',
                                  danger: true,
                                  onClick: () => cancelRequest(request._id),
                                },
                              ],
                            }}
                            trigger={['click']}
                          >
                            <Button
                              type="text"
                              icon={<Ellipsis size={17} strokeWidth={1.65} className="text-[#4B5563]" />}
                            />
                          </Dropdown>
                        </div>
                      </List.Item>
                    )}
                  />
                ) : (
                  <EmptyState
                    title="Không có lời mời đã gửi"
                    description="Các lời mời kết bạn bạn đã gửi sẽ hiển thị tại đây cho đến khi được phản hồi."
                  />
                )}
              </div>
            )}

            {activeTab === 'received-requests' && (
              <div className="flex-1 flex flex-col min-h-full">
                {loading ? (
                  <SkeletonLoader />
                ) : receivedRequests.length > 0 ? (
                  <List
                    dataSource={receivedRequests}
                    renderItem={(request) => (
                      <List.Item className="border-b pb-4 mb-4 items-center">
                        <List.Item.Meta
                          avatar={
                            <Avatar
                              name={(request.from as Partial<UserInterface>)?.displayName}
                              size="50"
                              round={true}
                              maxInitials={2}
                              src={(request.from as Partial<UserInterface>)?.avatarUrl}
                            />
                          }
                          title={
                            <Typography.Text className="font-medium! text-[14.5px]! text-[#18202A]!">
                              {(request.from as Partial<UserInterface>)?.displayName}
                            </Typography.Text>
                          }
                          description={
                            request.message ? (
                              <Typography.Text className="text-[#4B5563]! font-[450]! text-[13px]! mt-4! block!">
                                "{request.message}"
                              </Typography.Text>
                            ) : null
                          }
                        />
                        <div className="hidden sm:flex gap-10">
                          <Button
                            type="primary"
                            className="shadow-none! min-w-90! h-40!"
                            loading={actionLoadingId === request._id}
                            onClick={() => acceptRequest(request._id)}
                          >
                            Chấp nhận
                          </Button>
                          <Button
                            type="text"
                            danger
                            className="shadow-none! min-w-90! h-40!"
                            loading={actionLoadingId === request._id}
                            onClick={() => declineRequest(request._id)}
                          >
                            Từ chối
                          </Button>
                        </div>
                        <div className="sm:hidden flex">
                          <Dropdown
                            menu={{
                              items: [
                                {
                                  key: 'accept',
                                  label: 'Chấp nhận',
                                  onClick: () => acceptRequest(request._id),
                                },
                                {
                                  key: 'decline',
                                  label: 'Từ chối',
                                  danger: true,
                                  onClick: () => declineRequest(request._id),
                                },
                              ],
                            }}
                            trigger={['click']}
                          >
                            <Button
                              type="text"
                              icon={<Ellipsis size={17} strokeWidth={1.65} className="text-[#4B5563]" />}
                            />
                          </Dropdown>
                        </div>
                      </List.Item>
                    )}
                  />
                ) : (
                  <EmptyState
                    title="Không có lời mời đã nhận"
                    description="Khi có người gửi lời mời kết bạn cho bạn, thông báo sẽ xuất hiện tại đây."
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Friend;
