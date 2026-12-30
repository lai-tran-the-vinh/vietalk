import { Layout, Typography, Flex, Dropdown } from 'antd';
import { Bell, BellOff, Ellipsis, Trash2 } from 'lucide-react';
import Avatar from 'react-avatar';
import TimeHelper from '@/helpers/time.helper';
import useChatStore from '@/stores/chat.store';
import useAuthenticationStore from '@/stores/authentication.store';
import type {
  ConversationInterface,
  ParticipantInterface,
} from '@/interfaces/conversation.interface';
import { useEffect, useState } from 'react';
import { getSocket } from '@/socket';
import ConversationDeleteModal from './conversation-delete-modal.component';
import type { ChatStoreInterface } from '@/interfaces/chat.interface';
import SearchResultSkeleton from './search-result-skeleton.component';
import SidebarSearch from './sidebar-search.component';

const { Sider } = Layout;

interface SidebarProps {
  className?: string;
}

const Sidebar = ({ className }: SidebarProps) => {
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingConversationId, setDeletingConversationId] = useState<string | null>(null);
  const socket = getSocket();
  const conversations = useChatStore((store: ChatStoreInterface) => store.conversations);
  const selectedConversation = useChatStore(
    (store: ChatStoreInterface) => store.selectedConversation,
  );
  const setSelectedConversation = useChatStore(
    (store: ChatStoreInterface) => store.setSelectedConversation,
  );
  const handleMarkAsRead = useChatStore((store: ChatStoreInterface) => store.handleMarkAsRead);
  const toggleConversationMute = useChatStore(
    (store: ChatStoreInterface) => store.toggleConversationMute,
  );

  const loading = useChatStore((store: ChatStoreInterface) => store.loading);
  const user = useAuthenticationStore((store: any) => store.user);

  // Reset when user change conversation
  useEffect(() => {
    if (!selectedConversation?._id) return;

    const conversationId = selectedConversation._id;

    socket?.emit('join_room', conversationId);

    return () => {
      socket?.emit('leave_room', conversationId);
    };
  }, [selectedConversation?._id]);

  return (
    <Sider
      width={300}
      className={`${className} ${selectedConversation ? 'hidden! md:block!' : 'block!'} h-svh border-r! border-[#E5E7EB]! bg-white! w-full! md:w-300! min-w-full! md:min-w-300! max-w-full! md:max-w-300!`}
    >
      <SidebarSearch>
        <ConversationDeleteModal
          open={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          conversationId={deletingConversationId}
        />

        {/* Sidebar conversation list (rendered when not searching) */}
        <Flex vertical className="p-6! overflow-y-auto! custom-scrollbar flex-1!">
          {loading && conversations.length === 0 ? (
            <SearchResultSkeleton rows={6} avatarSize={50} />
          ) : (
            <>
              {conversations.length === 0 && (
                <Typography.Text className="text-[#4B5563]! text-[13.5px]! font-[450]! mx-auto! mt-20!">
                  Chưa có cuộc trò chuyện nào
                </Typography.Text>
              )}

              {conversations.map((conversation: ConversationInterface) => {
                const friend = conversation.participants.find(
                  (participant: ParticipantInterface) =>
                    String(participant._id) !== String(user?._id),
                );
                const isGroup = conversation.type === 'group';
                const displayName = isGroup ? conversation.group?.name : friend?.displayName;
                const avatarUrl = isGroup ? undefined : friend?.avatarUrl;
                const unread = conversation.unreadCount?.[user?._id] ?? 0;
                const isMuted = Boolean(user?._id && conversation.mutedBy?.[user._id]);

                return (
                  <Flex
                    className={`w-full! p-10! rounded-lg! cursor-pointer group relative transition-colors ${
                      selectedConversation?._id === conversation._id
                        ? 'bg-primary/12!'
                        : 'hover:bg-gray-100/75!'
                    }`}
                    align="center"
                    onClick={() => {
                      setSelectedConversation(conversation);
                      handleMarkAsRead(conversation._id);
                    }}
                    key={conversation?._id}
                  >
                    <div className="shrink-0">
                      <Avatar
                        name={displayName}
                        size="45"
                        round={true}
                        maxInitials={2}
                        src={avatarUrl}
                        color={isGroup ? 'var(--color-primary)' : undefined}
                      />
                    </div>

                    <Flex vertical className="ml-10! flex-1! min-w-0! overflow-hidden!">
                      <Flex justify="space-between" className="w-full! items-center! gap-6!">
                        <div className="flex items-center gap-5 flex-1 min-w-0">
                          <Typography.Text
                            className={`block! text-[14.5px]! text-[#18202A]! leading-snug! truncate! ${
                              user && conversation?._id !== selectedConversation?._id && unread > 0
                                ? 'font-[550]!'
                                : 'font-medium!'
                            }`}
                          >
                            {displayName}
                          </Typography.Text>
                          {isMuted && (
                            <BellOff
                              size={13}
                              strokeWidth={1.65}
                              className="text-[#5C6672] shrink-0"
                            />
                          )}
                        </div>
                        <Typography.Text className="block! text-[11.5px]! font-[450]! text-[#4B5563]! shrink-0! group-hover:hidden!">
                          {TimeHelper.timeAgo(conversation.lastMessageAt)}
                        </Typography.Text>
                        <div
                          className="hidden group-hover:block ml-4 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Dropdown
                            menu={{
                              items: [
                                {
                                  key: 'mute',
                                  icon: isMuted ? (
                                    <Bell size={16} strokeWidth={1.9} className="text-[#374151]" />
                                  ) : (
                                    <BellOff size={16} strokeWidth={1.9} className="text-[#374151]" />
                                  ),
                                  label: isMuted ? 'Bật thông báo' : 'Tắt thông báo',
                                  onClick: () => {
                                    void toggleConversationMute(conversation._id, !isMuted);
                                  },
                                },
                                {
                                  key: 'delete',
                                  icon: <Trash2 size={16} strokeWidth={1.9} />,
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
                            <div className="w-26 h-26 rounded-md flex items-center justify-center text-[#4B5563] hover:text-[#18202A] hover:bg-gray-200/85 transition-colors">
                              <Ellipsis size={17} strokeWidth={1.7} />
                            </div>
                          </Dropdown>
                        </div>
                      </Flex>
                      <Flex justify="space-between" align="center" className="w-full! min-w-0! mt-2!">
                        <Typography.Text
                          className={`text-[12.5px]! leading-snug! truncate! block! flex-1! min-w-0! ${
                            user && conversation?._id !== selectedConversation?._id && unread > 0
                              ? 'text-[#18202A]! font-medium!'
                              : 'text-[#4B5563]! font-[450]!'
                          }`}
                        >
                          {(() => {
                            const msg = conversation.lastMessage;
                            if (!msg) return 'Chưa có tin nhắn';

                            let prefix = '';
                            if (msg.senderId && String(msg.senderId) === String(user?._id)) {
                              prefix = 'Bạn: ';
                            } else if (isGroup && msg.senderId) {
                              const sender = conversation.participants.find(
                                (p) => String(p._id) === String(msg.senderId),
                              );
                              prefix = sender ? `${sender.displayName}: ` : '';
                            }

                            if (msg.isRecalled) return `${prefix}Tin nhắn đã được thu hồi`;
                            if (msg.type === 'image') return `${prefix}Hình ảnh`;
                            if (msg.type === 'video') return `${prefix}Video`;
                            if (msg.type === 'voice') return `${prefix}Tin nhắn thoại`;
                            if (msg.type === 'file') return `${prefix}Tập tin`;
                            if (msg.type === 'sticker') return `${prefix}Sticker`;
                            if (msg.content?.includes('-----BEGIN PGP MESSAGE-----'))
                              return `${prefix}🔒 [Tin nhắn được mã hóa]`;
                            return `${prefix}${msg.content || 'Chưa có tin nhắn'}`;
                          })()}
                        </Typography.Text>
                        {user && conversation?._id !== selectedConversation?._id && unread > 0 && (
                          <div className="shrink-0 ml-8 flex items-center justify-center">
                            <span
                              className={`min-w-18 h-18 px-5 text-white text-[10px] font-medium tabular-nums rounded-full flex items-center justify-center leading-none ${
                                isMuted ? 'bg-[#94A3B8]' : 'bg-[#D43838]'
                              }`}
                            >
                              {unread > 99 ? '99+' : unread}
                            </span>
                          </div>
                        )}
                      </Flex>
                    </Flex>
                  </Flex>
                );
              })}
            </>
          )}
        </Flex>
      </SidebarSearch>
    </Sider>
  );
};

export default Sidebar;
