import React, { useState, useEffect } from 'react';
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
import type { UserSearchItem } from '@/services/user.service';
import { HighlightText } from '@/helpers/text.helper';
import TimeHelper from '@/helpers/time.helper';
import {
  SEARCH_TABS,
  useGlobalSearch,
  type CombinedSearchContact,
  type SearchTabType,
} from '@/hooks/use-global-search.hook';
import SearchResultSkeleton from './search-result-skeleton.component';
import FriendRequestModal from './friend-request-modal.component';
import CreateGroupModal from './create-group-modal.component';

interface SidebarSearchProps {
  children: React.ReactNode;
  onSearchChange?: (isSearching: boolean) => void;
}

export const SearchEmptyState = ({
  text,
  title,
  imageSrc = '/empty.svg',
}: {
  text: string;
  title?: string;
  imageSrc?: string;
}) => (
  <Flex
    vertical
    align="center"
    justify="center"
    className="w-full! flex-1! text-center! px-20! py-40! sm:py-48! select-none"
  >
    <div className="w-150 sm:w-165 max-w-[70%] mb-14!">
      <Image
        src={imageSrc}
        preview={false}
        alt={title || text}
        style={{ width: '100%', height: 'auto' }}
        wrapperStyle={{ width: '100%' }}
      />
    </div>
    {title && (
      <Typography.Text className="text-[#18202A]! text-[15.5px]! font-medium! mb-4!">
        {title}
      </Typography.Text>
    )}
    <Typography.Text className="text-[#4B5563]! text-[13.5px]! font-[450]! max-w-280 leading-relaxed!">
      {text}
    </Typography.Text>
  </Flex>
);

interface GlobalSearchResultsProps {
  searchQuery: string;
  searchTab: SearchTabType;
  setSearchTab: (tab: SearchTabType) => void;
  searching: boolean;
  searchUsers: UserSearchItem[];
  searchGroups: ConversationInterface[];
  searchMessages: MessageInterface[];
  combinedContacts: CombinedSearchContact[];
}

