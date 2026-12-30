import { useEffect, useRef, useState, useCallback, memo } from 'react';
import { Flex, Typography, Input, Image, type InputRef } from 'antd';
import { ArrowLeft, Search, X, ChevronUp, ChevronDown } from 'lucide-react';
import useChatStore from '@/stores/chat.store';
import useAuthenticationStore from '@/stores/authentication.store';
import type { ParticipantInterface } from '@/interfaces/conversation.interface';
import type { MessageInterface } from '@/interfaces/message.interface';
import TimeHelper from '@/helpers/time.helper';
import { HighlightText } from '@/helpers/text.helper';
import MessageService from '@/services/message.service';
import Avatar from 'react-avatar';
import SearchResultSkeleton from './search-result-skeleton.component';

const ChatSearchPanel = () => {
  const searchOpen = useChatStore((s) => s.searchOpen);
  const setSearchOpen = useChatStore((s) => s.setSearchOpen);
  const selectedConversation = useChatStore((s) => s.selectedConversation);
  const setTargetMessageId = useChatStore((s) => s.setTargetMessageId);
  const user = useAuthenticationStore((s) => s.user);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MessageInterface[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchIndex, setSearchIndex] = useState(-1); // -1 = chưa chọn gì
  const searchInputRef = useRef<InputRef>(null);

  // Reset khi đổi conversation hoặc đóng panel
  useEffect(() => {
    setSearchQuery('');
    setSearchResults([]);
    setSearchIndex(-1);
  }, [selectedConversation?._id, searchOpen]);

  // Focus input khi mở
  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 150);
    }
  }, [searchOpen]);

  // Debounce search — local first, API fallback nếu local rỗng
  useEffect(() => {
    if (!searchQuery.trim() || !selectedConversation?._id) {
      setSearchResults([]);
      setSearchIndex(-1);
      setSearchLoading(false);
      return;
    }

    // Hiện spinner ngay khi user gõ, không đợi debounce
    setSearchLoading(true);
    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        const matched = await MessageService.searchDecryptedMessages(
          searchQuery,
          selectedConversation._id,
        );
        if (cancelled) return;
        setSearchResults(matched);
        setSearchIndex(-1);
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, selectedConversation?._id]);

  const jumpToResult = useCallback(
    (index: number) => {
      const msg = searchResults[index];
      if (!msg) return;
      setTargetMessageId(msg._id);
    },
    [searchResults, setTargetMessageId],
  );

  const goNext = () => {
    // Lần đầu bấm next từ trạng thái chưa chọn → chọn item 0
    const next = searchIndex < 0 ? 0 : Math.min(searchIndex + 1, searchResults.length - 1);
    setSearchIndex(next);
    jumpToResult(next);
  };

  const goPrev = () => {
    const prev = searchIndex <= 0 ? 0 : searchIndex - 1;
    setSearchIndex(prev);
    jumpToResult(prev);
  };

  if (!searchOpen || !selectedConversation) return null;

  return (
    <div className="absolute top-0 right-0 z-50 w-full xl:relative xl:z-auto xl:w-xs shrink-0 bg-white xl:border-l border-[#E5E7EB] flex flex-col h-svh overflow-hidden">
      {/* Header: Mobile nền primary (56px); Desktop nền trắng khớp 64px */}
      <Flex
        align="center"
        justify="space-between"
        className="h-56 md:h-64 px-12! md:px-14! bg-primary border-b! border-primary! md:bg-white md:border-[#E5E7EB]! shrink-0!"
      >
        <button
          type="button"
          onClick={() => setSearchOpen(false)}
          className="flex md:hidden w-34 h-34 mr-6 rounded-lg items-center justify-center text-white hover:bg-white/15 cursor-pointer transition-colors shrink-0"
          aria-label="Quay lại"
        >
          <ArrowLeft size={20} strokeWidth={1.65} />
        </button>
        <Typography.Text className="flex-1 md:flex-none font-[520]! text-[15.5px]! md:text-[15px]! text-white! md:text-[#18202A]! truncate!">
          Tìm trong cuộc trò chuyện
        </Typography.Text>
        <button
          type="button"
          onClick={() => setSearchOpen(false)}
          className="hidden md:flex w-34 h-34 rounded-lg items-center justify-center text-[#4B5563] hover:text-[#18202A] hover:bg-[#F1F5F9] cursor-pointer transition-colors shrink-0"
          title="Đóng"
        >
          <X size={18} strokeWidth={1.65} />
        </button>
      </Flex>

      {/* Search input */}
      <div className="px-14! py-12! border-b! border-[#E5E7EB]! shrink-0!">
        <Input
          ref={searchInputRef}
          prefix={
            <Search
              size={15.5}
              strokeWidth={1.65}
              className="text-[#4B5563] group-focus-within:text-primary transition-colors"
            />
          }
          placeholder="Nhập từ khóa tìm kiếm..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          allowClear
          className="group h-38! px-14! rounded-full! bg-[#F4F6F9]! border! border-[#E2E8F0]! hover:bg-[#EEF2F6]! hover:border-[#CBD5E1]! focus-within:bg-white! focus-within:border-primary/60! focus-within:ring-2! focus-within:ring-primary/12! shadow-none! focus-within:shadow-none! transition-all! [&_.ant-input-prefix]:mr-8! [&_.ant-input]:bg-transparent! [&_.ant-input]:text-[13.5px]! [&_.ant-input]:font-[450]! [&_.ant-input]:text-[#18202A]! [&_.ant-input::placeholder]:text-[#5C6672]! [&_.ant-input::placeholder]:font-[450]!"
        />
        {searchQuery.trim() && (
          <Flex align="center" justify="space-between" className="mt-8!">
            <Typography.Text className="text-[#4B5563]! text-[12px]! font-[450]!">
              {searchLoading
                ? 'Đang tìm...'
                : searchResults.length > 0
                  ? `${searchIndex + 1} / ${searchResults.length} kết quả`
                  : 'Không tìm thấy'}
            </Typography.Text>
            {searchResults.length > 1 && (
              <Flex gap={2}>
                <div
                  onClick={goPrev}
                  className={`p-4! rounded! transition-colors! ${
                    searchIndex === 0
                      ? 'text-gray-300! cursor-not-allowed!'
                      : 'text-[#4B5563]! hover:text-[#18202A]! hover:bg-gray-100! cursor-pointer!'
                  }`}
                >
                  <ChevronUp size={16} strokeWidth={1.65} />
                </div>
                <div
                  onClick={goNext}
                  className={`p-4! rounded! transition-colors! ${
                    searchIndex === searchResults.length - 1
                      ? 'text-gray-300! cursor-not-allowed!'
                      : 'text-[#4B5563]! hover:text-[#18202A]! hover:bg-gray-100! cursor-pointer!'
                  }`}
                >
                  <ChevronDown size={16} strokeWidth={1.65} />
                </div>
              </Flex>
            )}
          </Flex>
        )}
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto">
        {!searchQuery.trim() ? (
          <Flex
            vertical
            align="center"
            justify="center"
            className="h-full! py-40! px-16! text-center!"
          >
            <div className="w-160 max-w-[80%] mb-16!">
              <Image
                src="/search-empty.svg"
                preview={false}
                style={{ width: '100%', height: 'auto' }}
                wrapperStyle={{ width: '100%' }}
              />
            </div>
            <Typography.Text className="text-[#4B5563]! text-[13.5px]! font-[450]!">
              Nhập từ khóa để tìm kiếm tin nhắn trong trò chuyện
            </Typography.Text>
          </Flex>
        ) : searchLoading ? (
          <SearchResultSkeleton rows={3} avatarSize={36} />
        ) : searchResults.length === 0 ? (
          <Flex vertical align="center" justify="center" className="py-40! px-16! text-center!">
            <div className="w-160 max-w-[80%] mb-16!">
              <Image
                src="/search-empty.svg"
                preview={false}
                style={{ width: '100%', height: 'auto' }}
                wrapperStyle={{ width: '100%' }}
              />
            </div>
            <Typography.Text className="text-[#4B5563]! text-[13.5px]! font-[450]!">
              Không tìm thấy tin nhắn nào khớp với "{searchQuery}"
            </Typography.Text>
          </Flex>
        ) : (
          searchResults.map((msg, idx) => {
            const isActive = idx === searchIndex; // chỉ active khi đã click
            const msgSender = selectedConversation?.participants?.find(
              (p: ParticipantInterface) => String(p._id) === String(msg.senderId),
            );
            const isMe = String(msg.senderId) === String(user?._id);
            const senderName = isMe ? 'Bạn' : msgSender?.displayName || 'Ẩn danh';
            const avatarUrl = isMe ? user?.avatarUrl : msgSender?.avatarUrl;
            return (
              <div
                key={msg._id}
                onClick={() => {
                  setSearchIndex(idx);
                  jumpToResult(idx);
                  // Đóng search panel trên màn hình < xl (1280px) vì lúc này panel đang che khung chat
                  if (window.innerWidth < 1280) {
                    setSearchOpen(false);
                  }
                }}
                className={`px-14! py-12! xl:py-10! cursor-pointer! border-b! border-gray-100! transition-colors! ${
                  isActive ? 'bg-blue-50!' : 'hover:bg-gray-50!'
                }`}
              >
                <Flex align="center" gap={12}>
                  <Avatar
                    name={senderName}
                    size="40"
                    round={true}
                    maxInitials={2}
                    src={avatarUrl}
                    className="shrink-0!"
                  />
                  <div className="flex-1 min-w-0">
                    <Flex align="center" justify="space-between" className="mb-2!">
                      <Typography.Text className="font-medium! text-[14px]! text-[#18202A]!">
                        {senderName}
                      </Typography.Text>
                      <Typography.Text className="text-[11.5px]! font-[450]! text-[#4B5563]! shrink-0! ml-8!">
                        {TimeHelper.formatMongoDateToVNTime(msg.createdAt)}
                      </Typography.Text>
                    </Flex>
                    <Typography.Text className="text-[13px]! font-[450]! text-[#4B5563]! line-clamp-2! block!">
                      <HighlightText text={msg.content || ''} highlight={searchQuery} />
                    </Typography.Text>
                  </div>
                </Flex>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default memo(ChatSearchPanel);
