import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import Avatar from 'react-avatar';
import { Dropdown, Image, Tooltip } from 'antd';
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  Cloud,
  Copy,
  ImagePlus,
  Images,
  KeyRound,
  LogOut,
  MessageCircle,
  Newspaper,
  Pencil,
  Play,
  Search,
  Settings,
  SquarePen,
  Trash2,
  UserCheck,
  UserRound,
  UserRoundMinus,
  UserRoundPlus,
  UserRoundX,
} from 'lucide-react';
import { toast } from 'sonner';
import useAuthenticationStore from '@/stores/authentication.store';
import useChatStore from '@/stores/chat.store';
import useFriendStore from '@/stores/friend.store';
import usePostStore from '@/stores/post.store';
import UserService, { type UserProfileDetail } from '@/services/user.service';
import PostService from '@/services/post.service';
import { getVideoPosterUrl, getVideoPreviewSrc } from '@/helpers/media.utils';
import SidebarSearch from '@/components/ui/sidebar-search.component';
import { ChangePasswordModal, EditProfileModal } from '@/components/ui/profile-modal.component';
import { E2EEBackupModal, E2EERestoreModal } from '@/components/ui/e2ee-backup-modal.component';
import NotificationSettingsModal from '@/components/ui/notification-settings-modal.component';
import AvatarCropModal from '@/components/ui/avatar-crop-modal.component';
import CoverCropModal from '@/components/ui/cover-crop-modal.component';
import ConfirmModal from '@/components/ui/confirm-modal.component';
import CreatePostModal from '@/components/ui/create-post-modal.component';
import PostCard, { PostCardSkeleton } from '@/components/ui/post-card.component';
import PostDetailView from '@/components/ui/post-detail-view.component';
import { CustomVideoPlayer } from '@/components/ui/media-message.component';
import type { PostItem, PostMediaItem } from '@/interfaces/post.interface';

type ProfileTab = 'posts' | 'media' | 'about' | 'settings';

const DEFAULT_COVER_URL = '/default-cover.jpg';

const formatJoinDate = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `Tháng ${d.getMonth() + 1}, ${d.getFullYear()}`;
};

const renderTabIcon = (key: ProfileTab, className: string) => {
  if (key === 'media') return <Images size={18} strokeWidth={1.65} className={className} />;
  if (key === 'about') return <UserRound size={18} strokeWidth={1.65} className={className} />;
  if (key === 'settings') return <Settings size={18} strokeWidth={1.65} className={className} />;
  return <Newspaper size={18} strokeWidth={1.65} className={className} />;
};

