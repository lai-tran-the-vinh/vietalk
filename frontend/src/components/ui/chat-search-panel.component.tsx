import { useEffect, useRef, useState, useCallback, memo } from 'react';
import { Flex, Typography, Input, Image } from 'antd';
import { Search, X, ChevronUp, ChevronDown } from 'lucide-react';
import useChatStore from '@/stores/chat.store';
import useAuthenticationStore from '@/stores/authentication.store';
import type { ParticipantInterface } from '@/interfaces/conversation.interface';
import TimeHelper from '@/helpers/time.helper';
import { removeAccents, HighlightText } from '@/helpers/text.helper';
import database from '@/database/index.database';
import MessageService from '@/services/message.service';
import E2EEService from '@/services/e2ee.service';
import Avatar from 'react-avatar';
import SearchResultSkeleton from './search-result-skeleton.component';

const ChatSearchPanel = () => {
  const searchOpen = useChatStore((s) => s.searchOpen);
  const setSearchOpen = useChatStore((s) => s.setSearchOpen);
  const selectedConversation = useChatStore((s) => s.selectedConversation);
  const setTargetMessageId = useChatStore((s) => s.setTargetMessageId);
  const user = useAuthenticationStore((s) => s.user);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchIndex, setSearchIndex] = useState(-1); // -1 = chưa chọn gì
  const searchInputRef = useRef<any>(null);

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

    const timer = setTimeout(async () => {
      try {
        const convId = selectedConversation._id;
        const normalizedKeyword = removeAccents(searchQuery.trim()).toLowerCase();

        const currentUser = useAuthenticationStore.getState().user;
        if (!E2EEService.isInitialized() && currentUser) {
          await E2EEService.initialize(
            currentUser._id,
            currentUser.email,
            currentUser.displayName,
          ).catch(() => {});
        }

        // 1. Tìm trong local DB trước (giải mã mọi tin còn là PGP trước khi khớp)
        const all = await database.messages.where('conversationId').equals(convId).toArray();
        const decryptedUpdates: any[] = [];
        let matched: any[] = [];

        for (const m of all) {
          const { searchableText, wasCiphertext } = await E2EEService.decryptForSearch(m.content);
          if (searchableText === null) continue;

          const resolved = wasCiphertext
            ? { ...m, content: searchableText, isEncrypted: false }
            : m;
          if (wasCiphertext) decryptedUpdates.push(resolved);

          if (removeAccents(searchableText).toLowerCase().includes(normalizedKeyword)) {
            matched.push(resolved);
          }
        }

        if (decryptedUpdates.length > 0) {
          await database.messages.bulkPut(decryptedUpdates);
        }

        matched.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );

        // 2. Nếu local rỗng → gọi API, giải mã và lọc lại trên chữ thuần
        if (matched.length === 0) {
          try {
            const apiResponse = await MessageService.searchMessages(searchQuery.trim(), convId);
            if (apiResponse.success && apiResponse.data?.length > 0) {
              const toCache: any[] = [];
              const apiMatched: any[] = [];

              for (const m of apiResponse.data) {
                const { searchableText } = await E2EEService.decryptForSearch(m.content);
                if (searchableText === null) continue;

                const normalizedMsg = {
                  ...m,
                  content: searchableText,
                  conversationId: m.conversationId || convId,
                  type: m.type || 'text',
                  isEncrypted: false,
                };
                toCache.push(normalizedMsg);

                if (removeAccents(searchableText).toLowerCase().includes(normalizedKeyword)) {
                  apiMatched.push(normalizedMsg);
                }
              }

              if (toCache.length > 0) {
                await database.messages.bulkPut(toCache);
              }
              matched = apiMatched.sort(
                (a: any, b: any) =>
                  new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
              );
            }
          } catch {
            // API lỗi không block UX — local result vẫn được dùng
          }
        }

        setSearchResults(matched);
        setSearchIndex(-1); // reset về chưa chọn
      } finally {
        setSearchLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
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
    <div className="absolute top-0 right-0 z-50 w-full xl:relative xl:z-auto xl:w-320 shrink-0 bg-white xl:border-l border-gray-200 flex flex-col h-svh overflow-hidden">
      {/* Header */}
      <Flex
        align="center"
        justify="space-between"
        className="px-14! py-12! border-b! border-gray-200! shrink-0!"
      >
        <Typography.Text className="text-gray-800! text-[15px]!">
          Tìm trong cuộc trò chuyện
        </Typography.Text>
        <div
          onClick={() => setSearchOpen(false)}
          className="text-gray-500! hover:bg-gray-100! p-6! rounded-full! cursor-pointer! transition-colors!"
        >
          <X size={16} />
        </div>
      </Flex>

      {/* Search input */}
      <div className="px-14! py-10! border-b! border-gray-200! shrink-0!">
        <Input
          ref={searchInputRef}
          prefix={<Search size={14} className="text-gray-400!" />}
          placeholder="Nhập từ khóa tìm kiếm..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          allowClear
          size="medium"
        />
        {searchQuery.trim() && (
          <Flex align="center" justify="space-between" className="mt-8!">
            <Typography.Text className="text-gray-500! text-xs!">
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
                      : 'text-gray-500! hover:bg-gray-100! cursor-pointer!'
                  }`}
                >
                  <ChevronUp size={16} />
                </div>
                <div
                  onClick={goNext}
                  className={`p-4! rounded! transition-colors! ${
                    searchIndex === searchResults.length - 1
                      ? 'text-gray-300! cursor-not-allowed!'
                      : 'text-gray-500! hover:bg-gray-100! cursor-pointer!'
                  }`}
                >
                  <ChevronDown size={16} />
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
            <Typography.Text className="text-gray-500! text-[14px]!">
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
            <Typography.Text className="text-gray-400! text-sm!">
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
                      <Typography.Text className="font-medium! text-[15px]! xl:text-[14px]! text-gray-800!">
                        {senderName}
                      </Typography.Text>
                      <Typography.Text className="text-[12px]! xl:text-[11px]! text-gray-400! shrink-0! ml-8!">
                        {TimeHelper.formatMongoDateToVNTime(msg.createdAt)}
                      </Typography.Text>
                    </Flex>
                    <Typography.Text className="text-[14px]! xl:text-[13px]! text-gray-600! line-clamp-2! block!">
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
