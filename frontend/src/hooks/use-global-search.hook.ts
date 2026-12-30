import { useEffect, useMemo, useState } from 'react';
import useChatStore from '@/stores/chat.store';
import type { ChatStoreInterface } from '@/interfaces/chat.interface';
import type { ConversationInterface } from '@/interfaces/conversation.interface';
import type { MessageInterface } from '@/interfaces/message.interface';
import UserService, { type UserSearchItem } from '@/services/user.service';
import MessageService from '@/services/message.service';
import { removeAccents } from '@/helpers/text.helper';

export type SearchTabType = 'all' | 'users' | 'messages';

export const SEARCH_TABS: { key: SearchTabType; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'users', label: 'Liên hệ' },
  { key: 'messages', label: 'Tin nhắn' },
];

export type CombinedSearchContact =
  | { type: 'user'; data: UserSearchItem }
  | { type: 'group'; data: ConversationInterface };

export const useGlobalSearch = (searchQuery: string) => {
  const [searchUsers, setSearchUsers] = useState<UserSearchItem[]>([]);
  const [searchMessages, setSearchMessages] = useState<MessageInterface[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchTab, setSearchTab] = useState<SearchTabType>('all');

  const conversations = useChatStore((store: ChatStoreInterface) => store.conversations);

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

  const combinedContacts = useMemo<CombinedSearchContact[]>(() => {
    return [
      ...searchUsers.map((u) => ({ type: 'user' as const, data: u })),
      ...searchGroups.map((g) => ({ type: 'group' as const, data: g })),
    ];
  }, [searchUsers, searchGroups]);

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
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(handler);
    };
  }, [searchQuery]);

  return {
    searchUsers,
    searchGroups,
    searchMessages,
    combinedContacts,
    searching,
    searchTab,
    setSearchTab,
    isSearching: searchQuery.trim() !== '',
  };
};
