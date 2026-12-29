import React, { useState, useEffect, useMemo } from 'react';
import { Flex, Image, Input, Typography } from 'antd';
import { Search, UserRoundPlus } from 'lucide-react';
import { UsersRoundPlusIcon } from './nav-icons.component';
import Avatar from 'react-avatar';
import { useNavigate } from 'react-router';
import useChatStore from '@/stores/chat.store';
import useAuthenticationStore from '@/stores/authentication.store';
import type { ChatStoreInterface } from '@/interfaces/chat.interface';
import type {
  ConversationInterface,
  ParticipantInterface,
} from '@/interfaces/conversation.interface';
import type { MessageInterface } from '@/interfaces/message.interface';
import UserService, { type UserSearchItem } from '@/services/user.service';
import MessageService from '@/services/message.service';
import { removeAccents, HighlightText } from '@/helpers/text.helper';
import TimeHelper from '@/helpers/time.helper';
import SearchResultSkeleton from './search-result-skeleton.component';
import FriendRequestModal from './friend-request-modal.component';
import CreateGroupModal from './create-group-modal.component';

interface SidebarSearchProps {
  children: React.ReactNode;
  onSearchChange?: (isSearching: boolean) => void;
}

type SearchTabType = 'all' | 'users' | 'messages';

const SearchEmptyState = ({ text }: { text: string }) => (
  <Flex
    vertical
    align="center"
    justify="center"
    className="w-full! flex-1! text-center! px-16! py-40! sm:py-48!"
  >
    <div className="w-140 sm:w-165 max-w-[70%] mb-12!">
      <Image
        src="/empty.svg"
        preview={false}
        alt={text}
        style={{ width: '100%', height: 'auto' }}
        wrapperStyle={{ width: '100%' }}
      />
    </div>
    <Typography.Text className="text-gray-500! text-[13px]! sm:text-[14px]!">
      {text}
    </Typography.Text>
  </Flex>
);

