import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, Flex, Typography } from 'antd';
import { Bell, Camera, ChevronRight, Cloud, KeyRound, UserRound } from 'lucide-react';
import Avatar from 'react-avatar';
import useAuthenticationStore from '@/stores/authentication.store';
import { ChangePasswordModal, ProfileModal } from '@/components/ui/profile-modal.component';
import { E2EEBackupModal, E2EERestoreModal } from '@/components/ui/e2ee-backup-modal.component';
import NotificationSettingsModal from '@/components/ui/notification-settings-modal.component';
import AvatarCropModal from '@/components/ui/avatar-crop-modal.component';

const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthenticationStore((store) => store.user);
  const loading = useAuthenticationStore((store) => store.loading);
  const signout = useAuthenticationStore((store) => store.signout);
  const updateAvatar = useAuthenticationStore((store) => store.updateAvatar);
  const e2eeStatus = useAuthenticationStore((store) => store.e2eeStatus);
  const hasE2eeBackup = useAuthenticationStore((store) => store.hasE2eeBackup);

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [e2eeModalOpen, setE2eeModalOpen] = useState(false);
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);
  const [rawAvatarFile, setRawAvatarFile] = useState<File | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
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

  const displayName = user?.displayName || user?.username || 'Người dùng';

  const menuItems = [
    {
      key: 'info',
      icon: <UserRound size={18} strokeWidth={1.8} className="text-gray-600" />,
      label: 'Thông tin cá nhân',
      desc: 'Tên hiển thị, số điện thoại, giới thiệu',
      onClick: () => setProfileModalOpen(true),
    },
    {
      key: 'password',
      icon: <KeyRound size={18} strokeWidth={1.8} className="text-gray-600" />,
      label: 'Đổi mật khẩu',
      desc: 'Cập nhật mật khẩu bảo vệ tài khoản',
      onClick: () => setPasswordModalOpen(true),
    },
    {
      key: 'e2ee',
      icon: <Cloud size={18} strokeWidth={1.8} className="text-gray-600" />,
      label: 'Sao lưu tin nhắn',
      desc:
        e2eeStatus === 'needs_restore'
          ? 'Cần nhập mã PIN để khôi phục tin nhắn cũ'
          : hasE2eeBackup
            ? 'Đã bật sao lưu khóa bằng mã PIN'
            : 'Chưa bật — bảo vệ lịch sử chat khi đổi máy',
      onClick: () => setE2eeModalOpen(true),
    },
    {
      key: 'notifications',
      icon: <Bell size={18} strokeWidth={1.8} className="text-gray-600" />,
      label: 'Thông báo',
      desc: 'Thông báo đẩy, âm thanh và xem trước tin nhắn',
      onClick: () => setNotificationModalOpen(true),
    },
  ];

  return (
    <div className="flex flex-col h-full bg-gray-100 overflow-y-auto">
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={handlePickAvatar}
      />

      {/* Phần đầu hồ sơ trên Mobile */}
      <div className="bg-white px-16 py-18 flex items-center gap-14 border-b border-gray-200">
        <div className="relative shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => avatarInputRef.current?.click()}
            className="w-56 h-56 rounded-full overflow-hidden border border-gray-200 flex items-center justify-center cursor-pointer"
            title="Đổi ảnh đại diện"
          >
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt={displayName} className="w-full h-full object-cover" />
            ) : (
              <Avatar
                name={displayName}
                size="56"
                round={true}
                maxInitials={2}
                color="var(--color-primary)"
              />
            )}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => avatarInputRef.current?.click()}
            className="absolute -bottom-2 -right-2 w-22 h-22 rounded-full bg-white border border-gray-200 shadow-xs text-gray-600 flex items-center justify-center cursor-pointer"
            title="Đổi ảnh đại diện"
          >
            <Camera size={12} strokeWidth={2} />
          </button>
        </div>

        <Flex vertical className="min-w-0 flex-1">
          <Typography.Text className="text-[17px]! font-semibold! text-gray-900! truncate!">
            {displayName}
          </Typography.Text>
          {user?.username && (
            <Typography.Text className="text-[12.5px]! text-gray-500! truncate!">
              @{user.username}
            </Typography.Text>
          )}
          {user?.bio && (
            <Typography.Text className="text-[12.5px]! text-gray-600! truncate! mt-2!">
              {user.bio}
            </Typography.Text>
          )}
        </Flex>
      </div>

      {/* Danh sách thao tác tài khoản */}
      <div className="mt-10 bg-white border-y border-gray-200 divide-y divide-gray-100">
        {menuItems.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={item.onClick}
            className="w-full px-16 py-14 flex items-center gap-12 hover:bg-gray-50 active:bg-gray-100 transition-colors cursor-pointer text-left"
          >
            <div className="w-24 flex items-center justify-center shrink-0">
              {item.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[14.5px] font-normal text-gray-900 leading-snug">
                {item.label}
              </div>
              <div className="text-[12px] text-gray-500 truncate mt-1">{item.desc}</div>
            </div>
            <ChevronRight size={16} className="text-gray-300 shrink-0" />
          </button>
        ))}
      </div>

      <div className="mt-auto p-16 mb-safe">
        <Button
          danger
          block
          size="large"
          onClick={signout}
          className="h-42! rounded-lg! shadow-none!"
        >
          Đăng xuất
        </Button>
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
    </div>
  );
};

export default ProfilePage;
