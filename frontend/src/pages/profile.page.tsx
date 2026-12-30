import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Dropdown } from 'antd';
import {
  Bell,
  Camera,
  ChevronRight,
  Cloud,
  KeyRound,
  LogOut,
  Search,
  Trash2,
  UserRound,
} from 'lucide-react';
import useAuthenticationStore from '@/stores/authentication.store';
import { ChangePasswordModal, ProfileModal } from '@/components/ui/profile-modal.component';
import { E2EEBackupModal, E2EERestoreModal } from '@/components/ui/e2ee-backup-modal.component';
import NotificationSettingsModal from '@/components/ui/notification-settings-modal.component';
import AvatarCropModal from '@/components/ui/avatar-crop-modal.component';
import ConfirmModal from '@/components/ui/confirm-modal.component';

const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthenticationStore((store) => store.user);
  const loading = useAuthenticationStore((store) => store.loading);
  const signout = useAuthenticationStore((store) => store.signout);
  const updateAvatar = useAuthenticationStore((store) => store.updateAvatar);
  const deleteAvatar = useAuthenticationStore((store) => store.deleteAvatar);
  const e2eeStatus = useAuthenticationStore((store) => store.e2eeStatus);
  const hasE2eeBackup = useAuthenticationStore((store) => store.hasE2eeBackup);

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [e2eeModalOpen, setE2eeModalOpen] = useState(false);
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);
  const [rawAvatarFile, setRawAvatarFile] = useState<File | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [deleteAvatarConfirmOpen, setDeleteAvatarConfirmOpen] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Trang /profile chỉ dành cho giao diện Mobile; trên PC dùng Dropdown + Modal từ Sidebar
  useEffect(() => {
    const redirectOnDesktop = () => {
      if (window.innerWidth >= 768) {
        navigate('/chat', { replace: true });
      }
    };
    redirectOnDesktop();
    window.addEventListener('resize', redirectOnDesktop);
    return () => window.removeEventListener('resize', redirectOnDesktop);
  }, [navigate]);

  const handlePickAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRawAvatarFile(file);
    setCropModalOpen(true);
  };

  const handleCropConfirmed = async (croppedFile: File, previewUrl: string) => {
    URL.revokeObjectURL(previewUrl);
    setCropModalOpen(false);
    setRawAvatarFile(null);
    await updateAvatar(croppedFile);
  };

  const confirmDeleteAvatar = () => {
    setDeleteAvatarConfirmOpen(true);
  };

  const displayName = user?.displayName || user?.username || 'Người dùng';

  const menuItems = [
    {
      key: 'info',
      icon: <UserRound size={18} strokeWidth={1.65} />,
      label: 'Thông tin cá nhân',
      desc: 'Tên hiển thị, số điện thoại, giới thiệu',
      badge: null as string | null,
      onClick: () => setProfileModalOpen(true),
    },
    {
      key: 'password',
      icon: <KeyRound size={18} strokeWidth={1.65} />,
      label: 'Đổi mật khẩu',
      desc: 'Cập nhật mật khẩu bảo vệ tài khoản',
      badge: null as string | null,
      onClick: () => setPasswordModalOpen(true),
    },
    {
      key: 'e2ee',
      icon: <Cloud size={18} strokeWidth={1.65} />,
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
      icon: <Bell size={18} strokeWidth={1.65} />,
      label: 'Thông báo',
      desc: 'Thông báo đẩy, âm thanh và xem trước tin nhắn',
      badge: null as string | null,
      onClick: () => setNotificationModalOpen(true),
    },
  ];

  return (
    <div className="flex flex-col h-full bg-white overflow-hidden">
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={handlePickAvatar}
      />

      {/* Thanh header màu primary có logo Vietalk đồng bộ mọi tab Mobile */}
      <div className="h-56 px-14 bg-primary text-white flex items-center justify-between shrink-0 select-none">
        <div className="flex items-center min-w-0 overflow-hidden">
          <img
            src="/logo-text-white.svg"
            alt="Vietalk"
            draggable={false}
            className="h-54 w-auto -ml-10 object-contain select-none"
          />
        </div>
        <button
          type="button"
          onClick={() => navigate('/search')}
          aria-label="Tìm kiếm"
          title="Tìm kiếm"
          className="w-36 h-36 rounded-lg flex items-center justify-center text-white hover:bg-white/15 cursor-pointer transition-colors shrink-0"
        >
          <Search size={19.5} strokeWidth={1.65} />
        </button>
      </div>

      {/* Tiêu đề Cá nhân nằm trong nội dung trang */}
      <div className="px-16 py-12 border-b border-[#E5E7EB] bg-white shrink-0 select-none flex items-center gap-8">
        <UserRound size={18} strokeWidth={1.65} className="text-[#374151] shrink-0" />
        <h1 className="text-[16px] font-[520] text-[#18202A] leading-snug m-0">Cá nhân</h1>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y divide-[#E5E7EB]">
        {/* Thẻ hồ sơ người dùng */}
        <div className="px-16 py-16 flex items-center gap-14">
          {(() => {
            const avatarTrigger = (
              <div className="relative shrink-0">
                <button
                  type="button"
                  disabled={loading}
                  onClick={user?.avatarUrl ? undefined : () => avatarInputRef.current?.click()}
                  className="w-56 h-56 rounded-full overflow-hidden bg-[#E2E8F0] border border-[#CBD5E1] text-[#475569] flex items-center justify-center cursor-pointer"
                  title={user?.avatarUrl ? 'Tùy chọn ảnh đại diện' : 'Đổi ảnh đại diện'}
                >
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={displayName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <svg
                      width="32"
                      height="32"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12 12a4.25 4.25 0 1 0 0-8.5 4.25 4.25 0 0 0 0 8.5Zm0 2c-3.17 0-7.5 1.59-7.5 4.75 0 .69.56 1.25 1.25 1.25h12.5c.69 0 1.25-.56 1.25-1.25C19.5 15.59 15.17 14 12 14Z" />
                    </svg>
                  )}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={user?.avatarUrl ? undefined : () => avatarInputRef.current?.click()}
                  className="absolute -bottom-2 -right-2 w-22 h-22 rounded-full bg-white border border-[#CBD5E1] text-[#334155] flex items-center justify-center cursor-pointer"
                  title={user?.avatarUrl ? 'Tùy chọn ảnh đại diện' : 'Đổi ảnh đại diện'}
                >
                  <Camera size={12} strokeWidth={1.65} />
                </button>
              </div>
            );

            if (!user?.avatarUrl) return avatarTrigger;

            return (
              <Dropdown
                trigger={['click']}
                disabled={loading}
                menu={{
                  items: [
                    {
                      key: 'change',
                      icon: <Camera size={16} strokeWidth={1.9} className="text-[#374151]" />,
                      label: 'Đổi ảnh đại diện',
                      onClick: () => avatarInputRef.current?.click(),
                    },
                    {
                      key: 'delete',
                      icon: <Trash2 size={16} strokeWidth={1.9} />,
                      label: 'Xóa ảnh đại diện',
                      danger: true,
                      onClick: confirmDeleteAvatar,
                    },
                  ],
                }}
              >
                {avatarTrigger}
              </Dropdown>
            );
          })()}

          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-[520] text-[#18202A] truncate leading-snug">
              {displayName}
            </div>
            {user?.username && (
              <div className="text-[12.5px] font-[450] text-[#4B5563] truncate leading-snug mt-2">
                @{user.username}
              </div>
            )}
            {user?.bio && (
              <div className="text-[12.5px] font-[450] text-[#4B5563] truncate leading-snug mt-3">
                {user.bio}
              </div>
            )}
          </div>
        </div>

        {/* Danh sách cài đặt tài khoản */}
        <div className="divide-y divide-[#F1F5F9]">
          {menuItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className="w-full px-16 py-13 flex items-center gap-12 hover:bg-[#F8FAFC] active:bg-[#F1F5F9] transition-colors cursor-pointer text-left"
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
        </div>

        {/* Hàng Đăng xuất sát liền mạch, ngăn cách bằng đường kẻ ngang mảnh */}
        <div>
          <button
            type="button"
            onClick={signout}
            className="w-full px-16 py-13 flex items-center gap-12 text-[#DC2626] hover:bg-[#FEF2F2] active:bg-[#FEE2E2]/70 transition-colors cursor-pointer text-left"
          >
            <div className="w-36 h-36 rounded-full bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0">
              <LogOut size={17.5} strokeWidth={1.65} />
            </div>
            <span className="text-[14.5px] font-medium">Đăng xuất</span>
          </button>
        </div>
      </div>

      <ProfileModal open={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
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
        open={cropModalOpen}
        imageFile={rawAvatarFile}
        onCancel={() => {
          setCropModalOpen(false);
          setRawAvatarFile(null);
        }}
        onConfirm={handleCropConfirmed}
      />
      <ConfirmModal
        open={deleteAvatarConfirmOpen}
        title="Xóa ảnh đại diện"
        description="Ảnh đại diện hiện tại sẽ bị gỡ bỏ và quay về biểu tượng mặc định."
        confirmText="Xóa ảnh"
        danger
        onCancel={() => setDeleteAvatarConfirmOpen(false)}
        onConfirm={async () => {
          await deleteAvatar();
        }}
      />
    </div>
  );
};

export default ProfilePage;
