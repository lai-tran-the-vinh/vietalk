import { useEffect, useState, useMemo } from 'react';
import {
  Typography,
  List,
  Button,
  Skeleton,
  Flex,
  Dropdown,
  Image,
  Tag,
  Input,
  Select,
} from 'antd';
import { EllipsisOutlined, TeamOutlined, SearchOutlined } from '@ant-design/icons';
import Avatar from 'react-avatar';
import useChatStore from '@/stores/chat.store';
import useFriendStore from '@/stores/friend.store';
import { useNavigate } from 'react-router';
import type { UserInterface } from '@/interfaces/user.interface';
import type { ChatStoreInterface } from '@/interfaces/chat.interface';
import { removeAccents } from '@/helpers/text.helper';
import SidebarSearch from '@/components/ui/sidebar-search.component';

type TabType = 'friends-list' | 'groups-list' | 'sent-requests' | 'received-requests';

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

  return (
    <div className="w-full h-full flex flex-col bg-white">
      <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden">
        {/* Cột trái: Sử dụng SidebarSearch dùng chung */}
        <div
          className={`flex flex-col border-b md:border-b-0 md:border-r border-gray-300 w-full md:w-300 shrink-0 bg-white overflow-hidden ${
            isGlobalSearching ? 'flex-1 md:flex-none h-full' : 'h-auto md:h-full'
          }`}
        >
          <SidebarSearch onSearchChange={setIsGlobalSearching}>
            <div className="flex flex-row md:flex-col gap-6 md:gap-10 py-8 md:py-20 px-10 overflow-x-auto scrollbar-hide md:flex-1">
              <Typography.Text
                onClick={() => setActiveTab('friends-list')}
                className={`cursor-pointer py-8 md:py-12 px-12 md:px-16 rounded-lg whitespace-nowrap text-sm md:text-base shrink-0 ${activeTab === 'friends-list' ? 'bg-primary/15 text-primary! font-medium!' : 'hover:bg-gray-100'}`}
              >
                Danh sách bạn bè
              </Typography.Text>
              <Typography.Text
                onClick={() => setActiveTab('groups-list')}
                className={`cursor-pointer py-8 md:py-12 px-12 md:px-16 rounded-lg whitespace-nowrap text-sm md:text-base shrink-0 ${activeTab === 'groups-list' ? 'bg-primary/15 text-primary! font-medium!' : 'hover:bg-gray-100'}`}
              >
                Danh sách nhóm
              </Typography.Text>
              <Typography.Text
                onClick={() => setActiveTab('sent-requests')}
                className={`cursor-pointer py-8 md:py-12 px-12 md:px-16 rounded-lg whitespace-nowrap text-sm md:text-base shrink-0 ${activeTab === 'sent-requests' ? 'bg-primary/15 text-primary! font-medium!' : 'hover:bg-gray-100'}`}
              >
                Lời mời đã gửi
              </Typography.Text>
              <div
                onClick={() => setActiveTab('received-requests')}
                className={`cursor-pointer py-8 md:py-12 px-12 md:px-16 rounded-lg whitespace-nowrap text-sm md:text-base shrink-0 flex items-center justify-between gap-8 ${activeTab === 'received-requests' ? 'bg-primary/15 font-medium!' : 'hover:bg-gray-100'}`}
              >
                <Typography.Text
                  className={activeTab === 'received-requests' ? 'text-primary!' : ''}
                >
                  Lời mời đã nhận
                </Typography.Text>
                {receivedRequests.length > 0 && (
                  <span className="min-w-18 h-18 px-5 bg-red-500 text-white text-[11px] font-bold rounded-full flex items-center justify-center leading-none">
                    {receivedRequests.length > 99 ? '99+' : receivedRequests.length}
                  </span>
                )}
              </div>
            </div>
          </SidebarSearch>
        </div>

        {/* Cột nội dung bên phải */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto p-12 sm:p-16 md:p-20 ${
            isGlobalSearching ? 'hidden md:block' : 'block'
          }`}
        >
          {activeTab === 'friends-list' && (
            <div>
              <Typography.Text className="text-[16px]! font-medium! mb-12! md:mb-16! block!">
                Danh sách bạn bè ({friendsList.length})
              </Typography.Text>

              {/* Ô tìm bạn và bộ lọc sắp xếp A-Z */}
              <Flex gap={8} className="mb-16! w-full max-w-xl" align="center">
                <Input
                  placeholder="Tìm bạn"
                  prefix={<SearchOutlined className="text-gray-400" />}
                  className="h-36! flex-1 min-w-0"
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
                            <Typography.Text>{friend.displayName}</Typography.Text>
                            <Typography.Text>{'@' + friend.username}</Typography.Text>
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
                            icon={<EllipsisOutlined className="text-gray-600 text-base" />}
                          />
                        </Dropdown>
                      </div>
                    </List.Item>
                  )}
                />
              ) : (
                <div className="flex flex-col w-full h-full justify-center items-center">
                  <Image
                    src="/empty.svg"
                    preview={false}
                    alt="No friends"
                    width={200}
                    height={200}
                  />
                  <Typography.Text className="text-gray-700! text-[16px]!">
                    {searchFriend.trim() ? 'Không tìm thấy bạn bè phù hợp' : 'Chưa có bạn bè'}
                  </Typography.Text>
                </div>
              )}
            </div>
          )}

          {activeTab === 'groups-list' && (
            <div>
              <Typography.Text className="text-[16px]! mb-16! block!">
                Danh sách nhóm ({groupConversations.length})
              </Typography.Text>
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
                            <Typography.Text>{group.group?.name}</Typography.Text>
                            <Flex gap={6} align="center">
                              <TeamOutlined className="text-gray-400 text-xs" />
                              <Typography.Text className="text-gray-400! text-xs!">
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
                            icon={<EllipsisOutlined className="text-gray-600 text-base" />}
                          />
                        </Dropdown>
                      </div>
                    </List.Item>
                  )}
                />
              ) : (
                <div className="flex flex-col w-full h-full justify-center items-center">
                  <Image
                    src="/empty.svg"
                    preview={false}
                    alt="No groups"
                    width={200}
                    height={200}
                  />
                  <Typography.Text className="text-gray-700! text-[16px]!">
                    Chưa có nhóm nào
                  </Typography.Text>
                </div>
              )}
            </div>
          )}

          {activeTab === 'sent-requests' && (
            <div>
              <Typography.Text className="text-[16px]! mb-16! block!">
                Lời mời đã gửi ({sentRequests.length})
              </Typography.Text>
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
                          <Typography.Text>
                            {(request.to as Partial<UserInterface>)?.displayName}
                          </Typography.Text>
                        }
                        description={
                          request.message ? (
                            <Typography.Text className="text-gray-500! text-sm! mt-4! block!">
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
                            icon={<EllipsisOutlined className="text-gray-600 text-base" />}
                          />
                        </Dropdown>
                      </div>
                    </List.Item>
                  )}
                />
              ) : (
                <div className="flex flex-col w-full h-full justify-center items-center">
                  <Image
                    src="/empty.svg"
                    preview={false}
                    alt="No conversation"
                    width={200}
                    height={200}
                  />
                  <Typography.Text className="text-gray-700! text-[16px]!">
                    Không có lời mời đã gửi
                  </Typography.Text>
                </div>
              )}
            </div>
          )}

          {activeTab === 'received-requests' && (
            <div>
              <Typography.Text className="text-[16px]! mb-16! block!">
                Lời mời đã nhận ({receivedRequests.length})
              </Typography.Text>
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
                          <Typography.Text>
                            {(request.from as Partial<UserInterface>)?.displayName}
                          </Typography.Text>
                        }
                        description={
                          request.message ? (
                            <Typography.Text className="text-gray-500! text-sm! mt-4! block!">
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
                            icon={<EllipsisOutlined className="text-gray-600 text-base" />}
                          />
                        </Dropdown>
                      </div>
                    </List.Item>
                  )}
                />
              ) : (
                <div className="flex flex-col w-full h-full justify-center items-center">
                  <Image
                    src="/empty.svg"
                    preview={false}
                    alt="No conversation"
                    width={200}
                    height={200}
                  />
                  <Typography.Text className="text-gray-700! text-[16px]!">
                    Không có lời mời đã nhận
                  </Typography.Text>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Friend;
