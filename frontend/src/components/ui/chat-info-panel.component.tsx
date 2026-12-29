import { memo, useEffect, useMemo, useState } from 'react';
import { Flex, Image, Modal, Typography } from 'antd';
import {
  ArrowLeft,
  Bell,
  BellOff,
  ChevronDown,
  ChevronRight,
  Download,
  Search,
  Trash2,
  UserRoundMinus,
  UserRoundPlus,
  Users,
  X,
} from 'lucide-react';
import { UsersRoundPlusIcon } from './nav-icons.component';
import FileTypeIcon from './file-type-icon.component';
import Avatar from 'react-avatar';
import useChatStore from '@/stores/chat.store';
import useAuthenticationStore from '@/stores/authentication.store';
import useFriendStore from '@/stores/friend.store';
import MessageService from '@/services/message.service';
import type {
  ConversationInterface,
  ParticipantInterface,
} from '@/interfaces/conversation.interface';
import type { MessageInterface } from '@/interfaces/message.interface';
import { formatDuration, formatFileSize } from '@/helpers/media.utils';
import CreateGroupModal from './create-group-modal.component';
import { CustomVideoPlayer } from './media-message.component';

type ArchiveTab = 'media' | 'files';

const formatShortDate = (date?: Date | string | number): string => {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

const ChatInfoPanel = () => {
  const infoOpen = useChatStore((s) => s.infoOpen);
  const setInfoOpen = useChatStore((s) => s.setInfoOpen);
  const setSearchOpen = useChatStore((s) => s.setSearchOpen);
  const selectedConversation = useChatStore(
    (s) => s.selectedConversation,
  ) as ConversationInterface | null;
  const setSelectedConversation = useChatStore((s) => s.setSelectedConversation);
  const conversations = useChatStore((s) => s.conversations) as ConversationInterface[];
  const storeMessages = useChatStore((s) => s.messages) as MessageInterface[];
  const handleDeleteConversation = useChatStore((s) => s.handleDeleteConversation);
  const toggleConversationMute = useChatStore((s) => s.toggleConversationMute);
  const user = useAuthenticationStore((s) => s.user);
  const isMuted = Boolean(user?._id && selectedConversation?.mutedBy?.[user._id]);

  const friendsList = useFriendStore((s) => s.friendsList);
  const sentRequests = useFriendStore((s) => s.sentRequests);
  const receivedRequests = useFriendStore((s) => s.receivedRequests);
  const removeFriend = useFriendStore((s) => s.removeFriend);
  const sendRequest = useFriendStore((s) => s.sendRequest);
  const actionLoadingId = useFriendStore((s) => s.actionLoadingId);

  const [localMessages, setLocalMessages] = useState<MessageInterface[]>([]);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [archiveTab, setArchiveTab] = useState<ArchiveTab | null>(null);
  const [mediaExpanded, setMediaExpanded] = useState(true);
  const [fileExpanded, setFileExpanded] = useState(true);
  const [membersExpanded, setMembersExpanded] = useState(false);
  const [commonGroupsExpanded, setCommonGroupsExpanded] = useState(false);
  const [activeVideo, setActiveVideo] = useState<{ src: string; fileName?: string } | null>(null);

  // Reset view khi đổi cuộc trò chuyện
  useEffect(() => {
    setArchiveTab(null);
    setMembersExpanded(false);
    setCommonGroupsExpanded(false);
  }, [selectedConversation?._id]);

  // Lấy toàn bộ tin nhắn local của hội thoại để gom Ảnh/Video & File
  useEffect(() => {
    if (!infoOpen || !selectedConversation?._id) return;
    let cancelled = false;

    MessageService.getConversationLocalMessages(selectedConversation._id)
      .then((msgs) => {
        if (!cancelled) setLocalMessages(msgs);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [infoOpen, selectedConversation?._id, storeMessages.length]);

  const friend = useMemo(() => {
    if (!selectedConversation || selectedConversation.type === 'group') return undefined;
    return selectedConversation.participants.find(
      (p: ParticipantInterface) => String(p._id) !== String(user?._id),
    );
  }, [selectedConversation, user?._id]);

  const isFriend = useMemo(() => {
    if (!friend?._id) return false;
    return friendsList.some((f) => String(f._id) === String(friend._id));
  }, [friendsList, friend?._id]);

  const hasSentRequest = useMemo(() => {
    if (!friend?._id) return false;
    return sentRequests.some((r) => {
      const toId = typeof r.to === 'string' ? r.to : r.to?._id;
      return String(toId) === String(friend._id);
    });
  }, [sentRequests, friend?._id]);

  const hasReceivedRequest = useMemo(() => {
    if (!friend?._id) return false;
    return receivedRequests.some((r) => {
      const fromId = typeof r.from === 'string' ? r.from : r.from?._id;
      return String(fromId) === String(friend._id);
    });
  }, [receivedRequests, friend?._id]);

  // Các nhóm chung với người này (khi chat 1-1)
  const commonGroups = useMemo(() => {
    if (!friend?._id) return [];
    return conversations.filter(
      (c) =>
        c.type === 'group' &&
        c.participants?.some((p: ParticipantInterface) => String(p._id) === String(friend._id)),
    );
  }, [conversations, friend?._id]);

  // Hợp nhất tin nhắn trong store & IndexedDB (tránh trùng _id, sắp xếp mới nhất trước)
  const allConvMessages = useMemo(() => {
    const map = new Map<string, MessageInterface>();
    localMessages.forEach((m) => map.set(m._id, m));
    storeMessages.forEach((m) => {
      if (m.conversationId === selectedConversation?._id) {
        map.set(m._id, m);
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [localMessages, storeMessages, selectedConversation?._id]);

  // Ảnh / Video đã chia sẻ
  const mediaItems = useMemo(() => {
    return allConvMessages.filter(
      (m) => (m.type === 'image' || m.type === 'video') && (m.fileUrl || m.imageUrl),
    );
  }, [allConvMessages]);

  // File tài liệu đã chia sẻ (khác text, call, image, video, voice, sticker)
  const fileItems = useMemo(() => {
    return allConvMessages.filter(
      (m) =>
        m.fileUrl &&
        !['text', 'call', 'image', 'video', 'voice', 'sticker'].includes(m.type || 'text'),
    );
  }, [allConvMessages]);

  if (!infoOpen || !selectedConversation) return null;

  const isGroup = selectedConversation.type === 'group';
  const displayName = isGroup
    ? selectedConversation.group?.name || 'Nhóm trò chuyện'
    : friend?.displayName || friend?.username || 'Người dùng';

  const confirmRemoveFriend = () => {
    if (!friend?._id) return;
    Modal.confirm({
      title: 'Xóa bạn bè?',
      content: `Bạn có chắc chắn muốn xóa kết bạn với ${displayName}? Đoạn tin nhắn giữa hai người vẫn sẽ được giữ nguyên.`,
      okText: 'Xóa bạn',
      okButtonProps: { danger: true },
      cancelText: 'Hủy',
      centered: true,
      onOk: async () => {
        await removeFriend(friend._id);
      },
    });
  };

  const confirmDeleteConversation = () => {
    Modal.confirm({
      title: 'Xóa cuộc trò chuyện?',
      content: 'Toàn bộ lịch sử trò chuyện trên thiết bị này sẽ bị xóa và không thể khôi phục.',
      okText: 'Xóa',
      okButtonProps: { danger: true },
      cancelText: 'Hủy',
      centered: true,
      onOk: async () => {
        await handleDeleteConversation(selectedConversation._id);
        setInfoOpen(false);
      },
    });
  };

  const renderMediaTile = (item: MessageInterface) => {
    const url = item.fileUrl || item.imageUrl || '';
    if (item.type === 'video') {
      const poster = url.replace(/\.[^/.]+$/, '.jpg');
      return (
        <div
          key={item._id}
          onClick={() => setActiveVideo({ src: url, fileName: item.fileName })}
          className="relative aspect-square rounded-md overflow-hidden bg-black cursor-pointer group border border-gray-200"
        >
          <video
            src={url}
            poster={poster}
            preload="metadata"
            muted
            playsInline
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
          />
          <div className="absolute inset-0 bg-black/25 group-hover:bg-black/40 flex items-center justify-center transition-colors">
            <div className="w-26 h-26 rounded-full bg-black/55 backdrop-blur-xs text-white flex items-center justify-center">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" className="ml-1">
                <path d="M6.5 4.98c0-1.18 1.3-1.9 2.3-1.27l11.22 7.02c.94.59.94 1.95 0 2.54L8.8 20.29c-1 .63-2.3-.09-2.3-1.27V4.98z" />
              </svg>
            </div>
          </div>
          {item.duration && item.duration > 0 && (
            <span className="absolute bottom-3 right-3 px-4 py-1 bg-black/60 text-white text-[10px] rounded-xs leading-none tabular-nums">
              {formatDuration(item.duration)}
            </span>
          )}
        </div>
      );
    }

    return (
      <div
        key={item._id}
        className="relative aspect-square rounded-md overflow-hidden bg-gray-100 border border-gray-200"
      >
        <Image
          src={url}
          alt={item.fileName || 'Ảnh'}
          rootClassName="!block w-full h-full"
          className="w-full! h-full! object-cover! cursor-pointer!"
          loading="lazy"
        />
      </div>
    );
  };

  const renderFileRow = (item: MessageInterface) => (
    <a
      key={item._id}
      href={item.fileUrl}
      download={item.fileName || true}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-10 py-8 px-8 rounded-lg hover:bg-[#F1F5F9] transition-colors group"
    >
      <FileTypeIcon fileName={item.fileName} size={36} />
      <div className="flex-1 min-w-0">
        <div className="text-[13.5px] font-medium text-[#0F172A] truncate">
          {item.fileName || 'Tập tin đính kèm'}
        </div>
        <div className="flex items-center justify-between gap-8 text-[11.5px] text-[#475569] mt-2">
          <span className="tabular-nums">{formatFileSize(item.fileSize)}</span>
          <span className="shrink-0">{formatShortDate(item.createdAt)}</span>
        </div>
      </div>
      <Download
        size={17}
        strokeWidth={2}
        className="text-[#475569] group-hover:text-primary shrink-0 transition-colors"
      />
    </a>
  );

  return (
    <div className="absolute inset-0 xl:static z-50 xl:z-auto w-full xl:w-xs shrink-0 bg-white xl:border-l border-[#E5E7EB] flex flex-col h-svh overflow-hidden">
      <CreateGroupModal open={groupModalOpen} onClose={() => setGroupModalOpen(false)} />

      {/* Header: Mobile nền primary kiểu Zalo (56px); Desktop nền trắng khớp 64px */}
      <Flex
        align="center"
        justify="space-between"
        className="h-56 md:h-64 px-12! md:px-14! bg-primary border-b border-primary md:bg-white md:border-[#E5E7EB] shrink-0 relative"
      >
        {archiveTab ? (
          <button
            type="button"
            onClick={() => setArchiveTab(null)}
            className="w-34 h-34 rounded-lg flex items-center justify-center text-white hover:bg-white/15 md:text-[#475569] md:hover:text-[#0F172A] md:hover:bg-[#F1F5F9] cursor-pointer transition-colors shrink-0"
            title="Quay lại"
          >
            <ArrowLeft size={19} className="stroke-[1.6] md:stroke-[1.75]" />
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              className="flex md:hidden w-34 h-34 rounded-lg items-center justify-center text-white hover:bg-white/15 cursor-pointer transition-colors shrink-0"
              aria-label="Quay lại"
            >
              <ArrowLeft size={20} strokeWidth={1.6} />
            </button>
            <div className="hidden md:block w-34 shrink-0" />
          </>
        )}

        <Typography.Text className="flex-1 md:flex-none ml-6! md:ml-0! font-medium! md:font-semibold! text-[15.5px]! md:text-[15px]! text-white! md:text-[#0F172A]! truncate!">
          {archiveTab ? 'Kho lưu trữ' : isGroup ? 'Thông tin nhóm' : 'Thông tin hội thoại'}
        </Typography.Text>

        <button
          type="button"
          onClick={() => setInfoOpen(false)}
          className="hidden md:flex w-34 h-34 rounded-lg items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer transition-colors shrink-0"
          title="Đóng"
        >
          <X size={18} strokeWidth={1.75} />
        </button>
      </Flex>

      {/* Chế độ xem toàn bộ Kho lưu trữ (Ảnh/Video & File) */}
      {archiveTab ? (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex border-b border-[#E5E7EB] shrink-0 px-12">
            {(
              [
                { key: 'media', label: `Ảnh/Video (${mediaItems.length})` },
                { key: 'files', label: `File (${fileItems.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setArchiveTab(t.key)}
                className={`flex-1 py-10 text-[13px] font-medium border-b-2 transition-colors cursor-pointer ${
                  archiveTab === t.key
                    ? 'border-primary text-primary'
                    : 'border-transparent text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar p-14">
            {archiveTab === 'media' ? (
              mediaItems.length > 0 ? (
                <Image.PreviewGroup>
                  <div className="grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-3 gap-6">
                    {mediaItems.map(renderMediaTile)}
                  </div>
                </Image.PreviewGroup>
              ) : (
                <Flex vertical align="center" justify="center" className="py-48! text-center!">
                  <img
                    src="/empty-photo.svg"
                    alt="Chưa có ảnh/video"
                    draggable={false}
                    className="w-150 h-150 max-w-[70%] object-contain select-none mb-12"
                  />
                  <Typography.Text className="text-[#475569]! text-[13px]!">
                    Chưa có ảnh/video nào được chia sẻ
                  </Typography.Text>
                </Flex>
              )
            ) : fileItems.length > 0 ? (
              <div className="flex flex-col gap-4">{fileItems.map(renderFileRow)}</div>
            ) : (
              <Flex vertical align="center" justify="center" className="py-48! text-center!">
                <img
                  src="/empty-file.svg"
                  alt="Chưa có file"
                  draggable={false}
                  className="w-150 h-150 max-w-[70%] object-contain select-none mb-12"
                />
                <Typography.Text className="text-[#475569]! text-[13px]!">
                  Chưa có file nào được chia sẻ
                </Typography.Text>
              </Flex>
            )}
          </div>
        </div>
      ) : (
        /* Chế độ Thông tin hội thoại liền mạch, phân cách bằng đường kẻ ngang mảnh */
        <div className="flex-1 overflow-y-auto custom-scrollbar bg-white divide-y divide-[#E5E7EB]">
          {/* 1. Avatar + Tên + Thao tác nhanh */}
          <div className="flex flex-col items-center px-12 py-20">
            <div className="relative">
              <Avatar
                name={displayName}
                size="62"
                round={true}
                maxInitials={2}
                src={isGroup ? undefined : friend?.avatarUrl}
                color={isGroup ? 'var(--color-primary)' : undefined}
              />
              {!isGroup && friend?.isOnline && (
                <span className="w-14 h-14 bg-green-500 border-2 border-white rounded-full absolute bottom-0 right-0" />
              )}
            </div>

            <Typography.Text className="font-medium! md:font-semibold! text-[16px]! text-[#0F172A]! mt-12! text-center! max-w-full! truncate!">
              {displayName}
            </Typography.Text>

            <Typography.Text className="text-[#64748B]! md:text-[#475569]! text-[12.5px]! font-normal! md:font-medium! mt-2!">
              {isGroup
                ? `${selectedConversation.participants?.length || 0} thành viên`
                : friend?.username
                  ? `@${friend.username}`
                  : ''}
            </Typography.Text>

            {/* Các nút thao tác nhanh (chỉ gồm tính năng thật đang có) */}
            <div className="flex items-start justify-center gap-8 mt-18 w-full">
              <button
                type="button"
                onClick={() =>
                  void toggleConversationMute(selectedConversation._id, !isMuted)
                }
                className="flex flex-col items-center gap-7 w-90 group cursor-pointer"
              >
                <div
                  className={`w-38 h-38 rounded-full flex items-center justify-center transition-colors ${
                    isMuted
                      ? 'bg-primary/14 text-primary group-hover:bg-primary/20'
                      : 'bg-[#F1F5F9] text-[#1E293B] group-hover:bg-primary/10 group-hover:text-primary'
                  }`}
                >
                  {isMuted ? (
                    <BellOff size={18} className="stroke-[1.5] md:stroke-[1.85]" />
                  ) : (
                    <Bell size={18} className="stroke-[1.5] md:stroke-[1.85]" />
                  )}
                </div>
                <span
                  className={`text-[12px] font-normal md:font-medium text-center leading-[1.35] text-balance transition-colors ${
                    isMuted ? 'text-primary font-medium' : 'text-[#475569] md:text-[#334155] group-hover:text-[#0F172A]'
                  }`}
                >
                  {isMuted ? 'Bật thông báo' : 'Tắt thông báo'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="flex flex-col items-center gap-7 w-90 group cursor-pointer"
              >
                <div className="w-38 h-38 rounded-full bg-[#F1F5F9] group-hover:bg-primary/10 text-[#1E293B] group-hover:text-primary flex items-center justify-center transition-colors">
                  <Search size={18} className="stroke-[1.5] md:stroke-[1.85]" />
                </div>
                <span className="text-[12px] font-normal md:font-medium text-[#475569] md:text-[#334155] group-hover:text-[#0F172A] text-center leading-[1.35] text-balance transition-colors">
                  Tìm tin nhắn
                </span>
              </button>

              {!isGroup && (
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(true)}
                  className="flex flex-col items-center gap-7 w-90 group cursor-pointer"
                >
                  <div className="w-38 h-38 rounded-full bg-[#F1F5F9] group-hover:bg-primary/10 text-[#1E293B] group-hover:text-primary flex items-center justify-center transition-colors">
                    <UsersRoundPlusIcon size={18} className="stroke-[1.5] md:stroke-[1.85]" />
                  </div>
                  <span className="text-[12px] font-normal md:font-medium text-[#475569] md:text-[#334155] group-hover:text-[#0F172A] text-center leading-[1.35] text-balance transition-colors">
                    Tạo nhóm trò chuyện
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* 2. Nhóm chung (chat 1-1) hoặc Danh sách thành viên (chat nhóm) */}
          {isGroup ? (
            <div className="px-16 py-14">
              <button
                type="button"
                onClick={() => setMembersExpanded((prev) => !prev)}
                className="w-full flex items-center justify-between cursor-pointer group"
              >
                <div className="flex items-center gap-10">
                  <Users size={17} className="stroke-[1.5] md:stroke-[1.85] text-[#334155]" />
                  <span className="text-[13.5px] font-medium md:font-semibold text-[#0F172A]">
                    Thành viên nhóm ({selectedConversation.participants?.length || 0})
                  </span>
                </div>
                {membersExpanded ? (
                  <ChevronDown size={16} strokeWidth={1.8} className="text-[#64748B] group-hover:text-[#1E293B]" />
                ) : (
                  <ChevronRight size={16} strokeWidth={1.8} className="text-[#64748B] group-hover:text-[#1E293B]" />
                )}
              </button>

              {membersExpanded && (
                <div className="flex flex-col gap-8 mt-12">
                  {selectedConversation.participants?.map((member: ParticipantInterface) => (
                    <div key={member._id} className="flex items-center gap-10 py-4">
                      <div className="relative shrink-0">
                        <Avatar
                          name={member.displayName || member.username}
                          size="34"
                          round={true}
                          maxInitials={2}
                          src={member.avatarUrl}
                        />
                        {member.isOnline && (
                          <span className="w-9 h-9 bg-green-500 border-2 border-white rounded-full absolute bottom-0 right-0" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-medium text-[#0F172A] truncate">
                          {member.displayName || member.username}
                          {String(member._id) === String(user?._id) && (
                            <span className="text-[#64748B] font-normal"> (Bạn)</span>
                          )}
                        </div>
                        <div className="text-[12px] text-[#475569] truncate">@{member.username}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="px-16 py-14">
              <button
                type="button"
                onClick={() => commonGroups.length > 0 && setCommonGroupsExpanded((prev) => !prev)}
                className={`w-full flex items-center justify-between group ${
                  commonGroups.length > 0 ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                <div className="flex items-center gap-10">
                  <Users size={17} className="stroke-[1.5] md:stroke-[1.85] text-[#334155]" />
                  <span className="text-[13.5px] font-medium md:font-semibold text-[#0F172A]">
                    {commonGroups.length} nhóm chung
                  </span>
                </div>
                {commonGroups.length > 0 &&
                  (commonGroupsExpanded ? (
                    <ChevronDown size={16} strokeWidth={1.8} className="text-[#64748B] group-hover:text-[#1E293B]" />
                  ) : (
                    <ChevronRight size={16} strokeWidth={1.8} className="text-[#64748B] group-hover:text-[#1E293B]" />
                  ))}
              </button>

              {commonGroupsExpanded && commonGroups.length > 0 && (
                <div className="flex flex-col gap-6 mt-10">
                  {commonGroups.map((group) => (
                    <div
                      key={group._id}
                      onClick={() => {
                        setSelectedConversation(group);
                        setInfoOpen(false);
                      }}
                      className="flex items-center gap-10 p-6 rounded-lg hover:bg-[#F1F5F9] cursor-pointer transition-colors"
                    >
                      <Avatar
                        name={group.group?.name}
                        size="34"
                        round={true}
                        maxInitials={2}
                        color="var(--color-primary)"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-medium text-[#0F172A] truncate">
                          {group.group?.name}
                        </div>
                        <div className="text-[12px] text-[#475569]">
                          {group.participants.length} thành viên
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. Ảnh/Video */}
          <div className="px-16 py-14">
            <button
              type="button"
              onClick={() => setMediaExpanded((prev) => !prev)}
              className={`w-full flex items-center justify-between cursor-pointer group ${
                mediaExpanded ? 'mb-10' : ''
              }`}
            >
              <span className="text-[13.5px] font-medium md:font-semibold text-[#0F172A]">
                Ảnh/Video {mediaItems.length > 0 ? `(${mediaItems.length})` : ''}
              </span>
              {mediaExpanded ? (
                <ChevronDown size={16} strokeWidth={1.8} className="text-[#64748B] group-hover:text-[#1E293B]" />
              ) : (
                <ChevronRight size={16} strokeWidth={1.8} className="text-[#64748B] group-hover:text-[#1E293B]" />
              )}
            </button>

            {mediaExpanded &&
              (mediaItems.length > 0 ? (
                <>
                  <Image.PreviewGroup>
                    <div className="grid grid-cols-4 gap-5">
                      {mediaItems.slice(0, 8).map(renderMediaTile)}
                    </div>
                  </Image.PreviewGroup>
                  <button
                    type="button"
                    onClick={() => setArchiveTab('media')}
                    className="w-full mt-12 py-9 rounded-lg bg-[#E7EDF3] hover:bg-[#DCE4EC] border border-[#CBD5E1]/70 text-[#0F172A] text-[13px] font-medium transition-colors cursor-pointer"
                  >
                    Xem tất cả
                  </button>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <img
                    src="/empty-photo.svg"
                    alt="Chưa có Ảnh/Video"
                    draggable={false}
                    className="w-110 h-110 object-contain select-none"
                  />
                  <span className="mt-6 text-[#64748B] text-[12.5px] font-normal leading-snug max-w-230">
                    Chưa có Ảnh/Video được chia sẻ trong hội thoại này
                  </span>
                </div>
              ))}
          </div>

          {/* 4. File */}
          <div className="px-16 py-14">
            <button
              type="button"
              onClick={() => setFileExpanded((prev) => !prev)}
              className={`w-full flex items-center justify-between cursor-pointer group ${
                fileExpanded ? 'mb-10' : ''
              }`}
            >
              <span className="text-[13.5px] font-medium md:font-semibold text-[#0F172A]">
                File {fileItems.length > 0 ? `(${fileItems.length})` : ''}
              </span>
              {fileExpanded ? (
                <ChevronDown size={16} strokeWidth={1.8} className="text-[#64748B] group-hover:text-[#1E293B]" />
              ) : (
                <ChevronRight size={16} strokeWidth={1.8} className="text-[#64748B] group-hover:text-[#1E293B]" />
              )}
            </button>

            {fileExpanded &&
              (fileItems.length > 0 ? (
                <>
                  <div className="flex flex-col gap-2">
                    {fileItems.slice(0, 3).map(renderFileRow)}
                  </div>
                  <button
                    type="button"
                    onClick={() => setArchiveTab('files')}
                    className="w-full mt-10 py-9 rounded-lg bg-[#E7EDF3] hover:bg-[#DCE4EC] border border-[#CBD5E1]/70 text-[#0F172A] text-[13px] font-medium transition-colors cursor-pointer"
                  >
                    Xem tất cả
                  </button>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <img
                    src="/empty-file.svg"
                    alt="Chưa có File"
                    draggable={false}
                    className="w-110 h-110 object-contain select-none"
                  />
                  <span className="mt-6 text-[#64748B] text-[12.5px] font-normal leading-snug max-w-230">
                    Chưa có File được chia sẻ trong hội thoại này
                  </span>
                </div>
              ))}
          </div>

          {/* 5. Xóa bạn & Xóa lịch sử trò chuyện */}
          <div className="px-8 py-10 flex flex-col gap-2">
            {!isGroup && friend?._id && (
              isFriend ? (
                <button
                  type="button"
                  onClick={confirmRemoveFriend}
                  className="w-full flex items-center gap-10 px-10 py-10 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer text-[13.5px] font-normal md:font-medium"
                >
                  <UserRoundMinus size={17} className="stroke-[1.55] md:stroke-[1.75]" />
                  <span>Xóa bạn</span>
                </button>
              ) : hasSentRequest ? (
                <div className="w-full flex items-center gap-10 px-10 py-10 rounded-lg text-[#475569] text-[13.5px] font-normal md:font-medium">
                  <UserRoundPlus size={17} className="stroke-[1.55] md:stroke-[1.75]" />
                  <span>Đã gửi lời mời kết bạn</span>
                </div>
              ) : !hasReceivedRequest ? (
                <button
                  type="button"
                  disabled={actionLoadingId === friend._id}
                  onClick={() => sendRequest(friend._id)}
                  className="w-full flex items-center gap-10 px-10 py-10 rounded-lg text-primary hover:bg-primary/10 transition-colors cursor-pointer disabled:opacity-50 text-[13.5px] font-normal md:font-medium"
                >
                  <UserRoundPlus size={17} className="stroke-[1.55] md:stroke-[1.75]" />
                  <span>{actionLoadingId === friend._id ? 'Đang gửi lời mời...' : 'Kết bạn'}</span>
                </button>
              ) : null
            )}

            <button
              type="button"
              onClick={confirmDeleteConversation}
              className="w-full flex items-center gap-10 px-10 py-10 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer text-[13.5px] font-normal md:font-medium"
            >
              <Trash2 size={17} className="stroke-[1.55] md:stroke-[1.75]" />
              <span>Xóa lịch sử trò chuyện</span>
            </button>
          </div>
        </div>
      )}

      {/* Trình phát video Lightbox khi bấm vào video trong Ảnh/Video */}
      {activeVideo && (
        <CustomVideoPlayer
          src={activeVideo.src}
          fileName={activeVideo.fileName}
          onClose={() => setActiveVideo(null)}
        />
      )}
    </div>
  );
};

export default memo(ChatInfoPanel);
