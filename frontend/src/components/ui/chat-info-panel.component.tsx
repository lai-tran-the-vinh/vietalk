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
      className="flex items-center gap-10 py-8 px-6 rounded-lg hover:bg-gray-50 transition-colors group"
    >
      <FileTypeIcon fileName={item.fileName} size={36} />
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-medium text-gray-800 truncate">
          {item.fileName || 'Tập tin đính kèm'}
        </div>
        <div className="flex items-center justify-between gap-8 text-[11px] text-gray-400 mt-2">
          <span className="tabular-nums">{formatFileSize(item.fileSize)}</span>
          <span className="shrink-0">{formatShortDate(item.createdAt)}</span>
        </div>
      </div>
      <Download
        size={15}
        strokeWidth={1.8}
        className="text-gray-400 group-hover:text-gray-800 shrink-0"
      />
    </a>
  );

  return (
    <div className="absolute inset-0 xl:static z-50 xl:z-auto w-full xl:w-xs shrink-0 bg-white xl:border-l border-gray-200 flex flex-col h-svh overflow-hidden">
      <CreateGroupModal open={groupModalOpen} onClose={() => setGroupModalOpen(false)} />

      {/* Header khớp chiều cao 64px với ChatContent header */}
      <Flex
        align="center"
        justify="space-between"
        className="h-64 px-14! border-b border-gray-200 shrink-0 relative"
      >
        {archiveTab ? (
          <button
            type="button"
            onClick={() => setArchiveTab(null)}
            className="w-32 h-32 rounded-md flex items-center justify-center text-gray-600 hover:text-gray-900 hover:bg-gray-100 cursor-pointer transition-colors"
            title="Quay lại"
          >
            <ArrowLeft size={17} strokeWidth={1.9} />
          </button>
        ) : (
          <div className="w-32" />
        )}

        <Typography.Text className="font-semibold! text-[16px]! text-gray-800! truncate!">
          {archiveTab ? 'Kho lưu trữ' : isGroup ? 'Thông tin nhóm' : 'Thông tin hội thoại'}
        </Typography.Text>

        <button
          type="button"
          onClick={() => setInfoOpen(false)}
          className="w-32 h-32 rounded-md flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-gray-100 cursor-pointer transition-colors"
          title="Đóng"
        >
          <X size={17} strokeWidth={1.9} />
        </button>
      </Flex>

      {/* Chế độ xem toàn bộ Kho lưu trữ (Ảnh/Video & File) */}
      {archiveTab ? (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex border-b border-gray-200 shrink-0 px-12">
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
                    : 'border-transparent text-gray-500 hover:text-gray-800'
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
                  <div className="w-130 max-w-[65%] mb-12!">
                    <Image src="/empty.svg" preview={false} alt="Chưa có ảnh/video" />
                  </div>
                  <Typography.Text className="text-gray-500! text-[13px]!">
                    Chưa có ảnh/video nào được chia sẻ
                  </Typography.Text>
                </Flex>
              )
            ) : fileItems.length > 0 ? (
              <div className="flex flex-col gap-4">{fileItems.map(renderFileRow)}</div>
            ) : (
              <Flex vertical align="center" justify="center" className="py-48! text-center!">
                <div className="w-130 max-w-[65%] mb-12!">
                  <Image src="/empty.svg" preview={false} alt="Chưa có file" />
                </div>
                <Typography.Text className="text-gray-500! text-[13px]!">
                  Chưa có file nào được chia sẻ
                </Typography.Text>
              </Flex>
            )}
          </div>
        </div>
      ) : (
        /* Chế độ Thông tin hội thoại chính giống Zalo */
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {/* 1. Avatar + Tên + Thao tác nhanh */}
          <div className="flex flex-col items-center px-16 py-20">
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

            <Typography.Text className="font-semibold! text-[17px]! text-gray-900! mt-12! text-center! max-w-full! truncate!">
              {displayName}
            </Typography.Text>

            <Typography.Text className="text-gray-500! text-[12px]! mt-2!">
              {isGroup
                ? `${selectedConversation.participants?.length || 0} thành viên`
                : friend?.username
                  ? `@${friend.username}`
                  : ''}
            </Typography.Text>

            {/* Các nút thao tác nhanh (chỉ gồm tính năng thật đang có) */}
            <div className="flex items-start justify-center gap-20 mt-18">
              <button
                type="button"
                onClick={() =>
                  void toggleConversationMute(selectedConversation._id, !isMuted)
                }
                className="flex flex-col items-center gap-6 group cursor-pointer"
              >
                <div
                  className={`w-38 h-38 rounded-full flex items-center justify-center transition-colors ${
                    isMuted
                      ? 'bg-primary/12 text-primary group-hover:bg-primary/18'
                      : 'bg-gray-100 group-hover:bg-gray-200/80 text-gray-700'
                  }`}
                >
                  {isMuted ? (
                    <BellOff size={17} strokeWidth={1.8} />
                  ) : (
                    <Bell size={17} strokeWidth={1.8} />
                  )}
                </div>
                <span className="text-[12px] text-gray-600 text-center leading-tight max-w-72">
                  {isMuted ? 'Bật thông báo' : 'Tắt thông báo'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="flex flex-col items-center gap-6 group cursor-pointer"
              >
                <div className="w-38 h-38 rounded-full bg-gray-100 group-hover:bg-gray-200/80 text-gray-700 flex items-center justify-center transition-colors">
                  <Search size={17} strokeWidth={1.8} />
                </div>
                <span className="text-[12px] text-gray-600 text-center leading-tight max-w-72">
                  Tìm tin nhắn
                </span>
              </button>

              {!isGroup && (
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(true)}
                  className="flex flex-col items-center gap-6 group cursor-pointer"
                >
                  <div className="w-38 h-38 rounded-full bg-gray-100 group-hover:bg-gray-200/80 text-gray-700 flex items-center justify-center transition-colors">
                    <UsersRoundPlusIcon size={17} strokeWidth={1.8} />
                  </div>
                  <span className="text-[12px] text-gray-600 text-center leading-tight max-w-76">
                    Tạo nhóm trò chuyện
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="h-6 bg-gray-100" />

          {/* 2. Nhóm chung (chat 1-1) hoặc Danh sách thành viên (chat nhóm) */}
          {isGroup ? (
            <div className="px-16 py-12">
              <button
                type="button"
                onClick={() => setMembersExpanded((prev) => !prev)}
                className="w-full flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-10">
                  <Users size={16} strokeWidth={1.8} className="text-gray-600" />
                  <span className="text-[14px] font-medium text-gray-800">
                    Thành viên nhóm ({selectedConversation.participants?.length || 0})
                  </span>
                </div>
                {membersExpanded ? (
                  <ChevronDown size={15} strokeWidth={2} className="text-gray-400" />
                ) : (
                  <ChevronRight size={15} strokeWidth={2} className="text-gray-400" />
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
                        <div className="text-[13px] font-medium text-gray-800 truncate">
                          {member.displayName || member.username}
                          {String(member._id) === String(user?._id) && (
                            <span className="text-gray-400 font-normal"> (Bạn)</span>
                          )}
                        </div>
                        <div className="text-[11px] text-gray-400 truncate">@{member.username}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="px-16 py-12">
              <button
                type="button"
                onClick={() => commonGroups.length > 0 && setCommonGroupsExpanded((prev) => !prev)}
                className={`w-full flex items-center justify-between ${
                  commonGroups.length > 0 ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                <div className="flex items-center gap-10">
                  <Users size={16} strokeWidth={1.8} className="text-gray-600" />
                  <span className="text-[14px] text-gray-700">
                    {commonGroups.length} nhóm chung
                  </span>
                </div>
                {commonGroups.length > 0 &&
                  (commonGroupsExpanded ? (
                    <ChevronDown size={15} strokeWidth={2} className="text-gray-400" />
                  ) : (
                    <ChevronRight size={15} strokeWidth={2} className="text-gray-400" />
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
                      className="flex items-center gap-10 p-6 rounded-lg hover:bg-gray-50 cursor-pointer transition-colors"
                    >
                      <Avatar
                        name={group.group?.name}
                        size="34"
                        round={true}
                        maxInitials={2}
                        color="var(--color-primary)"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium text-gray-800 truncate">
                          {group.group?.name}
                        </div>
                        <div className="text-[11px] text-gray-400">
                          {group.participants.length} thành viên
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="h-6 bg-gray-100" />

          {/* 3. Ảnh/Video */}
          <div className="px-16 py-14">
            <button
              type="button"
              onClick={() => setMediaExpanded((prev) => !prev)}
              className="w-full flex items-center justify-between cursor-pointer mb-10"
            >
              <span className="text-[14px] font-semibold text-gray-800">
                Ảnh/Video {mediaItems.length > 0 ? `(${mediaItems.length})` : ''}
              </span>
              {mediaExpanded ? (
                <ChevronDown size={15} strokeWidth={2} className="text-gray-400" />
              ) : (
                <ChevronRight size={15} strokeWidth={2} className="text-gray-400" />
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
                    className="w-full mt-12 py-8 rounded-md bg-gray-100 hover:bg-gray-200/80 text-gray-800 text-[13px] font-medium transition-colors cursor-pointer"
                  >
                    Xem tất cả
                  </button>
                </>
              ) : (
                <Typography.Text className="text-gray-400! text-[13px]! block! text-center! py-12!">
                  Chưa có Ảnh/Video được chia sẻ trong hội thoại này
                </Typography.Text>
              ))}
          </div>

          <div className="h-6 bg-gray-100" />

          {/* 4. File */}
          <div className="px-16 py-14">
            <button
              type="button"
              onClick={() => setFileExpanded((prev) => !prev)}
              className="w-full flex items-center justify-between cursor-pointer mb-8"
            >
              <span className="text-[14px] font-semibold text-gray-800">
                File {fileItems.length > 0 ? `(${fileItems.length})` : ''}
              </span>
              {fileExpanded ? (
                <ChevronDown size={15} strokeWidth={2} className="text-gray-400" />
              ) : (
                <ChevronRight size={15} strokeWidth={2} className="text-gray-400" />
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
                    className="w-full mt-10 py-8 rounded-md bg-gray-100 hover:bg-gray-200/80 text-gray-800 text-[13px] font-medium transition-colors cursor-pointer"
                  >
                    Xem tất cả
                  </button>
                </>
              ) : (
                <Typography.Text className="text-gray-400! text-[13px]! block! text-center! py-12!">
                  Chưa có File được chia sẻ trong hội thoại này
                </Typography.Text>
              ))}
          </div>

          <div className="h-6 bg-gray-100" />

          {/* 5. Xóa bạn & Xóa lịch sử trò chuyện */}
          <div className="px-10 py-10 flex flex-col gap-2">
            {!isGroup && friend?._id && (
              isFriend ? (
                <button
                  type="button"
                  onClick={confirmRemoveFriend}
                  className="w-full flex items-center gap-10 px-10 py-10 rounded-lg text-error hover:bg-error/6 transition-colors cursor-pointer text-[14px] font-medium"
                >
                  <UserRoundMinus size={16} strokeWidth={1.8} />
                  <span>Xóa bạn</span>
                </button>
              ) : hasSentRequest ? (
                <div className="w-full flex items-center gap-10 px-10 py-10 rounded-lg text-gray-400 text-[14px] font-medium">
                  <UserRoundPlus size={16} strokeWidth={1.8} />
                  <span>Đã gửi lời mời kết bạn</span>
                </div>
              ) : !hasReceivedRequest ? (
                <button
                  type="button"
                  disabled={actionLoadingId === friend._id}
                  onClick={() => sendRequest(friend._id)}
                  className="w-full flex items-center gap-10 px-10 py-10 rounded-lg text-primary hover:bg-primary/8 transition-colors cursor-pointer disabled:opacity-50 text-[14px] font-medium"
                >
                  <UserRoundPlus size={16} strokeWidth={1.8} />
                  <span>{actionLoadingId === friend._id ? 'Đang gửi lời mời...' : 'Kết bạn'}</span>
                </button>
              ) : null
            )}

            <button
              type="button"
              onClick={confirmDeleteConversation}
              className="w-full flex items-center gap-10 px-10 py-10 rounded-lg text-error hover:bg-error/6 transition-colors cursor-pointer text-[14px] font-medium"
            >
              <Trash2 size={16} strokeWidth={1.8} />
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
