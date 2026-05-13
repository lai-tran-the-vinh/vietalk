import { Badge, Input, Layout, Typography, Flex, Skeleton, Dropdown, Modal, Button } from 'antd';
import { SearchOutlined, UserAddOutlined, UsergroupAddOutlined, EllipsisOutlined } from '@ant-design/icons';
import Avatar from 'react-avatar';
import TimeHelper from '@/helpers/time.helper';
import useChatStore, { type ChatStoreInterface } from '@/stores/chat.store';
import useAuthenticationStore from '@/stores/authentication.store';
import type {
  ConversationInterface,
  ParticipantInterface,
} from '@/interfaces/conversation.interface';
import { useEffect, useState, useMemo } from 'react';
import { getSocket } from '@/socket';
import FriendRequestModal from './friend-request-modal.component';
import CreateGroupModal from './create-group-modal.component';
import UserService, { type UserSearchItem } from '@/services/user.service';
import MessageService from '@/services/message.service';
import database from '@/database/index.database';
import type { MessageInterface } from '@/interfaces/message.interface';
const { Sider } = Layout;

const removeAccents = (str: string) => {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
};

const HighlightText = ({ text, highlight }: { text: string; highlight: string }) => {
  if (!highlight.trim()) return <span>{text}</span>;

  const normalizedText = removeAccents(text).toLowerCase();
  const normalizedHighlight = removeAccents(highlight).toLowerCase();

  const parts: React.ReactNode[] = [];
  let currentPos = 0;

  while (currentPos < text.length) {
    const remainingNormalized = normalizedText.substring(currentPos);
    const subIndex = remainingNormalized.indexOf(normalizedHighlight);

    if (subIndex === -1) {
      parts.push(text.substring(currentPos));
      break;
    }

    const matchStart = currentPos + subIndex;

    // Calculate the actual length in the original string
    let matchEnd = matchStart;
    let currentNormalizedMatch = '';
    while (matchEnd < text.length && currentNormalizedMatch.length < normalizedHighlight.length) {
      currentNormalizedMatch += removeAccents(text[matchEnd]).toLowerCase();
      matchEnd++;
    }

    parts.push(text.substring(currentPos, matchStart));
    parts.push(
      <span key={matchStart} className="text-primary! font-bold!">
        {text.substring(matchStart, matchEnd)}
      </span>,
    );

    currentPos = matchEnd;
  }

  return <span>{parts}</span>;
};

interface SidebarProps {
  className?: string;
}