export const GlobalSearchResults: React.FC<GlobalSearchResultsProps> = ({
  searchQuery,
  searchTab,
  setSearchTab,
  searching,
  searchUsers,
  searchGroups,
  searchMessages,
  combinedContacts,
}) => {
  const navigate = useNavigate();
  const user = useAuthenticationStore((store) => store.user);
  const conversations = useChatStore((store: ChatStoreInterface) => store.conversations);
  const setSelectedConversation = useChatStore(
    (store: ChatStoreInterface) => store.setSelectedConversation,
  );
  const openOrCreateDirectConversation = useChatStore(
    (store: ChatStoreInterface) => store.openOrCreateDirectConversation,
  );
  const setTargetMessageId = useChatStore((store: ChatStoreInterface) => store.setTargetMessageId);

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
            <Typography.Text className="block! text-[13.5px]! font-medium! text-[#18202A]! truncate!">
              {friend?.displayName || 'Trò chuyện'}
            </Typography.Text>
            <Typography.Text className="text-[#4B5563]! text-[11px]! font-[450]! shrink-0!">
              {TimeHelper.timeAgo(msg.createdAt)}
            </Typography.Text>
          </Flex>
          <Typography.Text className="text-[#4B5563]! text-[12.5px]! font-[450]! line-clamp-1">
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
        <Typography.Text className="block! text-[13.5px]! font-medium! text-[#18202A]! truncate!">
          <HighlightText
            text={searchUser.displayName || searchUser.username}
            highlight={searchQuery}
          />
        </Typography.Text>
        <Typography.Text className="text-[#4B5563]! text-[12px]! font-[450]! truncate!">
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
        <Typography.Text className="block! text-[13.5px]! font-medium! text-[#18202A]! truncate!">
          <HighlightText text={group.group?.name || ''} highlight={searchQuery} />
        </Typography.Text>
        <Typography.Text className="text-[#4B5563]! text-[12px]! font-[450]!">
          {group.participants.length} thành viên
        </Typography.Text>
      </Flex>
    </Flex>
  );

  return (
    <Flex vertical className="p-6! overflow-y-auto! custom-scrollbar flex-1! min-h-0!">
      {searchTab === 'all' &&
        (!searching && searchMessages.length === 0 && combinedContacts.length === 0 ? (
          <SearchEmptyState text="Không tìm thấy kết quả phù hợp" />
        ) : (
          <>
            {/* Mục Tin nhắn */}
            <div className="mt-8">
              <Typography.Text className="text-[#4B5563]! text-[12px]! font-medium! px-10! py-4! uppercase block!">
                Tin nhắn {searchMessages.length > 0 ? `(${searchMessages.length})` : ''}
              </Typography.Text>
              {searching ? (
                <SearchResultSkeleton rows={2} avatarSize={40} />
              ) : searchMessages.length === 0 ? (
                <Typography.Text className="text-[#4B5563]! text-[13px]! font-[450]! px-10! py-8! block!">
                  Không tìm thấy tin nhắn
                </Typography.Text>
              ) : (
                <>
                  {searchMessages.slice(0, 3).map(renderMessageItem)}
                  {searchMessages.length > 3 && (
                    <div
                      className="text-[#18202A]! text-[13px]! py-8 bg-gray-100! rounded-md! mx-10! mt-8! cursor-pointer hover:bg-gray-200! text-center font-medium! transition-colors"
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
              <Typography.Text className="text-[#4B5563]! text-[12px]! font-medium! px-10! py-4! uppercase block!">
                Liên hệ {combinedContacts.length > 0 ? `(${combinedContacts.length})` : ''}
              </Typography.Text>
              {searching ? (
                <SearchResultSkeleton rows={2} avatarSize={40} />
              ) : combinedContacts.length === 0 ? (
                <Typography.Text className="text-[#4B5563]! text-[13px]! font-[450]! px-10! py-8! block!">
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
                      className="text-[#18202A]! text-[13px]! py-8 bg-gray-100! rounded-md! mx-10! mt-8! cursor-pointer hover:bg-gray-200! text-center font-medium! transition-colors"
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
              <Typography.Text className="text-[#4B5563]! text-[12px]! font-medium! px-10! py-4! uppercase block!">
                Tin nhắn
              </Typography.Text>
              <SearchResultSkeleton rows={3} avatarSize={40} />
            </>
          ) : searchMessages.length === 0 ? (
            <SearchEmptyState text="Không tìm thấy tin nhắn" />
          ) : (
            <>
              <Typography.Text className="text-[#4B5563]! text-[12px]! font-medium! px-10! py-4! uppercase block!">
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
              <Typography.Text className="text-[#4B5563]! text-[12px]! font-medium! px-10! py-4! uppercase block!">
                Liên hệ
              </Typography.Text>
              <SearchResultSkeleton rows={3} avatarSize={40} />
            </>
          ) : searchUsers.length === 0 && searchGroups.length === 0 ? (
            <SearchEmptyState text="Không tìm thấy liên hệ" />
          ) : (
            <>
              {searchUsers.length > 0 && (
                <div className="mb-10">
                  <Typography.Text className="text-[#4B5563]! text-[12px]! font-medium! px-10! py-4! uppercase block!">
                    Cá nhân ({searchUsers.length})
                  </Typography.Text>
                  {searchUsers.map(renderUserItem)}
                </div>
              )}

              {searchGroups.length > 0 && (
                <div className="mb-10">
                  <Typography.Text className="text-[#4B5563]! text-[12px]! font-medium! px-10! py-4! uppercase block!">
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
  );
};

const SidebarSearch: React.FC<SidebarSearchProps> = ({ children, onSearchChange }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const {
    searchUsers,
    searchGroups,
    searchMessages,
    combinedContacts,
    searching,
    searchTab,
    setSearchTab,
    isSearching,
  } = useGlobalSearch(searchQuery);

  useEffect(() => {
    onSearchChange?.(isSearching);
  }, [isSearching, onSearchChange]);

  return (
    <div className="flex flex-col h-full w-full overflow-hidden">
      <FriendRequestModal open={open} onClose={() => setOpen(false)} />
      <CreateGroupModal open={groupModalOpen} onClose={() => setGroupModalOpen(false)} />

      {/* Header bar: Mobile nền primary hiện logo Vietalk trắng + nút Thêm bạn/Tạo nhóm; Desktop hiện ô Tìm kiếm + 2 nút */}
      <Flex vertical className="md:border-b md:border-[#E5E7EB] shrink-0">
        <Flex
          align="center"
          justify="space-between"
          gap={6}
          className="h-56 md:h-64 px-14! md:px-12! bg-primary md:bg-white"
        >
          {/* Logo thương hiệu trên Mobile (tìm kiếm đã tách sang tab riêng ở bottom nav) */}
          <div className="flex md:hidden items-center min-w-0 overflow-hidden">
            <img
              src="/logo-text-white.svg"
              alt="Vietalk"
              draggable={false}
              className="h-54 w-auto -ml-10 object-contain select-none"
            />
          </div>

          {/* Ô tìm kiếm trên Desktop */}
          <Input
            placeholder="Tìm kiếm"
            prefix={
              <Search
                size={15}
                strokeWidth={1.65}
                className="text-[#4B5563] group-focus-within:text-primary transition-colors"
              />
            }
            className="hidden! md:flex! group flex-1! min-w-0! h-36! px-13! rounded-full! bg-[#F4F6F9]! border! border-[#E2E8F0]! hover:bg-[#EEF2F6]! hover:border-[#CBD5E1]! focus-within:bg-white! focus-within:border-primary/60! focus-within:ring-2! focus-within:ring-primary/12! shadow-none! focus-within:shadow-none! transition-all! [&_.ant-input-prefix]:mr-7! [&_.ant-input]:bg-transparent! [&_.ant-input]:text-[13.5px]! [&_.ant-input]:font-[450]! [&_.ant-input]:text-[#18202A]! [&_.ant-input::placeholder]:text-[#5C6672]! [&_.ant-input::placeholder]:font-[450]! [&_.ant-input-clear-icon]:text-[#5C6672]!"
            allowClear
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          {isSearching ? (
            <Typography.Text
              className="hidden! md:inline! cursor-pointer text-[#18202A]! hover:text-primary! font-medium! text-[13.5px]! shrink-0 px-4!"
              onClick={() => setSearchQuery('')}
            >
              Đóng
            </Typography.Text>
          ) : null}

          <Flex gap={4} className={`shrink-0 ${isSearching ? 'md:hidden!' : ''}`}>
            <button
              type="button"
              className="flex md:hidden w-36 h-36 items-center justify-center hover:bg-white/15 cursor-pointer rounded-lg text-white transition-colors"
              onClick={() => navigate('/search')}
              title="Tìm kiếm"
              aria-label="Tìm kiếm"
            >
              <Search size={19.5} strokeWidth={1.65} />
            </button>
            <button
              type="button"
              className="w-36 h-36 md:w-34 md:h-34 flex items-center justify-center hover:bg-white/15 md:hover:bg-[#F1F5F9] cursor-pointer rounded-lg text-white md:text-[#374151] md:hover:text-[#18202A] transition-colors"
              onClick={() => setOpen(true)}
              title="Thêm bạn"
            >
              <UserRoundPlus size={20} strokeWidth={1.65} />
            </button>
            <button
              type="button"
              className="w-36 h-36 md:w-34 md:h-34 flex items-center justify-center hover:bg-white/15 md:hover:bg-[#F1F5F9] cursor-pointer rounded-lg text-white md:text-[#374151] md:hover:text-[#18202A] transition-colors"
              onClick={() => setGroupModalOpen(true)}
              title="Tạo nhóm"
            >
              <UsersRoundPlusIcon size={20} strokeWidth={1.65} />
            </button>
          </Flex>
        </Flex>

        {/* Sub-tabs when searching on Desktop */}
        {isSearching && (
          <Flex
            gap={16}
            className="hidden! md:flex! px-12! pt-8! bg-white overflow-x-auto scrollbar-hide"
          >
            {SEARCH_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`cursor-pointer pb-6 border-b-2 shrink-0 text-[13.5px] transition-colors ${
                  searchTab === tab.key
                    ? 'border-primary text-primary font-medium'
                    : 'border-transparent text-[#4B5563] font-[450] hover:text-[#18202A]'
                }`}
                onClick={() => setSearchTab(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </Flex>
        )}
      </Flex>

      {/* Body: Search Results (Desktop) OR Children */}
      {isSearching ? (
        <div className="hidden md:flex flex-col flex-1 min-h-0">
          <GlobalSearchResults
            searchQuery={searchQuery}
            searchTab={searchTab}
            setSearchTab={setSearchTab}
            searching={searching}
            searchUsers={searchUsers}
            searchGroups={searchGroups}
            searchMessages={searchMessages}
            combinedContacts={combinedContacts}
          />
        </div>
      ) : (
        children
      )}
    </div>
  );
};

export default SidebarSearch;
