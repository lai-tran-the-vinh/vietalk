import React, { useState, useEffect, useMemo } from 'react';
import { Flex, Input, Typography } from 'antd';
import { SearchOutlined, UserAddOutlined, UsergroupAddOutlined } from '@ant-design/icons';
import Avatar from 'react-avatar';
import { useNavigate } from 'react-router';
import useChatStore from '@/stores/chat.store';
import useAuthenticationStore from '@/stores/authentication.store';
import type { ChatStoreInterface } from '@/interfaces/chat.interface';
import type { ConversationInterface } from '@/interfaces/conversation.interface';
import type { MessageInterface } from '@/interfaces/message.interface';
import UserService, { type UserSearchItem } from '@/services/user.service';
import MessageService from '@/services/message.service';
import database from '@/database/index.database';
import { removeAccents, HighlightText } from '@/helpers/text.helper';
import TimeHelper from '@/helpers/time.helper';
import SearchResultSkeleton from './search-result-skeleton.component';
import FriendRequestModal from './friend-request-modal.component';
import CreateGroupModal from './create-group-modal.component';

interface SidebarSearchProps {
  children: React.ReactNode;
  onSearchChange?: (isSearching: boolean) => void;
}

const SidebarSearch: React.FC<SidebarSearchProps> = ({ children, onSearchChange }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchUsers, setSearchUsers] = useState<UserSearchItem[]>([]);
  const [searchMessages, setSearchMessages] = useState<MessageInterface[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchTab, setSearchTab] = useState<'all' | 'users' | 'messages'>('all');

  const user = useAuthenticationStore((store: any) => store.user);
  const conversations = useChatStore((store: ChatStoreInterface) => store.conversations);
  const setSelectedConversation = useChatStore(
    (store: ChatStoreInterface) => store.setSelectedConversation,
  );
  const openOrCreateDirectConversation = useChatStore(
    (store: ChatStoreInterface) => store.openOrCreateDirectConversation,
  );
  const setTargetMessageId = useChatStore((store: ChatStoreInterface) => store.setTargetMessageId);

  const searchGroups = useMemo(() => {
    const query = removeAccents(searchQuery).toLowerCase();
    if (!query.trim()) return [];
    return conversations.filter(
      (c) =>
        c.type === 'group' &&
        c.group?.name &&
        removeAccents(c.group.name).toLowerCase().includes(query),
    );
  }, [searchQuery, conversations]);

  const combinedContacts = useMemo(() => {
    return [
      ...searchUsers.map((u) => ({ type: 'user', data: u })),
      ...searchGroups.map((g) => ({ type: 'group', data: g })),
    ];
  }, [searchUsers, searchGroups]);

  // Debounced search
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
        const response = await UserService.searchUsers(searchQuery);
        if (response.success) {
          setSearchUsers(response.data);
        }

        const query = removeAccents(searchQuery).toLowerCase();
        const localMessages = await database.messages
          .filter((msg) =>
            removeAccents(msg.content || '')
              .toLowerCase()
              .includes(query),
          )
          .toArray();

        let finalMessages = localMessages;

        if (localMessages.length === 0) {
          const apiResponse = await MessageService.searchMessages(searchQuery);
          if (apiResponse.success) {
            const apiMessages = apiResponse.data;
            apiMessages.forEach((m: any) => {
              database.messages.put({ ...m, type: m.type || 'text' });
            });
            finalMessages = apiMessages;
          }
        }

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

  const isSearching = searchQuery.trim() !== '';

  useEffect(() => {
    onSearchChange?.(isSearching);
  }, [isSearching, onSearchChange]);

  return (
    <div className="flex flex-col h-full w-full overflow-hidden">
      <FriendRequestModal open={open} onClose={() => setOpen(false)} />
      <CreateGroupModal open={groupModalOpen} onClose={() => setGroupModalOpen(false)} />

      {/* Header bar: Input + 2 Action icons */}
      <Flex vertical className="border-b border-gray-300 shrink-0">
        <Flex align="center" className="px-10! py-8!">
          <Input
            placeholder="Tìm kiếm"
            prefix={<SearchOutlined className="text-gray-400" />}
            className="mr-4! h-32!"
            allowClear
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {isSearching ? (
            <Typography.Text
              className="cursor-pointer hover:text-primary! font-medium! shrink-0"
              onClick={() => setSearchQuery('')}
            >
              Đóng
            </Typography.Text>
          ) : (
            <Flex gap={8} className="shrink-0">
              <UserAddOutlined
                className="hover:bg-gray-100 cursor-pointer p-8 rounded-lg! text-gray-500! text-base!"
                onClick={() => setOpen(true)}
                title="Thêm bạn"
              />
              <UsergroupAddOutlined
                className="hover:bg-gray-100 cursor-pointer p-8 rounded-lg! text-gray-500! text-base!"
                onClick={() => setGroupModalOpen(true)}
                title="Tạo nhóm"
              />
            </Flex>
          )}
        </Flex>

        {/* Sub-tabs when searching */}
        {isSearching && (
          <Flex gap={16} className="px-10! pt-2!">
            {[
              { key: 'all', label: 'Tất cả' },
              { key: 'users', label: 'Liên hệ' },
              { key: 'messages', label: 'Tin nhắn' },
            ].map((tab) => (
              <div
                key={tab.key}
                className={`cursor-pointer pb-2! border-b-2! ${
                  searchTab === tab.key
                    ? 'border-primary! text-primary! font-medium!'
                    : 'border-transparent! text-gray-500! hover:text-gray-800!'
                }`}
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

      {/* Body: Search Results OR Children (Tabs/Conversations) */}
      {isSearching ? (
        <Flex vertical className="p-6! overflow-y-auto! custom-scrollbar flex-1!">
          {/* Tin nhắn */}
          {(searchTab === 'all' || searchTab === 'messages') && (
            <div className="mt-10">
              <Typography.Text className="text-gray-400! text-[12px] font-semibold px-10 py-5 uppercase">
                Tin nhắn{' '}
                {searchTab === 'all' && searchMessages.length > 0
                  ? `(${searchMessages.length})`
                  : ''}
              </Typography.Text>
              {searching ? (
                <SearchResultSkeleton rows={2} avatarSize={40} />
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
                              navigate('/chat');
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

          {/* Liên hệ (Cá nhân & Nhóm) - Tab Tất cả */}
          {searchTab === 'all' && (combinedContacts.length > 0 || searching) && (
            <div className="mt-10">
              <Typography.Text className="text-gray-400! text-[12px] font-semibold px-10 py-5 uppercase">
                Liên hệ {combinedContacts.length > 0 ? `(${combinedContacts.length})` : ''}
              </Typography.Text>
              {searching ? (
                <SearchResultSkeleton rows={2} avatarSize={40} />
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
                          onClick={async () => {
                            await openOrCreateDirectConversation(searchUser._id);
                            navigate('/chat');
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
                            navigate('/chat');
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
                    <SearchResultSkeleton rows={2} avatarSize={40} />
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
                          onClick={async () => {
                            await openOrCreateDirectConversation(searchUser._id);
                            navigate('/chat');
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
                    <SearchResultSkeleton rows={1} avatarSize={40} />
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
                            navigate('/chat');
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
        </Flex>
      ) : (
        children
      )}
    </div>
  );
};

export default SidebarSearch;