const SidebarSearch: React.FC<SidebarSearchProps> = ({ children, onSearchChange }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchUsers, setSearchUsers] = useState<UserSearchItem[]>([]);
  const [searchMessages, setSearchMessages] = useState<MessageInterface[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchTab, setSearchTab] = useState<SearchTabType>('all');

  const user = useAuthenticationStore((store) => store.user);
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
      ...searchUsers.map((u) => ({ type: 'user' as const, data: u })),
      ...searchGroups.map((g) => ({ type: 'group' as const, data: g })),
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
    let cancelled = false;

    const handler = setTimeout(async () => {
      try {
        const [userResponse, finalMessages] = await Promise.all([
          UserService.searchUsers(searchQuery),
          MessageService.searchDecryptedMessages(searchQuery),
        ]);
        if (cancelled) return;
        if (userResponse.success) {
          setSearchUsers(userResponse.data);
        }
        setSearchMessages(finalMessages);
      } catch (error) {
        console.error('Lỗi tìm kiếm:', error);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(handler);
    };
  }, [searchQuery]);

  const isSearching = searchQuery.trim() !== '';

  useEffect(() => {
    onSearchChange?.(isSearching);
  }, [isSearching, onSearchChange]);

  const searchTabs: { key: SearchTabType; label: string }[] = [
    { key: 'all', label: 'Tất cả' },
    { key: 'users', label: 'Liên hệ' },
    { key: 'messages', label: 'Tin nhắn' },
  ];

  const renderMessageItem = (msg: MessageInterface) => {
    const conv = conversations.find((c) => c._id === msg.conversationId);
    const friend = conv?.participants.find((p: ParticipantInterface) => p._id !== user?._id);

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
        <div className="shrink-0">
          <Avatar
            name={friend?.displayName || 'Chat'}
            size="40"
            round={true}
            maxInitials={2}
            src={friend?.avatarUrl}
          />
        </div>
        <Flex vertical className="ml-10! flex-1! min-w-0!">
          <Flex justify="space-between" align="center" gap={6} className="w-full!">
            <Typography.Text className="block! text-[13.5px]! font-medium! md:font-semibold! text-[#0F172A]! truncate!">
              {friend?.displayName || 'Trò chuyện'}
            </Typography.Text>
            <Typography.Text className="text-[#64748B]! text-[11px]! font-normal! md:font-medium! shrink-0!">
              {TimeHelper.timeAgo(msg.createdAt)}
            </Typography.Text>
          </Flex>
          <Typography.Text className="text-[#64748B]! md:text-[#475569]! text-[12.5px]! font-normal! md:font-medium! line-clamp-1">
            <HighlightText text={msg.content || ''} highlight={searchQuery} />
          </Typography.Text>
        </Flex>
      </Flex>
    );
  };

  const renderUserItem = (searchUser: UserSearchItem) => (
    <Flex
      key={`user-${searchUser._id}`}
      className="w-full! p-10! rounded-lg! cursor-pointer hover:bg-gray-50!"
      align="center"
      onClick={async () => {
        await openOrCreateDirectConversation(searchUser._id);
        navigate('/chat');
      }}
    >
      <div className="shrink-0">
        <Avatar
          name={searchUser.displayName || searchUser.username}
          size="40"
          round={true}
          maxInitials={2}
          src={searchUser.avatarUrl}
        />
      </div>
      <Flex vertical className="ml-10! flex-1! min-w-0!">
        <Typography.Text className="block! text-[13.5px]! font-medium! md:font-semibold! text-[#0F172A]! truncate!">
          <HighlightText
            text={searchUser.displayName || searchUser.username}
            highlight={searchQuery}
          />
        </Typography.Text>
        <Typography.Text className="text-[#64748B]! md:text-[#475569]! text-[12px]! font-normal! md:font-medium! truncate!">
          @<HighlightText text={searchUser.username} highlight={searchQuery} />
        </Typography.Text>
      </Flex>
    </Flex>
  );

  const renderGroupItem = (group: ConversationInterface) => (
    <Flex
      key={`group-${group._id}`}
      className="w-full! p-10! rounded-lg! cursor-pointer hover:bg-gray-50!"
      align="center"
      onClick={() => {
        setSelectedConversation(group);
        navigate('/chat');
      }}
    >
      <div className="shrink-0">
        <Avatar
          name={group.group?.name}
          size="40"
          round={true}
          maxInitials={2}
          color="var(--color-primary)"
        />
      </div>
      <Flex vertical className="ml-10! flex-1! min-w-0!">
        <Typography.Text className="block! text-[13.5px]! font-medium! md:font-semibold! text-[#0F172A]! truncate!">
          <HighlightText text={group.group?.name || ''} highlight={searchQuery} />
        </Typography.Text>
        <Typography.Text className="text-[#64748B]! md:text-[#475569]! text-[12px]! font-normal! md:font-medium!">
          {group.participants.length} thành viên
        </Typography.Text>
      </Flex>
    </Flex>
  );

  return (
    <div className="flex flex-col h-full w-full overflow-hidden">
      <FriendRequestModal open={open} onClose={() => setOpen(false)} />
      <CreateGroupModal open={groupModalOpen} onClose={() => setGroupModalOpen(false)} />

      {/* Header bar: Mobile nền primary kiểu Zalo; Desktop nền trắng khớp chiều cao 64px */}
      <Flex vertical className="md:border-b md:border-[#E5E7EB] shrink-0">
        <Flex align="center" gap={6} className="h-56 md:h-64 px-12! bg-primary md:bg-white">
          <Input
            placeholder="Tìm kiếm"
            prefix={
              <Search
                size={15}
                className="stroke-[1.55] md:stroke-[1.9] text-white/85 group-focus-within:text-primary md:text-[#64748B] transition-colors"
              />
            }
            className="group flex-1! min-w-0! h-36! px-13! rounded-full! bg-white/16! border! border-white/18! hover:bg-white/22! focus-within:bg-white! focus-within:border-white! md:bg-[#F4F6F9]! md:border-[#E2E8F0]! md:hover:bg-[#EEF2F6]! md:hover:border-[#CBD5E1]! md:focus-within:bg-white! md:focus-within:border-primary/60! md:focus-within:ring-2! md:focus-within:ring-primary/12! shadow-none! focus-within:shadow-none! transition-all! [&_.ant-input-prefix]:mr-7! [&_.ant-input]:bg-transparent! [&_.ant-input]:text-[13.5px]! [&_.ant-input]:font-normal! md:[&_.ant-input]:font-medium! [&_.ant-input]:text-white! focus-within:[&_.ant-input]:text-[#0F172A]! md:[&_.ant-input]:text-[#0F172A]! [&_.ant-input::placeholder]:text-white/75! focus-within:[&_.ant-input::placeholder]:text-[#94A3B8]! md:[&_.ant-input::placeholder]:text-[#94A3B8]! [&_.ant-input::placeholder]:font-normal! [&_.ant-input-clear-icon]:text-white/75! focus-within:[&_.ant-input-clear-icon]:text-[#94A3B8]! md:[&_.ant-input-clear-icon]:text-[#94A3B8]!"
            allowClear
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {isSearching ? (
            <Typography.Text
              className="cursor-pointer text-white! hover:text-white/80! md:text-[#334155]! md:hover:text-primary! font-medium! md:font-semibold! text-[13.5px]! shrink-0 px-4!"
              onClick={() => setSearchQuery('')}
            >
              Đóng
            </Typography.Text>
          ) : (
            <Flex gap={2} className="shrink-0">
              <button
                type="button"
                className="w-34 h-34 flex items-center justify-center hover:bg-white/15 md:hover:bg-[#F1F5F9] cursor-pointer rounded-lg text-white md:text-[#334155] md:hover:text-[#0F172A] transition-colors"
                onClick={() => setOpen(true)}
                title="Thêm bạn"
              >
                <UserRoundPlus size={19.5} className="stroke-[1.5] md:stroke-[1.85]" />
              </button>
              <button
                type="button"
                className="w-34 h-34 flex items-center justify-center hover:bg-white/15 md:hover:bg-[#F1F5F9] cursor-pointer rounded-lg text-white md:text-[#334155] md:hover:text-[#0F172A] transition-colors"
                onClick={() => setGroupModalOpen(true)}
                title="Tạo nhóm"
              >
                <UsersRoundPlusIcon size={19.5} className="stroke-[1.5] md:stroke-[1.85]" />
              </button>
            </Flex>
          )}
        </Flex>

        {/* Sub-tabs when searching */}
        {isSearching && (
          <Flex gap={16} className="px-12! pt-8! bg-white border-b border-[#E5E7EB] md:border-b-0 overflow-x-auto scrollbar-hide">
            {searchTabs.map((tab) => (
              <div
                key={tab.key}
                className={`cursor-pointer pb-4! border-b-2! shrink-0! ${
                  searchTab === tab.key
                    ? 'border-primary! text-primary! font-medium!'
                    : 'border-transparent! text-gray-500! hover:text-gray-800!'
                }`}
                onClick={() => setSearchTab(tab.key)}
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
        <Flex vertical className="p-6! overflow-y-auto! custom-scrollbar flex-1! min-h-0!">
          {/* Tab TẤT CẢ: nếu cả 2 trống → 1 hình duy nhất; nếu có kết quả → hiện đủ cả Tin nhắn & Liên hệ */}
          {searchTab === 'all' &&
            (!searching && searchMessages.length === 0 && combinedContacts.length === 0 ? (
              <SearchEmptyState text="Không tìm thấy kết quả phù hợp" />
            ) : (
              <>
                {/* Mục Tin nhắn */}
                <div className="mt-8">
                  <Typography.Text className="text-gray-400! text-[12px]! font-semibold! px-10! py-4! uppercase block!">
                    Tin nhắn {searchMessages.length > 0 ? `(${searchMessages.length})` : ''}
                  </Typography.Text>
                  {searching ? (
                    <SearchResultSkeleton rows={2} avatarSize={40} />
                  ) : searchMessages.length === 0 ? (
                    <Typography.Text className="text-gray-400! text-[13px]! px-10! py-8! block!">
                      Không tìm thấy tin nhắn
                    </Typography.Text>
                  ) : (
                    <>
                      {searchMessages.slice(0, 3).map(renderMessageItem)}
                      {searchMessages.length > 3 && (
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

                {/* Đường ngăn nhẹ giữa Tin nhắn và Liên hệ */}
                <div className="border-t border-gray-100 mx-10 my-8" />

                {/* Mục Liên hệ (Cá nhân & Nhóm) */}
                <div className="mb-10">
                  <Typography.Text className="text-gray-400! text-[12px]! font-semibold! px-10! py-4! uppercase block!">
                    Liên hệ {combinedContacts.length > 0 ? `(${combinedContacts.length})` : ''}
                  </Typography.Text>
                  {searching ? (
                    <SearchResultSkeleton rows={2} avatarSize={40} />
                  ) : combinedContacts.length === 0 ? (
                    <Typography.Text className="text-gray-400! text-[13px]! px-10! py-8! block!">
                      Không tìm thấy liên hệ
                    </Typography.Text>
                  ) : (
                    <>
                      {combinedContacts.slice(0, 3).map((contact) =>
                        contact.type === 'user'
                          ? renderUserItem(contact.data)
                          : renderGroupItem(contact.data),
                      )}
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
              </>
            ))}

          {/* Tab TIN NHẮN */}
          {searchTab === 'messages' && (
            <div className="mt-8 flex-1 flex flex-col">
              {searching ? (
                <>
                  <Typography.Text className="text-gray-400! text-[12px]! font-semibold! px-10! py-4! uppercase block!">
                    Tin nhắn
                  </Typography.Text>
                  <SearchResultSkeleton rows={3} avatarSize={40} />
                </>
              ) : searchMessages.length === 0 ? (
                <SearchEmptyState text="Không tìm thấy tin nhắn" />
              ) : (
                <>
                  <Typography.Text className="text-gray-400! text-[12px]! font-semibold! px-10! py-4! uppercase block!">
                    Tin nhắn ({searchMessages.length})
                  </Typography.Text>
                  {searchMessages.map(renderMessageItem)}
                </>
              )}
            </div>
          )}

          {/* Tab LIÊN HỆ */}
          {searchTab === 'users' && (
            <div className="mt-8 flex-1 flex flex-col">
              {searching ? (
                <>
                  <Typography.Text className="text-gray-400! text-[12px]! font-semibold! px-10! py-4! uppercase block!">
                    Liên hệ
                  </Typography.Text>
                  <SearchResultSkeleton rows={3} avatarSize={40} />
                </>
              ) : searchUsers.length === 0 && searchGroups.length === 0 ? (
                <SearchEmptyState text="Không tìm thấy liên hệ" />
              ) : (
                <>
                  {/* Cá nhân */}
                  {searchUsers.length > 0 && (
                    <div className="mb-10">
                      <Typography.Text className="text-gray-400! text-[12px]! font-semibold! px-10! py-4! uppercase block!">
                        Cá nhân ({searchUsers.length})
                      </Typography.Text>
                      {searchUsers.map(renderUserItem)}
                    </div>
                  )}

                  {/* Nhóm */}
                  {searchGroups.length > 0 && (
                    <div className="mb-10">
                      <Typography.Text className="text-gray-400! text-[12px]! font-semibold! px-10! py-4! uppercase block!">
                        Nhóm ({searchGroups.length})
                      </Typography.Text>
                      {searchGroups.map(renderGroupItem)}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </Flex>
      ) : (
        children
      )}
    </div>
  );
};

export default SidebarSearch;