const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { userId: paramUserId } = useParams<{ userId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedPostId = searchParams.get('post');

  const currentUser = useAuthenticationStore((store) => store.user);
  const authLoading = useAuthenticationStore((store) => store.loading);
  const signout = useAuthenticationStore((store) => store.signout);
  const updateAvatar = useAuthenticationStore((store) => store.updateAvatar);
  const deleteAvatar = useAuthenticationStore((store) => store.deleteAvatar);
  const updateCover = useAuthenticationStore((store) => store.updateCover);
  const deleteCover = useAuthenticationStore((store) => store.deleteCover);
  const e2eeStatus = useAuthenticationStore((store) => store.e2eeStatus);
  const hasE2eeBackup = useAuthenticationStore((store) => store.hasE2eeBackup);

  const openOrCreateDirectConversation = useChatStore((s) => s.openOrCreateDirectConversation);

  const sendRequest = useFriendStore((s) => s.sendRequest);
  const removeFriend = useFriendStore((s) => s.removeFriend);
  const cancelRequest = useFriendStore((s) => s.cancelRequest);
  const acceptRequest = useFriendStore((s) => s.acceptRequest);
  const declineRequest = useFriendStore((s) => s.declineRequest);
  const friendActionLoadingId = useFriendStore((s) => s.actionLoadingId);

  const profilePosts = usePostStore((s) => s.profilePosts);
  const profilePostsLoading = usePostStore((s) => s.profileLoading);
  const profilePostsLoadingMore = usePostStore((s) => s.profileLoadingMore);
  const profilePostsHasMore = usePostStore((s) => s.profileHasMore);
  const fetchProfilePosts = usePostStore((s) => s.fetchProfilePosts);
  const loadMoreProfilePosts = usePostStore((s) => s.loadMoreProfilePosts);
  const clearDetailPost = usePostStore((s) => s.clearDetailPost);

  const targetUserId = paramUserId || currentUser?._id || '';
  const isSelf = !paramUserId || String(paramUserId) === String(currentUser?._id);

  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [profile, setProfile] = useState<UserProfileDetail | null>(null);
  const [profileLoading, setProfileLoading] = useState<boolean>(true);
  const [profileError, setProfileError] = useState<boolean>(false);

  const [mediaPosts, setMediaPosts] = useState<PostItem[]>([]);
  const [mediaLoading, setMediaLoading] = useState<boolean>(false);
  const [mediaLoadedFor, setMediaLoadedFor] = useState<string | null>(null);

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [e2eeModalOpen, setE2eeModalOpen] = useState(false);
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);

  const [rawAvatarFile, setRawAvatarFile] = useState<File | null>(null);
  const [avatarCropOpen, setAvatarCropOpen] = useState(false);
  const [rawCoverFile, setRawCoverFile] = useState<File | null>(null);
  const [coverCropOpen, setCoverCropOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<'avatar' | 'cover' | 'unfriend' | null>(null);

  const [postModalOpen, setPostModalOpen] = useState(false);
  const [postModalPickMedia, setPostModalPickMedia] = useState(false);
  const [editingPost, setEditingPost] = useState<PostItem | null>(null);

  const [galleryPreviewOpen, setGalleryPreviewOpen] = useState(false);
  const [galleryPreviewIndex, setGalleryPreviewIndex] = useState(0);
  const [singleImagePreviewUrl, setSingleImagePreviewUrl] = useState<string | null>(null);
  const [activeVideoUrl, setActiveVideoUrl] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const savedScrollTopRef = useRef<number>(0);

  const loadProfile = useCallback(
    async (silent = false) => {
      if (!targetUserId) return;
      if (!silent) {
        setProfileLoading(true);
        setProfileError(false);
      }
      try {
        const data = await UserService.getUserProfile(targetUserId);
        setProfile(data);
        setProfileError(false);
      } catch {
        if (!silent) {
          setProfile(null);
          setProfileError(true);
        }
      } finally {
        setProfileLoading(false);
      }
    },
    [targetUserId],
  );

  // Nạp hồ sơ và bài viết khi chuyển người dùng
  useEffect(() => {
    if (!targetUserId) return;
    setActiveTab('posts');
    setMediaLoadedFor(null);
    setMediaPosts([]);
    savedScrollTopRef.current = 0;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    void loadProfile(false);
    void fetchProfilePosts(targetUserId);
  }, [targetUserId, loadProfile, fetchProfilePosts]);

  // Nếu là hồ sơ của chính mình, đồng bộ tức thì tên/avatar/cover/bio/phone từ auth store
  useEffect(() => {
    if (!isSelf || !currentUser) return;
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            displayName: currentUser.displayName,
            username: currentUser.username,
            avatarUrl: currentUser.avatarUrl,
            coverUrl: currentUser.coverUrl,
            bio: currentUser.bio || '',
            phone: currentUser.phone,
            email: currentUser.email,
          }
        : prev,
    );
  }, [isSelf, currentUser]);

  // Nạp thư viện ảnh/video khi mở tab Ảnh & Video
  useEffect(() => {
    if (activeTab !== 'media' || !targetUserId || mediaLoadedFor === targetUserId) return;
    let cancelled = false;
    setMediaLoading(true);
    PostService.getFeed({ authorId: targetUserId, mediaOnly: true, limit: 30 })
      .then((res) => {
        if (cancelled) return;
        setMediaPosts(res.posts);
        setMediaLoadedFor(targetUserId);
      })
      .catch(() => {
        if (!cancelled) setMediaPosts([]);
      })
      .finally(() => {
        if (!cancelled) setMediaLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, targetUserId, mediaLoadedFor]);

  // Giữ đúng vị trí cuộn khi bấm xem bài viết rồi quay lại (kiểu Threads)
  useLayoutEffect(() => {
    if (!selectedPostId && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = savedScrollTopRef.current;
    }
  }, [selectedPostId]);

  const galleryMedia = useMemo<PostMediaItem[]>(() => {
    const items: PostMediaItem[] = [];
    for (const post of mediaPosts) {
      for (const m of post.media) {
        items.push(m);
      }
    }
    return items;
  }, [mediaPosts]);

  const galleryImages = useMemo(
    () => galleryMedia.filter((m) => m.type === 'image'),
    [galleryMedia],
  );

  const tabs = useMemo<Array<{ key: ProfileTab; label: string }>>(() => {
    const base: Array<{ key: ProfileTab; label: string }> = [
      { key: 'posts', label: 'Bài viết' },
      { key: 'media', label: 'Ảnh & Video' },
      { key: 'about', label: 'Giới thiệu' },
    ];
    if (isSelf) {
      base.push({ key: 'settings', label: 'Cài đặt' });
    }
    return base;
  }, [isSelf]);

  const handleSelectTab = (next: ProfileTab) => {
    setActiveTab(next);
    if (selectedPostId) {
      clearDetailPost();
      setSearchParams({}, { replace: true });
    }
  };

  const handleOpenPostDetail = (post: PostItem) => {
    if (scrollContainerRef.current) {
      savedScrollTopRef.current = scrollContainerRef.current.scrollTop;
    }
    setSearchParams({ post: post._id });
  };

  const handleBackFromPost = () => {
    clearDetailPost();
    setSearchParams({});
  };

  const handlePickAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRawAvatarFile(file);
    setAvatarCropOpen(true);
  };

  const handleAvatarCropped = async (croppedFile: File, previewUrl: string) => {
    URL.revokeObjectURL(previewUrl);
    setAvatarCropOpen(false);
    setRawAvatarFile(null);
    await updateAvatar(croppedFile);
  };

  const handlePickCover = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRawCoverFile(file);
    setCoverCropOpen(true);
  };

  const handleCoverCropped = async (croppedFile: File, previewUrl: string) => {
    URL.revokeObjectURL(previewUrl);
    setCoverCropOpen(false);
    setRawCoverFile(null);
    await updateCover(croppedFile);
  };

  const handleOpenCreatePost = (pickMedia = false) => {
    setEditingPost(null);
    setPostModalPickMedia(pickMedia);
    setPostModalOpen(true);
  };

  const handleEditPost = (post: PostItem) => {
    setEditingPost(post);
    setPostModalPickMedia(false);
    setPostModalOpen(true);
  };

  const handleClosePostModal = () => {
    setPostModalOpen(false);
    setPostModalPickMedia(false);
    setEditingPost(null);
    if (isSelf) {
      setMediaLoadedFor(null);
      void loadProfile(true);
    }
  };

  const handleCopy = async (field: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      toast.success(`Đã sao chép ${label}`);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 1600);
    } catch {
      toast.error('Không thể sao chép');
    }
  };

  const handleStartDirectChat = async () => {
    if (!profile?._id) return;
    await openOrCreateDirectConversation(profile._id);
    navigate('/chat');
  };

  const handleSendFriendRequest = async () => {
    if (!profile?._id) return;
    const ok = await sendRequest(profile._id);
    if (ok) void loadProfile(true);
  };

  const handleCancelFriendRequest = async () => {
    if (!profile?.friendRequestId) return;
    await cancelRequest(profile.friendRequestId);
    void loadProfile(true);
  };

  const handleAcceptFriendRequest = async () => {
    if (!profile?.friendRequestId) return;
    await acceptRequest(profile.friendRequestId);
    void loadProfile(true);
    void fetchProfilePosts(targetUserId, { silent: true });
  };

  const handleDeclineFriendRequest = async () => {
    if (!profile?.friendRequestId) return;
    await declineRequest(profile.friendRequestId);
    void loadProfile(true);
  };

  const displayName =
    profile?.displayName ||
    (isSelf ? currentUser?.displayName || currentUser?.username : '') ||
    'Người dùng';
  const avatarUrl = isSelf ? currentUser?.avatarUrl : profile?.avatarUrl;
  const coverUrl = isSelf ? currentUser?.coverUrl : profile?.coverUrl;
  const coverSrc = coverUrl || DEFAULT_COVER_URL;
  const isFriendActionBusy = Boolean(
    friendActionLoadingId &&
      (friendActionLoadingId === profile?._id ||
        friendActionLoadingId === profile?.friendRequestId),
  );

  const settingsItems = [
    {
      key: 'edit-profile',
      icon: <Pencil size={17} strokeWidth={1.65} />,
      label: 'Chỉnh sửa hồ sơ',
      desc: 'Tên hiển thị, số điện thoại, giới thiệu',
      badge: null as string | null,
      onClick: () => setEditModalOpen(true),
    },
    {
      key: 'password',
      icon: <KeyRound size={17} strokeWidth={1.65} />,
      label: 'Đổi mật khẩu',
      desc: 'Cập nhật mật khẩu bảo vệ tài khoản',
      badge: null as string | null,
      onClick: () => setPasswordModalOpen(true),
    },
    {
      key: 'e2ee',
      icon: <Cloud size={17} strokeWidth={1.65} />,
      label: 'Sao lưu tin nhắn',
      desc:
        e2eeStatus === 'needs_restore'
          ? 'Cần nhập mã PIN để khôi phục tin nhắn cũ'
          : hasE2eeBackup
            ? 'Đã bật sao lưu khóa bằng mã PIN'
            : 'Chưa bật — bảo vệ lịch sử chat khi đổi máy',
      badge: e2eeStatus === 'needs_restore' ? 'Khôi phục' : null,
      onClick: () => setE2eeModalOpen(true),
    },
    {
      key: 'notifications',
      icon: <Bell size={17} strokeWidth={1.65} />,
      label: 'Thông báo',
      desc: 'Thông báo đẩy, âm thanh và xem trước tin nhắn',
      badge: null as string | null,
      onClick: () => setNotificationModalOpen(true),
    },
  ];

  return (
    <div className="w-full h-full flex flex-col md:flex-row bg-white overflow-hidden">
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={handlePickAvatar}
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handlePickCover}
      />

      {/* Cột trái 300px trên Desktop đồng bộ tuyệt đối với Đoạn chat / Bạn bè / Bảng tin */}
      <div className="hidden md:flex flex-col w-300 shrink-0 h-full border-r border-[#E5E7EB] bg-white overflow-hidden">
        <SidebarSearch>
          <div className="flex flex-col gap-4 py-10 px-10 flex-1 overflow-y-auto custom-scrollbar">
            {tabs.map((tab) => {
              const active = activeTab === tab.key && !selectedPostId;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => handleSelectTab(tab.key)}
                  className={`cursor-pointer py-10 px-12 rounded-lg whitespace-nowrap text-[14px] text-left shrink-0 flex items-center gap-10 transition-colors ${
                    active
                      ? 'bg-primary/12 text-primary font-medium'
                      : 'text-[#18202A] font-[450] hover:bg-gray-100/75'
                  }`}
                >
                  {renderTabIcon(
                    tab.key,
                    active ? 'text-primary shrink-0' : 'text-[#4B5563] shrink-0',
                  )}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </SidebarSearch>
      </div>

      {/* Cột nội dung chính bên phải */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-white overflow-hidden">
        {/* Header: Mobile nền primary; Desktop nền trắng 64px khớp cột trái */}
        <div className="h-56 md:h-64 px-14 md:px-24 bg-primary md:bg-white border-b border-primary md:border-[#E5E7EB] flex items-center justify-between shrink-0 select-none">
          {/* Mobile Header */}
          {selectedPostId ? (
            <div className="flex md:hidden items-center gap-8 min-w-0">
              <button
                type="button"
                onClick={handleBackFromPost}
                aria-label="Quay lại"
                className="w-34 h-34 -ml-6 rounded-lg flex items-center justify-center text-white hover:bg-white/15 cursor-pointer transition-colors shrink-0"
              >
                <ArrowLeft size={20} strokeWidth={1.7} />
              </button>
              <span className="text-[16px] font-[520] text-white truncate">Bài viết</span>
            </div>
          ) : !isSelf ? (
            <div className="flex md:hidden items-center gap-8 min-w-0">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Quay lại"
                className="w-34 h-34 -ml-6 rounded-lg flex items-center justify-center text-white hover:bg-white/15 cursor-pointer transition-colors shrink-0"
              >
                <ArrowLeft size={20} strokeWidth={1.7} />
              </button>
              <span className="text-[16px] font-[520] text-white truncate">{displayName}</span>
            </div>
          ) : (
            <div className="flex md:hidden items-center min-w-0 overflow-hidden">
              <img
                src="/logo-text-white.svg"
                alt="Vietalk"
                draggable={false}
                className="h-54 w-auto -ml-10 object-contain select-none"
              />
            </div>
          )}

          {/* Desktop Header */}
          {selectedPostId ? (
            <div className="hidden md:flex items-center gap-10 min-w-0">
              <button
                type="button"
                onClick={handleBackFromPost}
                aria-label="Quay lại trang cá nhân"
                className="w-34 h-34 -ml-6 rounded-lg flex items-center justify-center text-[#374151] hover:bg-[#F3F4F6] hover:text-[#18202A] cursor-pointer transition-colors shrink-0"
              >
                <ArrowLeft size={19} strokeWidth={1.75} />
              </button>
              <h1 className="text-[16px] font-[520] text-[#18202A] leading-snug m-0 truncate">
                Bài viết
              </h1>
            </div>
          ) : !isSelf ? (
            <div className="hidden md:flex items-center gap-10 min-w-0">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Quay lại"
                className="w-34 h-34 -ml-6 rounded-lg flex items-center justify-center text-[#374151] hover:bg-[#F3F4F6] hover:text-[#18202A] cursor-pointer transition-colors shrink-0"
              >
                <ArrowLeft size={19} strokeWidth={1.75} />
              </button>
              <div className="min-w-0">
                <h1 className="text-[15.5px] font-[520] text-[#18202A] leading-tight m-0 truncate">
                  {displayName}
                </h1>
                {profile && (
                  <div className="text-[12px] font-[450] text-[#5C6672] leading-tight mt-2">
                    {profile.postCount} bài viết
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-10 min-w-0">
              <UserRound size={18} strokeWidth={1.65} className="text-[#374151] shrink-0" />
              <h1 className="text-[16px] font-[520] text-[#18202A] leading-snug m-0 truncate">
                Trang cá nhân
              </h1>
            </div>
          )}

          {/* Nút hành động góc phải header */}
          {!selectedPostId && (
            <div className="flex items-center gap-6">
              {isSelf && (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('/search')}
                    aria-label="Tìm kiếm"
                    title="Tìm kiếm"
                    className="flex md:hidden w-36 h-36 rounded-lg items-center justify-center text-white hover:bg-white/15 cursor-pointer transition-colors"
                  >
                    <Search size={19.5} strokeWidth={1.65} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenCreatePost(false)}
                    className="hidden md:inline-flex items-center gap-6 h-34 px-12 rounded-lg bg-primary hover:bg-primary/90 text-white text-[13px] font-medium cursor-pointer transition-colors"
                  >
                    <SquarePen size={14.5} strokeWidth={1.85} />
                    <span>Đăng bài</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Chế độ xem chi tiết 1 bài viết riêng (từ Trang cá nhân) */}
        {selectedPostId && (
          <div className="flex-1 min-h-0 flex justify-center overflow-hidden">
            <div className="w-full max-w-680 h-full md:border-x md:border-[#E5E7EB] flex flex-col overflow-hidden">
              <PostDetailView
                postId={selectedPostId}
                onBack={handleBackFromPost}
                onEdit={handleEditPost}
              />
            </div>
          </div>
        )}

        {/* Nội dung chính Trang cá nhân — giữ nguyên trong DOM khi mở chi tiết bài viết để không mất vị trí cuộn */}
        <div
          ref={scrollContainerRef}
          onScroll={(e) => {
            if (!selectedPostId) {
              savedScrollTopRef.current = e.currentTarget.scrollTop;
            }
          }}
          className={
            selectedPostId ? 'hidden' : 'flex-1 min-h-0 overflow-y-auto custom-scrollbar'
          }
        >
          <div className="w-full max-w-680 mx-auto min-h-full md:border-x md:border-[#E5E7EB] flex flex-col">
            {profileLoading && !profile ? (
              /* Skeleton tải trang cá nhân */
              <div className="animate-pulse">
                <div className="w-full aspect-1200/456 bg-[#E5E7EB]" />
                <div className="px-16 md:px-20 pb-16 border-b border-[#E5E7EB]">
                  <div className="flex items-end justify-between">
                    <div className="w-92 h-92 md:w-108 md:h-108 -mt-46 md:-mt-54 rounded-full border-4 border-white bg-[#D8DEE6]" />
                    <div className="w-116 h-34 rounded-lg bg-[#EEF2F6] mt-12" />
                  </div>
                  <div className="w-176 h-20 rounded-full bg-[#E5E7EB] mt-14" />
                  <div className="w-104 h-12 rounded-full bg-[#EEF2F6] mt-8" />
                  <div className="w-[75%] h-12 rounded-full bg-[#EEF2F6] mt-12" />
                </div>
                <PostCardSkeleton />
              </div>
            ) : profileError || !profile ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-20 py-48 select-none">
                <div className="text-[16px] font-medium text-[#18202A]">
                  Không tìm thấy trang cá nhân
                </div>
                <p className="text-[13.5px] font-[450] text-[#4B5563] mt-6 mb-16 max-w-340">
                  Tài khoản này không tồn tại hoặc đường dẫn không hợp lệ.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/feed')}
                  className="h-36 px-16 rounded-lg border border-[#D8DEE6] bg-white hover:bg-[#F3F4F6] text-[13.5px] font-medium text-[#18202A] cursor-pointer transition-colors"
                >
                  Về Bảng tin
                </button>
              </div>
            ) : (
              <>
                {/* Khối đầu Trang cá nhân: Ảnh bìa + Avatar + Tên + Tiểu sử + Nút thao tác */}
                <section className="border-b border-[#E5E7EB]">
                  {/* Ảnh bìa chuẩn tỉ lệ 1200x456 */}
                  <div className="relative w-full aspect-1200/456 bg-[#E5E7EB] overflow-hidden group/cover">
                    <img
                      src={coverSrc}
                      alt="Ảnh bìa"
                      onClick={() => {
                        if (coverUrl) setSingleImagePreviewUrl(coverUrl);
                      }}
                      className={`w-full h-full object-cover select-none ${
                        coverUrl ? 'cursor-pointer' : ''
                      }`}
                    />
                    {isSelf && (
                      <div className="absolute right-12 bottom-12 flex items-center gap-6 opacity-100 md:opacity-0 md:group-hover/cover:opacity-100 md:focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          disabled={authLoading}
                          onClick={() => coverInputRef.current?.click()}
                          className="h-30 px-11 rounded-lg bg-black/55 hover:bg-black/75 text-white text-[12.5px] font-medium inline-flex items-center gap-6 cursor-pointer transition-colors backdrop-blur-[2px]"
                        >
                          <Camera size={14} strokeWidth={1.9} />
                          <span>Đổi ảnh bìa</span>
                        </button>
                        {coverUrl && (
                          <Tooltip title="Xóa ảnh bìa">
                            <button
                              type="button"
                              disabled={authLoading}
                              onClick={() => setDeleteTarget('cover')}
                              aria-label="Xóa ảnh bìa"
                              className="w-30 h-30 rounded-lg bg-black/55 hover:bg-[#C83232] text-white inline-flex items-center justify-center cursor-pointer transition-colors backdrop-blur-[2px]"
                            >
                              <Trash2 size={14} strokeWidth={1.9} />
                            </button>
                          </Tooltip>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Hàng Avatar nổi trên ảnh bìa + Nút hành động phải */}
                  <div className="px-16 md:px-20 pb-16">
                    <div className="flex items-end justify-between gap-12">
                      {/* Avatar */}
                      {(() => {
                        const avatarBlock = (
                          <div className="relative -mt-46 md:-mt-54 shrink-0">
                            <div
                              onClick={() => {
                                if (isSelf) {
                                  if (!avatarUrl && !authLoading) {
                                    avatarInputRef.current?.click();
                                  }
                                } else if (avatarUrl) {
                                  setSingleImagePreviewUrl(avatarUrl);
                                }
                              }}
                              className={`w-92 h-92 md:w-108 md:h-108 rounded-full border-4 border-white bg-[#E2E8F0] overflow-hidden relative group ${
                                isSelf || avatarUrl ? 'cursor-pointer' : ''
                              }`}
                            >
                              {avatarUrl ? (
                                <img
                                  src={avatarUrl}
                                  alt={displayName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[#475569]">
                                  <svg
                                    width="46"
                                    height="46"
                                    viewBox="0 0 24 24"
                                    fill="currentColor"
                                    aria-hidden="true"
                                  >
                                    <path d="M12 12a4.25 4.25 0 1 0 0-8.5 4.25 4.25 0 0 0 0 8.5Zm0 2c-3.17 0-7.5 1.59-7.5 4.75 0 .69.56 1.25 1.25 1.25h12.5c.69 0 1.25-.56 1.25-1.25C19.5 15.59 15.17 14 12 14Z" />
                                  </svg>
                                </div>
                              )}
                              {isSelf && (
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                                  <Camera
                                    size={20}
                                    className="text-white opacity-0 group-hover:opacity-100 transition-opacity"
                                  />
                                </div>
                              )}
                            </div>

                            {isSelf && (
                              <button
                                type="button"
                                disabled={authLoading}
                                onClick={
                                  avatarUrl
                                    ? undefined
                                    : () => avatarInputRef.current?.click()
                                }
                                aria-label="Tùy chọn ảnh đại diện"
                                className="absolute bottom-2 right-2 w-28 h-28 rounded-full bg-white border border-[#D8DEE6] text-[#374151] hover:bg-[#F3F4F6] flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <Camera size={14} strokeWidth={1.9} />
                              </button>
                            )}
                          </div>
                        );

                        if (!isSelf || !avatarUrl) return avatarBlock;

                        return (
                          <Dropdown
                            trigger={['click']}
                            disabled={authLoading}
                            menu={{
                              items: [
                                {
                                  key: 'view',
                                  icon: (
                                    <Images size={16} strokeWidth={1.9} className="text-[#374151]" />
                                  ),
                                  label: 'Xem ảnh đại diện',
                                  onClick: () => setSingleImagePreviewUrl(avatarUrl),
                                },
                                {
                                  key: 'change',
                                  icon: (
                                    <Camera size={16} strokeWidth={1.9} className="text-[#374151]" />
                                  ),
                                  label: 'Đổi ảnh đại diện',
                                  onClick: () => avatarInputRef.current?.click(),
                                },
                                { type: 'divider' },
                                {
                                  key: 'delete',
                                  icon: <Trash2 size={16} strokeWidth={1.9} />,
                                  label: 'Xóa ảnh đại diện',
                                  danger: true,
                                  onClick: () => setDeleteTarget('avatar'),
                                },
                              ],
                            }}
                          >
                            {avatarBlock}
                          </Dropdown>
                        );
                      })()}

                      {/* Cụm nút hành động bên phải */}
                      <div className="flex items-center gap-8 pt-10 flex-wrap justify-end">
                        {isSelf ? (
                          <button
                            type="button"
                            onClick={() => setEditModalOpen(true)}
                            className="h-34 px-14 rounded-lg border border-[#D8DEE6] bg-white hover:bg-[#F3F4F6] text-[13px] font-medium text-[#18202A] inline-flex items-center gap-6 cursor-pointer transition-colors"
                          >
                            <Pencil size={14} strokeWidth={1.8} className="text-[#374151]" />
                            <span>Chỉnh sửa hồ sơ</span>
                          </button>
                        ) : profile.friendStatus === 'friend' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleStartDirectChat()}
                              className="h-34 px-14 rounded-lg bg-primary hover:bg-primary/90 text-white text-[13px] font-medium inline-flex items-center gap-6 cursor-pointer transition-colors"
                            >
                              <MessageCircle size={15} strokeWidth={1.8} />
                              <span>Nhắn tin</span>
                            </button>
                            <Dropdown
                              trigger={['click']}
                              placement="bottomRight"
                              menu={{
                                items: [
                                  {
                                    key: 'unfriend',
                                    icon: <UserRoundMinus size={16} strokeWidth={1.9} />,
                                    label: 'Hủy kết bạn',
                                    danger: true,
                                    onClick: () => setDeleteTarget('unfriend'),
                                  },
                                ],
                              }}
                            >
                              <button
                                type="button"
                                disabled={isFriendActionBusy}
                                className="h-34 px-12 rounded-lg border border-[#D8DEE6] bg-white hover:bg-[#F3F4F6] text-[13px] font-medium text-[#18202A] inline-flex items-center gap-6 cursor-pointer transition-colors"
                              >
                                <UserCheck size={15} strokeWidth={1.8} className="text-primary" />
                                <span>Bạn bè</span>
                              </button>
                            </Dropdown>
                          </>
                        ) : profile.friendStatus === 'sent' ? (
                          <Dropdown
                            trigger={['click']}
                            placement="bottomRight"
                            menu={{
                              items: [
                                {
                                  key: 'cancel',
                                  icon: <UserRoundX size={16} strokeWidth={1.9} />,
                                  label: 'Hủy lời mời kết bạn',
                                  danger: true,
                                  onClick: () => void handleCancelFriendRequest(),
                                },
                              ],
                            }}
                          >
                            <button
                              type="button"
                              disabled={isFriendActionBusy}
                              className="h-34 px-14 rounded-lg border border-[#D8DEE6] bg-white hover:bg-[#F3F4F6] text-[13px] font-medium text-[#374151] inline-flex items-center gap-6 cursor-pointer transition-colors"
                            >
                              <span>Đã gửi lời mời</span>
                            </button>
                          </Dropdown>
                        ) : profile.friendStatus === 'received' ? (
                          <>
                            <button
                              type="button"
                              disabled={isFriendActionBusy}
                              onClick={() => void handleAcceptFriendRequest()}
                              className="h-34 px-14 rounded-lg bg-primary hover:bg-primary/90 text-white text-[13px] font-medium cursor-pointer transition-colors disabled:opacity-55"
                            >
                              Chấp nhận
                            </button>
                            <button
                              type="button"
                              disabled={isFriendActionBusy}
                              onClick={() => void handleDeclineFriendRequest()}
                              className="h-34 px-12 rounded-lg border border-[#D8DEE6] bg-white hover:bg-[#F3F4F6] text-[13px] font-medium text-[#374151] cursor-pointer transition-colors disabled:opacity-55"
                            >
                              Từ chối
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={isFriendActionBusy}
                            onClick={() => void handleSendFriendRequest()}
                            className="h-34 px-14 rounded-lg bg-primary hover:bg-primary/90 text-white text-[13px] font-medium inline-flex items-center gap-6 cursor-pointer transition-colors disabled:opacity-55"
                          >
                            <UserRoundPlus size={15} strokeWidth={1.8} />
                            <span>Kết bạn</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Tên, username, giới thiệu & thống kê */}
                    <div className="mt-12">
                      <h2 className="m-0 text-[19px] md:text-[21px] font-[550] text-[#18202A] leading-tight">
                        {displayName}
                      </h2>
                      <div className="text-[13.5px] font-[450] text-[#5C6672] mt-2">
                        @{profile.username}
                      </div>

                      {profile.bio && (
                        <p className="m-0 mt-10 text-[14px] font-normal text-[#18202A] leading-[1.55] whitespace-pre-wrap wrap-break-words">
                          {profile.bio}
                        </p>
                      )}

                      <div className="flex items-center flex-wrap gap-x-16 gap-y-6 mt-10 text-[13px] font-[450] text-[#4B5563]">
                        <span>
                          <strong className="font-medium text-[#18202A] tabular-nums">
                            {profile.friendCount}
                          </strong>{' '}
                          bạn bè
                        </span>
                        <span>
                          <strong className="font-medium text-[#18202A] tabular-nums">
                            {profile.postCount}
                          </strong>{' '}
                          bài viết
                        </span>
                        {profile.createdAt && (
                          <span className="inline-flex items-center gap-5 text-[#5C6672]">
                            <CalendarDays size={13.5} strokeWidth={1.7} />
                            <span>Tham gia {formatJoinDate(profile.createdAt)}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Thanh tab gạch chân gọn trên Mobile (Desktop đã có menu 300px bên trái) */}
                  <div className="flex md:hidden items-center border-t border-[#F1F5F9] overflow-x-auto scrollbar-hide">
                    {tabs.map((tab) => {
                      const active = activeTab === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => handleSelectTab(tab.key)}
                          className={`flex-1 min-w-fit px-12 h-42 text-[13.5px] whitespace-nowrap relative flex items-center justify-center cursor-pointer transition-colors ${
                            active
                              ? 'text-primary font-medium'
                              : 'text-[#4B5563] font-[450]'
                          }`}
                        >
                          <span>{tab.label}</span>
                          {active && (
                            <span className="absolute bottom-0 inset-x-12 h-2 rounded-full bg-primary" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* TAB 1: BÀI VIẾT */}
                {activeTab === 'posts' && (
                  <section className="flex-1 flex flex-col">
                    {isSelf && (
                      <div className="px-16 md:px-20 py-12 border-b border-[#E5E7EB] flex items-center gap-10 shrink-0">
                        <Avatar
                          name={displayName}
                          src={avatarUrl}
                          size="38"
                          round={true}
                          maxInitials={2}
                          color="var(--color-primary)"
                          className="shrink-0"
                        />
                        <button
                          type="button"
                          onClick={() => handleOpenCreatePost(false)}
                          className="flex-1 min-w-0 h-38 px-14 rounded-full bg-[#F3F5F8] hover:bg-[#E9EDF3] text-[#5C6672] text-[13.5px] font-[450] text-left truncate cursor-pointer transition-colors"
                        >
                          Bạn đang nghĩ gì, {displayName}?
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenCreatePost(true)}
                          className="h-36 px-12 rounded-lg border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#374151] text-[13px] font-medium inline-flex items-center gap-6 cursor-pointer transition-colors shrink-0"
                          title="Đăng ảnh hoặc video"
                        >
                          <ImagePlus size={17} strokeWidth={1.65} className="text-primary" />
                          <span className="hidden sm:inline">Ảnh/Video</span>
                        </button>
                      </div>
                    )}

                    {profilePostsLoading && profilePosts.length === 0 ? (
                      <div className="divide-y divide-[#E5E7EB]">
                        <PostCardSkeleton />
                        <PostCardSkeleton />
                      </div>
                    ) : profilePosts.length === 0 ? (
                      <div className="flex-1 flex flex-col items-center justify-center text-center px-20 py-40 select-none">
                        <div className="text-[15px] font-medium text-[#18202A]">
                          {isSelf ? 'Bạn chưa có bài viết nào' : 'Chưa có bài viết nào'}
                        </div>
                        <p className="text-[13.5px] font-[450] text-[#4B5563] mt-6 mb-16 max-w-360 leading-relaxed">
                          {isSelf
                            ? 'Chia sẻ trạng thái, hình ảnh hoặc video đầu tiên lên trang cá nhân của bạn.'
                            : `${displayName} chưa chia sẻ bài viết công khai nào.`}
                        </p>
                        {isSelf && (
                          <button
                            type="button"
                            onClick={() => handleOpenCreatePost(false)}
                            className="h-36 px-16 rounded-lg bg-primary hover:bg-primary/90 text-white text-[13.5px] font-medium inline-flex items-center gap-7 cursor-pointer transition-colors"
                          >
                            <SquarePen size={15} strokeWidth={1.85} />
                            <span>Đăng bài viết đầu tiên</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="divide-y divide-[#E5E7EB]">
                          {profilePosts.map((post) => (
                            <PostCard
                              key={post._id}
                              post={post}
                              mode="feed"
                              onEdit={handleEditPost}
                              onOpenDetail={handleOpenPostDetail}
                              onDeleted={() => {
                                setMediaLoadedFor(null);
                                void loadProfile(true);
                              }}
                            />
                          ))}
                        </div>

                        {profilePostsHasMore ? (
                          <div className="px-16 md:px-20 py-14 border-t border-[#E5E7EB] flex justify-center">
                            <button
                              type="button"
                              disabled={profilePostsLoadingMore}
                              onClick={() => void loadMoreProfilePosts()}
                              className="h-36 px-20 rounded-lg border border-[#D8DEE6] bg-white hover:bg-[#F3F4F6] text-[13.5px] font-medium text-[#18202A] inline-flex items-center justify-center gap-7 cursor-pointer transition-colors disabled:opacity-60"
                            >
                              {profilePostsLoadingMore && (
                                <span className="w-13 h-13 rounded-full border-[1.5px] border-primary border-t-transparent animate-spin shrink-0" />
                              )}
                              <span>
                                {profilePostsLoadingMore ? 'Đang tải thêm...' : 'Xem thêm bài viết'}
                              </span>
                            </button>
                          </div>
                        ) : (
                          <div className="py-16 border-t border-[#E5E7EB] text-center text-[12.5px] font-[450] text-[#5C6672] select-none">
                            Đã hiển thị toàn bộ bài viết
                          </div>
                        )}
                      </>
                    )}
                  </section>
                )}

                {/* TAB 2: ẢNH & VIDEO */}
                {activeTab === 'media' && (
                  <section className="flex-1 flex flex-col">
                    {mediaLoading ? (
                      <div className="grid grid-cols-3 gap-2 p-2">
                        {Array.from({ length: 9 }).map((_, idx) => (
                          <div
                            key={idx}
                            className="aspect-square bg-[#EEF2F6] animate-pulse"
                          />
                        ))}
                      </div>
                    ) : galleryMedia.length === 0 ? (
                      <div className="flex-1 flex flex-col items-center justify-center text-center px-20 py-40 select-none">
                        <img
                          src="/empty-photo.svg"
                          alt="Chưa có ảnh hoặc video"
                          className="w-96 h-96 object-contain mb-10 opacity-90"
                        />
                        <div className="text-[14.5px] font-medium text-[#18202A]">
                          Chưa có ảnh hoặc video nào
                        </div>
                        <p className="text-[13px] font-[450] text-[#4B5563] mt-4">
                          Ảnh và video từ các bài viết sẽ được tổng hợp gọn gàng tại đây.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-2 p-2">
                        {galleryMedia.map((item) =>
                          item.type === 'video' ? (
                            <button
                              key={item._id}
                              type="button"
                              onClick={() => setActiveVideoUrl(item.url)}
                              className="relative aspect-square overflow-hidden bg-[#141A21] cursor-pointer group"
                            >
                              <video
                                src={getVideoPreviewSrc(item.url)}
                                poster={getVideoPosterUrl(item.url)}
                                preload="metadata"
                                muted
                                playsInline
                                className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-200"
                              />
                              <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                                <div className="w-34 h-34 rounded-full bg-black/55 text-white flex items-center justify-center">
                                  <Play size={15} fill="currentColor" className="ml-1" />
                                </div>
                              </div>
                            </button>
                          ) : (
                            <button
                              key={item._id}
                              type="button"
                              onClick={() => {
                                const imgIdx = galleryImages.findIndex((i) => i.url === item.url);
                                setGalleryPreviewIndex(imgIdx >= 0 ? imgIdx : 0);
                                setGalleryPreviewOpen(true);
                              }}
                              className="relative aspect-square overflow-hidden bg-[#F1F5F9] cursor-pointer group"
                            >
                              <img
                                src={item.url}
                                alt=""
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-200"
                              />
                            </button>
                          ),
                        )}
                      </div>
                    )}
                  </section>
                )}

                {/* TAB 3: GIỚI THIỆU */}
                {activeTab === 'about' && (
                  <section className="px-16 md:px-20 py-16">
                    <div className="flex items-center justify-between mb-12">
                      <h3 className="m-0 text-[15px] font-[520] text-[#18202A]">
                        Thông tin cá nhân
                      </h3>
                      {isSelf && (
                        <button
                          type="button"
                          onClick={() => setEditModalOpen(true)}
                          className="text-[13px] font-medium text-primary hover:underline cursor-pointer inline-flex items-center gap-5"
                        >
                          <Pencil size={13.5} strokeWidth={1.8} />
                          <span>Chỉnh sửa</span>
                        </button>
                      )}
                    </div>

                    <div className="divide-y divide-[#F1F5F9] text-[14px] font-[450]">
                      <div className="py-12 flex items-center gap-12">
                        <span className="w-128 shrink-0 text-[#4B5563]">Tên hiển thị</span>
                        <span className="flex-1 min-w-0 text-[#18202A] truncate">
                          {displayName}
                        </span>
                      </div>

                      <div className="py-12 flex items-center gap-12 group">
                        <span className="w-128 shrink-0 text-[#4B5563]">Tên đăng nhập</span>
                        <span className="flex-1 min-w-0 text-[#18202A] truncate">
                          @{profile.username}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy('username', profile.username, 'tên đăng nhập')
                          }
                          className="w-28 h-28 rounded-md flex items-center justify-center text-[#5C6672] hover:text-[#18202A] hover:bg-[#F3F4F6] cursor-pointer shrink-0 transition-colors"
                          title="Sao chép"
                        >
                          {copiedField === 'username' ? (
                            <Check size={14} className="text-primary" />
                          ) : (
                            <Copy size={14} strokeWidth={1.7} />
                          )}
                        </button>
                      </div>

                      {isSelf && profile.email && (
                        <div className="py-12 flex items-center gap-12 group">
                          <span className="w-128 shrink-0 text-[#4B5563]">Email</span>
                          <span className="flex-1 min-w-0 text-[#18202A] truncate">
                            {profile.email}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopy('email', profile.email!, 'email')}
                            className="w-28 h-28 rounded-md flex items-center justify-center text-[#5C6672] hover:text-[#18202A] hover:bg-[#F3F4F6] cursor-pointer shrink-0 transition-colors"
                            title="Sao chép"
                          >
                            {copiedField === 'email' ? (
                              <Check size={14} className="text-primary" />
                            ) : (
                              <Copy size={14} strokeWidth={1.7} />
                            )}
                          </button>
                        </div>
                      )}

                      {(isSelf || profile.phone) && (
                        <div className="py-12 flex items-center gap-12">
                          <span className="w-128 shrink-0 text-[#4B5563]">Số điện thoại</span>
                          <span
                            className={`flex-1 min-w-0 truncate ${
                              profile.phone ? 'text-[#18202A]' : 'text-[#5C6672]'
                            }`}
                          >
                            {profile.phone || 'Chưa cập nhật'}
                          </span>
                        </div>
                      )}

                      <div className="py-12 flex items-start gap-12">
                        <span className="w-128 shrink-0 text-[#4B5563]">Giới thiệu</span>
                        <span
                          className={`flex-1 min-w-0 whitespace-pre-wrap wrap-break-words leading-relaxed ${
                            profile.bio ? 'text-[#18202A]' : 'text-[#5C6672]'
                          }`}
                        >
                          {profile.bio || 'Chưa có giới thiệu'}
                        </span>
                      </div>

                      {profile.createdAt && (
                        <div className="py-12 flex items-center gap-12">
                          <span className="w-128 shrink-0 text-[#4B5563]">Tham gia từ</span>
                          <span className="flex-1 min-w-0 text-[#18202A]">
                            {formatJoinDate(profile.createdAt)}
                          </span>
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {/* TAB 4: CÀI ĐẶT (chỉ hiện trên hồ sơ của chính mình) */}
                {isSelf && activeTab === 'settings' && (
                  <section className="divide-y divide-[#F1F5F9]">
                    {settingsItems.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={item.onClick}
                        className="w-full px-16 md:px-20 py-14 flex items-center gap-12 hover:bg-[#FAFBFD] active:bg-[#F1F5F9] transition-colors cursor-pointer text-left"
                      >
                        <div className="w-36 h-36 rounded-full bg-[#F1F5F9] text-[#18202A] flex items-center justify-center shrink-0">
                          {item.icon}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[14.5px] font-medium text-[#18202A] leading-snug">
                            {item.label}
                          </div>
                          <div className="text-[12.5px] font-[450] text-[#4B5563] truncate mt-2">
                            {item.desc}
                          </div>
                        </div>
                        {item.badge && (
                          <span className="px-8 py-3 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-medium leading-none shrink-0">
                            {item.badge}
                          </span>
                        )}
                        <ChevronRight size={16} strokeWidth={1.65} className="text-[#5C6672] shrink-0" />
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={signout}
                      className="w-full px-16 md:px-20 py-14 flex items-center gap-12 text-[#C83232] hover:bg-[#FEF2F2] transition-colors cursor-pointer text-left"
                    >
                      <div className="w-36 h-36 rounded-full bg-[#FEF2F2] text-[#C83232] flex items-center justify-center shrink-0">
                        <LogOut size={17} strokeWidth={1.65} />
                      </div>
                      <span className="text-[14.5px] font-medium">Đăng xuất</span>
                    </button>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Các hộp thoại chức năng */}
      <EditProfileModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        onUpdated={() => void loadProfile(true)}
      />
      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />
      {e2eeStatus === 'needs_restore' ? (
        <E2EERestoreModal open={e2eeModalOpen} onClose={() => setE2eeModalOpen(false)} />
      ) : (
        <E2EEBackupModal open={e2eeModalOpen} onClose={() => setE2eeModalOpen(false)} />
      )}
      <NotificationSettingsModal
        open={notificationModalOpen}
        onClose={() => setNotificationModalOpen(false)}
      />
      <AvatarCropModal
        open={avatarCropOpen}
        imageFile={rawAvatarFile}
        onCancel={() => {
          setAvatarCropOpen(false);
          setRawAvatarFile(null);
        }}
        onConfirm={handleAvatarCropped}
      />
      <CoverCropModal
        open={coverCropOpen}
        imageFile={rawCoverFile}
        onCancel={() => {
          setCoverCropOpen(false);
          setRawCoverFile(null);
        }}
        onConfirm={handleCoverCropped}
      />
      <CreatePostModal
        open={postModalOpen}
        editingPost={editingPost}
        initialOpenMediaPicker={postModalPickMedia}
        onClose={handleClosePostModal}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title={
          deleteTarget === 'avatar'
            ? 'Xóa ảnh đại diện'
            : deleteTarget === 'cover'
              ? 'Xóa ảnh bìa'
              : 'Hủy kết bạn'
        }
        description={
          deleteTarget === 'avatar'
            ? 'Ảnh đại diện hiện tại sẽ bị gỡ bỏ và quay về biểu tượng mặc định.'
            : deleteTarget === 'cover'
              ? 'Ảnh bìa hiện tại sẽ bị gỡ bỏ và quay về ảnh bìa mặc định.'
              : `Bạn có chắc muốn hủy kết bạn với ${displayName}? Đoạn tin nhắn giữa hai người vẫn sẽ được giữ nguyên.`
        }
        confirmText={
          deleteTarget === 'avatar'
            ? 'Xóa ảnh'
            : deleteTarget === 'cover'
              ? 'Xóa ảnh bìa'
              : 'Hủy kết bạn'
        }
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget === 'avatar') {
            await deleteAvatar();
          } else if (deleteTarget === 'cover') {
            await deleteCover();
          } else if (deleteTarget === 'unfriend' && profile?._id) {
            await removeFriend(profile._id);
            void loadProfile(true);
            void fetchProfilePosts(targetUserId, { silent: true });
          }
        }}
      />

      {/* Xem ảnh phóng to cho ảnh bìa / ảnh đại diện */}
      {singleImagePreviewUrl && (
        <div className="hidden">
          <Image
            src={singleImagePreviewUrl}
            preview={{
              open: true,
              onOpenChange: (vis) => {
                if (!vis) setSingleImagePreviewUrl(null);
              },
            }}
          />
        </div>
      )}

      {/* Xem thư viện ảnh toàn màn hình */}
      {galleryImages.length > 0 && (
        <div className="hidden">
          <Image.PreviewGroup
            preview={{
              open: galleryPreviewOpen,
              current: galleryPreviewIndex,
              onOpenChange: (vis) => setGalleryPreviewOpen(vis),
              onChange: (curr) => setGalleryPreviewIndex(curr),
            }}
          >
            {galleryImages.map((img) => (
              <Image key={img._id} src={img.url} alt="" />
            ))}
          </Image.PreviewGroup>
        </div>
      )}

      {/* Trình phát video toàn màn hình */}
      {activeVideoUrl && (
        <CustomVideoPlayer src={activeVideoUrl} onClose={() => setActiveVideoUrl(null)} />
      )}
    </div>
  );
};

export default ProfilePage;