const Sidebar = ({ className }: SidebarProps) => {
  const [open, setOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingConversationId, setDeletingConversationId] = useState<string | null>(null);
  const socket = getSocket();
  const conversations = useChatStore((store: ChatStoreInterface) => store.conversations);
  const setMessages = useChatStore((store) => store.setMessages);
  const setHasMore = useChatStore((store) => store.setHasMore);
  const setNextCursor = useChatStore((store) => store.setNextCursor);
  const getConversationMessages = useChatStore((store) => store.getConversationMessages);
  const selectedConversation = useChatStore(
    (store: ChatStoreInterface) => store.selectedConversation,
  );
  const setSelectedConversation = useChatStore(
    (store: ChatStoreInterface) => store.setSelectedConversation,
  );
  const handleMarkAsRead = useChatStore((store: ChatStoreInterface) => store.handleMarkAsRead);
  const handleDeleteConversation = useChatStore((store: ChatStoreInterface) => store.handleDeleteConversation);

  const loading = useChatStore((store: ChatStoreInterface) => store.loading);
  const user = useAuthenticationStore((store: any) => store.user);
  const openOrCreateDirectConversation = useChatStore(
    (store: ChatStoreInterface) => store.openOrCreateDirectConversation,
  );
  const setTargetMessageId = useChatStore((store: ChatStoreInterface) => store.setTargetMessageId);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchUsers, setSearchUsers] = useState<UserSearchItem[]>([]);
  const [searchMessages, setSearchMessages] = useState<MessageInterface[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchTab, setSearchTab] = useState<'all' | 'users' | 'messages'>('all');

  const searchGroups = useMemo(() => {
    const query = removeAccents(searchQuery).toLowerCase();
    if (!query.trim()) return [];
    return conversations.filter(c => c.type === 'group' && c.group?.name && removeAccents(c.group.name).toLowerCase().includes(query));
  }, [searchQuery, conversations]);

  const combinedContacts = useMemo(() => {
    return [
      ...searchUsers.map((u) => ({ type: 'user', data: u })),
      ...searchGroups.map((g) => ({ type: 'group', data: g }))
    ];
  }, [searchUsers, searchGroups]);

  // Debounce search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchUsers([]);
      setSearchMessages([]);
      setSearching(false);
      setSearchTab('all');
      return;
    }

    setSearching(true);

    const handler = setTimeout(async () => {
      try {
        // Global search users
        const response = await UserService.searchUsers(searchQuery);
        if (response.success) {
          setSearchUsers(response.data);
        }

        // Local search messages
        const query = removeAccents(searchQuery).toLowerCase();
        const localMessages = await database.messages
          .filter((msg) =>
            removeAccents(msg.content || '')
              .toLowerCase()
              .includes(query),
          )
          .toArray();

        let finalMessages = localMessages;

        // CHỈ gọi API nếu local không có kết quả nào
        if (localMessages.length === 0) {
          const apiResponse = await MessageService.searchMessages(searchQuery);
          if (apiResponse.success) {
            const apiMessages = apiResponse.data;
            apiMessages.forEach((m: any) => {
              // Lưu vào DB để lần sau tìm là có luôn trong local
              database.messages.put({ ...m, type: m.type || 'text' });
            });
            finalMessages = apiMessages;
          }
        }

        // Sort by createdAt desc
        finalMessages.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );

        setSearchMessages(finalMessages);
      } catch (error) {
        console.error('Lỗi tìm kiếm:', error);
      } finally {
        setSearching(false);
      }
    }, 400);

    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Reset when user chanage conversation
  useEffect(() => {
    if (!selectedConversation?._id) return;

    const conversationId = selectedConversation._id;
    setMessages([]);
    setNextCursor(null);
    setHasMore(true);

    getConversationMessages(conversationId, null);

    socket?.emit('join_room', conversationId);

    return () => {
      socket?.emit('leave_room', conversationId);
    };
  }, [selectedConversation?._id]);

  return (
    <Sider
      width={300}
      className={`${className} ${selectedConversation ? 'hidden! md:block!' : 'block!'} h-svh border-r! border-gray-300! bg-white! w-full! md:w-300! min-w-full! md:min-w-300! max-w-full! md:max-w-300!`}
    >
      <div className="flex flex-col h-full w-full overflow-hidden">
        <FriendRequestModal open={open} onClose={() => setOpen(false)} />
        <CreateGroupModal open={groupModalOpen} onClose={() => setGroupModalOpen(false)} />

        <Modal
          centered
          title={<Typography.Text className="text-lg! font-medium!">Xóa hội thoại</Typography.Text>}
          open={deleteModalOpen}
          onCancel={() => setDeleteModalOpen(false)}
          footer={[
            <Button key="cancel" onClick={() => setDeleteModalOpen(false)} className="shadow-none! px-20! h-40!">
              Hủy
            </Button>,
            <Button
              key="delete"
              type="primary"
              danger
              onClick={async () => {
                if (deletingConversationId) {
                  await handleDeleteConversation(deletingConversationId);
                  setDeleteModalOpen(false);
                  setDeletingConversationId(null);
                }
              }}
              className="shadow-none! px-20! h-40!"
            >
              Xóa hội thoại
            </Button>,
          ]}
        >
          <div className="my-20">
            <Typography.Text className="text-gray-600! text-[16px]!">
              Bạn có chắc chắn muốn xóa đoạn hội thoại này? Tất cả tin nhắn sẽ bị xóa vĩnh viễn và không thể khôi phục.
            </Typography.Text>
          </div>
        </Modal>

        {/* Sidebar header */}
        <Flex vertical className="border-b border-gray-300 shrink-0">
          <Flex align="center" className="px-10! py-8!">
            <Input
              placeholder="Tìm kiếm"
              prefix={<SearchOutlined />}
              variant="filled"
              className="mr-4! h-32!"
              allowClear
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery.trim() ? (
              <Typography.Text
                className="cursor-pointer hover:text-primary! font-medium! shrink-0"
                onClick={() => setSearchQuery('')}
              >
                Đóng
              </Typography.Text>
            ) : (
              <Flex gap={8} className="shrink-0">
                <UserAddOutlined
                  className="hover:bg-gray-100 cursor-pointer p-10 rounded-xl! text-gray-500! text-base!"
                  onClick={() => setOpen(true)}
                />
                <UsergroupAddOutlined
                  className="hover:bg-gray-100 cursor-pointer p-10 rounded-xl! text-gray-500! text-base!"
                  onClick={() => setGroupModalOpen(true)}
                />
              </Flex>
            )}
          </Flex>

          {searchQuery.trim() !== '' && (
            <Flex gap={16} className="px-10! pt-2!">
              {[
                { key: 'all', label: 'Tất cả' },
                { key: 'users', label: 'Liên hệ' },
                { key: 'messages', label: 'Tin nhắn' },
              ].map((tab) => (
                <div
                  key={tab.key}
                  className={`cursor-pointer pb-2! border-b-2! ${searchTab === tab.key ? 'border-primary! text-primary! font-medium!' : 'border-transparent! text-gray-500! hover:text-gray-800!'}`}
                  onClick={() => setSearchTab(tab.key as any)}
                >
                  <Typography.Text className={searchTab === tab.key ? 'text-primary!' : ''}>
                    {tab.label}
                  </Typography.Text>
                </div>
              ))}
            </Flex>
          )}
        </Flex>

        {/* Sidebar body */}
        <Flex vertical className="p-6! overflow-y-auto! custom-scrollbar flex-1!">
          {loading && conversations.length === 0 ? (
            <div className="flex flex-col gap-20 p-10">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Flex key={i} gap={12} align="center" className="py-8">
                  <Skeleton.Avatar active size={50} shape="circle" />
                  <div className="flex flex-col gap-2 flex-1">
                    <Skeleton.Input active style={{ width: '60%', height: 16 }} size="small" />
                    <Skeleton.Input active style={{ width: '90%', height: 14 }} size="small" />
                  </div>
                </Flex>
              ))}
            </div>
          ) : (
            <>
              {searchQuery.trim() === '' && conversations.length === 0 && (
                <Typography.Text className="text-gray-500! mx-auto! mt-20!">
                  Chưa có cuộc trò chuyện nào
                </Typography.Text>
              )}

              {/* Normal Chat conversation list (when NOT searching) */}
              {searchQuery.trim() === '' &&
                conversations.map((conversation: ConversationInterface) => {
                  const friend = conversation.participants.find(
                    (participant: ParticipantInterface) =>
                      String(participant._id) !== String(user?._id),
                  );
                  const isGroup = conversation.type === 'group';
                  const displayName = isGroup ? conversation.group?.name : friend?.displayName;
                  const avatarUrl = isGroup ? undefined : friend?.avatarUrl;
                  const unread = conversation.unreadCount?.[user?._id] ?? 0;

                  return (
                    <Flex
                      className={`w-full! p-10! rounded-lg! cursor-pointer group relative ${selectedConversation?._id === conversation._id
                          ? 'bg-gray-100!'
                          : 'hover:bg-gray-50!'
                        }`}
                      align="center"
                      onClick={() => {
                        setSelectedConversation(conversation);
                        handleMarkAsRead(conversation._id);
                      }}
                      key={conversation?._id}
                    >
                      <Avatar
                        name={displayName}
                        size="50"
                        round={true}
                        maxInitials={2}
                        src={avatarUrl}
                        color={isGroup ? 'var(--color-primary)' : undefined}
                      />

                      <Flex vertical className="ml-10! flex-1!">
                        <Flex justify="space-between" className="w-full! items-center!">
                          <Typography.Text className="block! text-[16px]! line-clamp-1">
                            {displayName}
                          </Typography.Text>
                          <Typography.Text className="block! text-[12px]! shrink-0 ml-4! group-hover:hidden!">
                            {TimeHelper.timeAgo(conversation.lastMessageAt)}
                          </Typography.Text>
                          <div className="hidden group-hover:block ml-4 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <Dropdown
                              menu={{
                                items: [
                                  {
                                    key: 'delete',
                                    danger: true,
                                    label: 'Xóa hội thoại',
                                    onClick: () => {
                                      setDeletingConversationId(conversation._id);
                                      setDeleteModalOpen(true);
                                    },
                                  },
                                ],
                              }}
                              trigger={['click']}
                            >
                              <div className="flex items-center justify-center p-1 rounded-full hover:bg-gray-200 transition-colors">
                                <EllipsisOutlined className="text-gray-500 text-lg" />
                              </div>
                            </Dropdown>
                          </div>
                        </Flex>
                        <Flex justify="space-between">
                          <Typography.Text className="text-gray-500! line-clamp-1">
                            {(() => {
                              const msg = conversation.lastMessage;
                              if (!msg) return 'Chưa có tin nhắn';

                              let prefix = '';
                              if (isGroup && msg.senderId) {
                                const sender = conversation.participants.find(
                                  (p) => String(p._id) === String(msg.senderId),
                                );
                                prefix = sender ? `${sender.displayName}: ` : '';
                              }

                              if (msg.type === 'image') return `${prefix}Hình ảnh`;
                              if (msg.type === 'video') return `${prefix}Video`;
                              if (msg.type === 'voice') return `${prefix}Tin nhắn thoại`;
                              return `${prefix}${msg.content || 'Chưa có tin nhắn'}`;
                            })()}
                          </Typography.Text>
                          {user &&
                            conversation?._id !== selectedConversation?._id &&
                            unread > 0 && (
                              <Flex
                                align="center"
                                justify="center"
                                className="bg-primary! text-white! rounded-full! w-20! h-20! ml-10!"
                              >
                                <Badge count={unread} />
                              </Flex>
                            )}
                        </Flex>
                      </Flex>
                    </Flex>
                  );
                })}
              {/* Individual matching messages */}
              {searchQuery.trim() !== '' && (searchTab === 'all' || searchTab === 'messages') && (
                <div className="mt-10">
                  <Typography.Text className="text-gray-400! text-[12px] font-semibold px-10 py-5 uppercase">
                    Tin nhắn{' '}
                    {searchTab === 'all' && searchMessages.length > 0
                      ? `(${searchMessages.length})`
                      : ''}
                  </Typography.Text>
                  {searching ? (
                    <div className="flex flex-col gap-10 p-10">
                      {[1, 2].map((i) => (
                        <Flex key={i} gap={12} align="center">
                          <Skeleton.Avatar active size={40} shape="circle" />
                          <div className="flex flex-col gap-2 flex-1">
                            <Skeleton.Input
                              active
                              style={{ width: '60%', height: 14 }}
                              size="small"
                            />
                            <Skeleton.Input
                              active
                              style={{ width: '90%', height: 12 }}
                              size="small"
                            />
                          </div>
                        </Flex>
                      ))}
                    </div>
                  ) : searchMessages.length === 0 ? (
                    <Typography.Text className="text-gray-500! px-10 py-5 block">
                      Không tìm thấy tin nhắn
                    </Typography.Text>
                  ) : (
                    <>
                      {(searchTab === 'all' ? searchMessages.slice(0, 3) : searchMessages).map(
                        (msg) => {
                          const conv = conversations.find((c) => c._id === msg.conversationId);
                          const friend = conv?.participants.find((p: any) => p._id !== user?._id);

                          return (
                            <Flex
                              key={msg._id}
                              className="w-full! p-10! rounded-lg! cursor-pointer hover:bg-gray-50!"
                              align="center"
                              onClick={() => {
                                if (conv) {
                                  setSelectedConversation(conv);
                                  setTargetMessageId(msg._id);
                                }
                              }}
                            >
                              <Avatar
                                name={friend?.displayName || 'Chat'}
                                size="40"
                                round={true}
                                maxInitials={2}
                                src={friend?.avatarUrl}
                              />
                              <Flex vertical className="ml-10! flex-1!">
                                <Flex justify="space-between" className="w-full!">
                                  <Typography.Text className="block! text-[14px]">
                                    {friend?.displayName || 'Trò chuyện'}
                                  </Typography.Text>
                                  <Typography.Text className="text-gray-400! text-[11px]!">
                                    {TimeHelper.timeAgo(msg.createdAt)}
                                  </Typography.Text>
                                </Flex>
                                <Typography.Text className="text-gray-500! text-[13px]! line-clamp-1">
                                  <HighlightText text={msg.content || ''} highlight={searchQuery} />
                                </Typography.Text>
                              </Flex>
                            </Flex>
                          );
                        },
                      )}
                      {searchTab === 'all' && searchMessages.length > 3 && (
                        <div
                          className="text-gray-700! text-[13px]! py-8 bg-gray-100! rounded-md! mx-10! mt-8! cursor-pointer hover:bg-gray-200! text-center font-medium! transition-colors"
                          onClick={() => setSearchTab('messages')}
                        >
                          Xem tất cả tin nhắn
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Global User Search Results */}
              {searchQuery.trim() !== '' && (
                <>
                  {/* Tab All: Combined Contacts */}
                  {searchTab === 'all' && (combinedContacts.length > 0 || searching) && (
                    <div className="mt-10">
                      <Typography.Text className="text-gray-400! text-[12px] font-semibold px-10 py-5 uppercase">
                        Liên hệ {combinedContacts.length > 0 ? `(${combinedContacts.length})` : ''}
                      </Typography.Text>
                      {searching ? (
                        <div className="flex flex-col gap-10 p-10">
                          {[1, 2].map((i) => (
                            <Flex key={i} gap={12} align="center">
                              <Skeleton.Avatar active size={40} shape="circle" />
                              <div className="flex flex-col gap-2 flex-1">
                                <Skeleton.Input
                                  active
                                  style={{ width: '60%', height: 14 }}
                                  size="small"
                                />
                                <Skeleton.Input
                                  active
                                  style={{ width: '90%', height: 12 }}
                                  size="small"
                                />
                              </div>
                            </Flex>
                          ))}
                        </div>
                      ) : combinedContacts.length === 0 ? (
                        <Typography.Text className="text-gray-500! px-10 py-5 block">
                          Không tìm thấy liên hệ
                        </Typography.Text>
                      ) : (
                        <>
                          {combinedContacts.slice(0, 3).map((contact) => {
                            if (contact.type === 'user') {
                              const searchUser = contact.data as UserSearchItem;
                              return (
                                <Flex
                                  key={`user-${searchUser._id}`}
                                  className="w-full! p-10! rounded-lg! cursor-pointer hover:bg-gray-50!"
                                  align="center"
                                  onClick={() => {
                                    openOrCreateDirectConversation(searchUser._id);
                                  }}
                                >
                                  <Avatar
                                    name={searchUser.displayName || searchUser.username}
                                    size="40"
                                    round={true}
                                    maxInitials={2}
                                    src={searchUser.avatarUrl}
                                  />
                                  <Flex vertical className="ml-10! flex-1!">
                                    <Typography.Text className="block! text-[14px]!">
                                      <HighlightText
                                        text={searchUser.displayName || searchUser.username}
                                        highlight={searchQuery}
                                      />
                                    </Typography.Text>
                                    <Typography.Text className="text-gray-400! text-[12px]!">
                                      @
                                      <HighlightText text={searchUser.username} highlight={searchQuery} />
                                    </Typography.Text>
                                  </Flex>
                                </Flex>
                              );
                            } else {
                              const group = contact.data as ConversationInterface;
                              return (
                                <Flex
                                  key={`group-${group._id}`}
                                  className="w-full! p-10! rounded-lg! cursor-pointer hover:bg-gray-50!"
                                  align="center"
                                  onClick={() => {
                                    setSelectedConversation(group);
                                  }}
                                >
                                  <Avatar
                                    name={group.group?.name}
                                    size="40"
                                    round={true}
                                    maxInitials={2}
                                    color="var(--color-primary)"
                                  />
                                  <Flex vertical className="ml-10! flex-1!">
                                    <Typography.Text className="block! text-[14px]!">
                                      <HighlightText
                                        text={group.group?.name || ''}
                                        highlight={searchQuery}
                                      />
                                    </Typography.Text>
                                    <Typography.Text className="text-gray-400! text-[12px]!">
                                      {group.participants.length} thành viên
                                    </Typography.Text>
                                  </Flex>
                                </Flex>
                              );
                            }
                          })}
                          {combinedContacts.length > 3 && (
                            <div
                              className="text-gray-700! text-[13px]! py-8 bg-gray-100! rounded-md! mx-10! mt-8! cursor-pointer hover:bg-gray-200! text-center font-medium! transition-colors"
                              onClick={() => setSearchTab('users')}
                            >
                              Xem tất cả liên hệ
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* Tab Users: Split Contacts */}
                  {searchTab === 'users' && (
                    <>
                      {/* Cá nhân */}
                      {(searchUsers.length > 0 || searching) && (
                        <div className="mt-10">
                          <Typography.Text className="text-gray-400! text-[12px] font-semibold px-10 py-5 uppercase">
                            Cá nhân {searchUsers.length > 0 ? `(${searchUsers.length})` : ''}
                          </Typography.Text>
                          {searching ? (
                            <div className="flex flex-col gap-10 p-10">
                              {[1, 2].map((i) => (
                                <Flex key={i} gap={12} align="center">
                                  <Skeleton.Avatar active size={40} shape="circle" />
                                  <div className="flex flex-col gap-2 flex-1">
                                    <Skeleton.Input
                                      active
                                      style={{ width: '60%', height: 14 }}
                                      size="small"
                                    />
                                    <Skeleton.Input
                                      active
                                      style={{ width: '90%', height: 12 }}
                                      size="small"
                                    />
                                  </div>
                                </Flex>
                              ))}
                            </div>
                          ) : searchUsers.length === 0 ? (
                            <Typography.Text className="text-gray-500! px-10 py-5 block">
                              Không tìm thấy cá nhân
                            </Typography.Text>
                          ) : (
                            <>
                              {searchUsers.map((searchUser) => (
                                <Flex
                                  key={`user-${searchUser._id}`}
                                  className="w-full! p-10! rounded-lg! cursor-pointer hover:bg-gray-50!"
                                  align="center"
                                  onClick={() => {
                                    openOrCreateDirectConversation(searchUser._id);
                                  }}
                                >
                                  <Avatar
                                    name={searchUser.displayName || searchUser.username}
                                    size="40"
                                    round={true}
                                    maxInitials={2}
                                    src={searchUser.avatarUrl}
                                  />
                                  <Flex vertical className="ml-10! flex-1!">
                                    <Typography.Text className="block! text-[14px]!">
                                      <HighlightText
                                        text={searchUser.displayName || searchUser.username}
                                        highlight={searchQuery}
                                      />
                                    </Typography.Text>
                                    <Typography.Text className="text-gray-400! text-[12px]!">
                                      @
                                      <HighlightText text={searchUser.username} highlight={searchQuery} />
                                    </Typography.Text>
                                  </Flex>
                                </Flex>
                              ))}
                            </>
                          )}
                        </div>
                      )}

                      {/* Nhóm */}
                      {(searchGroups.length > 0 || searching) && (
                        <div className="mt-10">
                          <Typography.Text className="text-gray-400! text-[12px] font-semibold px-10 py-5 uppercase">
                            Nhóm {searchGroups.length > 0 ? `(${searchGroups.length})` : ''}
                          </Typography.Text>
                          {searching ? (
                            <div className="flex flex-col gap-10 p-10">
                              <Flex gap={12} align="center">
                                <Skeleton.Avatar active size={40} shape="circle" />
                                <div className="flex flex-col gap-2 flex-1">
                                  <Skeleton.Input
                                    active
                                    style={{ width: '60%', height: 14 }}
                                    size="small"
                                  />
                                </div>
                              </Flex>
                            </div>
                          ) : searchGroups.length === 0 ? (
                            <Typography.Text className="text-gray-500! px-10 py-5 block">
                              Không tìm thấy nhóm
                            </Typography.Text>
                          ) : (
                            <>
                              {searchGroups.map((group) => (
                                <Flex
                                  key={`group-${group._id}`}
                                  className="w-full! p-10! rounded-lg! cursor-pointer hover:bg-gray-50!"
                                  align="center"
                                  onClick={() => {
                                    setSelectedConversation(group);
                                  }}
                                >
                                  <Avatar
                                    name={group.group?.name}
                                    size="40"
                                    round={true}
                                    maxInitials={2}
                                    color="var(--color-primary)"
                                  />
                                  <Flex vertical className="ml-10! flex-1!">
                                    <Typography.Text className="block! text-[14px]!">
                                      <HighlightText
                                        text={group.group?.name || ''}
                                        highlight={searchQuery}
                                      />
                                    </Typography.Text>
                                    <Typography.Text className="text-gray-400! text-[12px]!">
                                      {group.participants.length} thành viên
                                    </Typography.Text>
                                  </Flex>
                                </Flex>
                              ))}
                            </>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </Flex>

        {/* Sidebar footer */}
        <Flex></Flex>
      </div>
    </Sider>
  );
};

export default Sidebar;
