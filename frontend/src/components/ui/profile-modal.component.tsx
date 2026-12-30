import React, { useEffect, useRef, useState } from 'react';
import { Button, Dropdown, Form, Input, Modal, Tooltip } from 'antd';
import { ArrowLeft, Camera, Check, Copy, Pencil, Trash2, X } from 'lucide-react';
import Avatar from 'react-avatar';
import { toast } from 'sonner';
import useAuthenticationStore from '@/stores/authentication.store';
import type {
  ChangePasswordPayload,
  UpdateProfilePayload,
} from '@/interfaces/authentication.interface';
import AvatarCropModal from './avatar-crop-modal.component';
import CoverCropModal from './cover-crop-modal.component';
import ConfirmModal from './confirm-modal.component';

const DEFAULT_COVER_URL = '/default-cover.jpg';

const modalStyles = {
  container: {
    padding: 0,
    overflow: 'hidden',
    borderRadius: 10,
    boxShadow: '0 20px 50px rgba(15, 23, 42, 0.18), 0 4px 12px rgba(15, 23, 42, 0.08)',
  },
  body: {
    padding: 0,
  },
  mask: {
    backdropFilter: 'blur(2px)',
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
  },
};

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ open, onClose }) => {
  const user = useAuthenticationStore((s) => s.user);
  const loading = useAuthenticationStore((s) => s.loading);
  const updateProfile = useAuthenticationStore((s) => s.updateProfile);
  const updateAvatar = useAuthenticationStore((s) => s.updateAvatar);
  const deleteAvatar = useAuthenticationStore((s) => s.deleteAvatar);
  const updateCover = useAuthenticationStore((s) => s.updateCover);
  const deleteCover = useAuthenticationStore((s) => s.deleteCover);

  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [form] = Form.useForm<UpdateProfilePayload>();

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [rawAvatarFile, setRawAvatarFile] = useState<File | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [rawCoverFile, setRawCoverFile] = useState<File | null>(null);
  const [coverCropModalOpen, setCoverCropModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<'avatar' | 'cover' | null>(null);

  useEffect(() => {
    if (open) {
      setMode('view');
      setCopiedField(null);
    }
  }, [open]);

  const enterEditMode = () => {
    form.setFieldsValue({
      displayName: user?.displayName || '',
      phone: user?.phone || '',
      bio: user?.bio || '',
    });
    setMode('edit');
  };

  const handleSaveProfile = async (values: UpdateProfilePayload) => {
    const ok = await updateProfile({
      displayName: values.displayName.trim(),
      phone: values.phone?.trim() || '',
      bio: values.bio?.trim() || '',
    });
    if (ok) {
      setMode('view');
    }
  };

  const handlePickAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRawAvatarFile(file);
    setCropModalOpen(true);
  };

  const handlePickCover = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRawCoverFile(file);
    setCoverCropModalOpen(true);
  };

  const handleCropConfirmed = async (croppedFile: File, previewUrl: string) => {
    URL.revokeObjectURL(previewUrl);
    setCropModalOpen(false);
    setRawAvatarFile(null);
    await updateAvatar(croppedFile);
  };

  const handleCoverCropConfirmed = async (croppedFile: File, previewUrl: string) => {
    URL.revokeObjectURL(previewUrl);
    setCoverCropModalOpen(false);
    setRawCoverFile(null);
    await updateCover(croppedFile);
  };

  const confirmDeleteAvatar = () => {
    setDeleteTarget('avatar');
  };

  const confirmDeleteCover = () => {
    setDeleteTarget('cover');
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

  const displayName = user?.displayName || user?.username || 'Người dùng';
  const coverSrc = user?.coverUrl || DEFAULT_COVER_URL;

  return (
    <>
      <Modal
        open={open}
        onCancel={onClose}
        centered
        destroyOnHidden
        closable={false}
        title={null}
        footer={null}
        width={400}
        styles={modalStyles}
      >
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

        {/* Thanh tiêu đề chuẩn desktop */}
        <div className="h-48 px-16 flex items-center justify-between border-b border-gray-200/80 bg-white">
          <div className="flex items-center gap-8 min-w-0">
            {mode === 'edit' && (
              <button
                type="button"
                onClick={() => setMode('view')}
                disabled={loading}
                className="w-28 h-28 -ml-6 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-gray-100 hover:text-[#18202A] cursor-pointer transition-colors outline-none"
                title="Quay lại"
              >
                <ArrowLeft size={17} strokeWidth={1.65} />
              </button>
            )}
            <span className="text-[15.5px] font-[520] text-[#18202A] truncate">
              {mode === 'edit' ? 'Cập nhật thông tin cá nhân' : 'Thông tin tài khoản'}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-28 h-28 -mr-4 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-gray-100 hover:text-[#18202A] cursor-pointer transition-colors outline-none"
            title="Đóng"
          >
            <X size={18} strokeWidth={1.65} />
          </button>
        </div>

        {mode === 'view' ? (
          <div>
            {/* Ảnh bìa tràn viền + nút đổi/xóa ảnh bìa gọn góc phải dưới */}
            <div className="h-152 relative bg-[#E5E7EB] overflow-hidden group/cover">
              <img
                src={coverSrc}
                alt="Ảnh bìa"
                className="w-full h-full object-cover select-none"
              />
              <div className="absolute right-10 bottom-10 flex items-center gap-6 opacity-100 md:opacity-0 md:group-hover/cover:opacity-100 md:focus-within:opacity-100 transition-opacity">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => coverInputRef.current?.click()}
                  className="h-28 px-10 rounded-md bg-black/50 hover:bg-black/70 text-white text-[12px] font-medium inline-flex items-center gap-5 cursor-pointer transition-colors backdrop-blur-[2px]"
                  title="Đổi ảnh bìa"
                >
                  <Camera size={13} strokeWidth={1.9} />
                  <span>Đổi ảnh bìa</span>
                </button>
                {user?.coverUrl && (
                  <Tooltip title="Xóa ảnh bìa">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={confirmDeleteCover}
                      aria-label="Xóa ảnh bìa"
                      className="w-28 h-28 rounded-md bg-black/50 hover:bg-[#DC2626] text-white inline-flex items-center justify-center cursor-pointer transition-colors backdrop-blur-[2px]"
                    >
                      <Trash2 size={13.5} strokeWidth={1.9} />
                    </button>
                  </Tooltip>
                )}
              </div>
            </div>

            {/* Avatar + Tên hiển thị gọn chuẩn Zalo PC */}
            <div className="px-18 pb-16 bg-white">
              <div className="flex items-end gap-14">
                {(() => {
                  const avatarContent = (
                    <div className="relative -mt-36 shrink-0">
                      <div
                        onClick={
                          user?.avatarUrl
                            ? undefined
                            : () => !loading && avatarInputRef.current?.click()
                        }
                        className="w-76 h-76 rounded-full border-[2.5px] border-white bg-white overflow-hidden cursor-pointer group relative"
                        title={user?.avatarUrl ? 'Tùy chọn ảnh đại diện' : 'Đổi ảnh đại diện'}
                      >
                        {user?.avatarUrl ? (
                          <img
                            src={user.avatarUrl}
                            alt={displayName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Avatar
                            name={displayName}
                            size="72"
                            round={true}
                            maxInitials={2}
                            color="var(--color-primary)"
                          />
                        )}
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                          <Camera
                            size={18}
                            className="text-white opacity-0 group-hover:opacity-100 transition-opacity"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={
                          user?.avatarUrl
                            ? undefined
                            : () => avatarInputRef.current?.click()
                        }
                        className="absolute bottom-0 right-0 w-26 h-26 rounded-full bg-white border border-[#D8DEE6] text-[#374151] hover:bg-gray-50 flex items-center justify-center cursor-pointer transition-colors"
                        title={user?.avatarUrl ? 'Tùy chọn ảnh đại diện' : 'Đổi ảnh đại diện'}
                      >
                        <Camera size={13} strokeWidth={1.9} />
                      </button>
                    </div>
                  );

                  if (!user?.avatarUrl) return avatarContent;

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
                      {avatarContent}
                    </Dropdown>
                  );
                })()}

                <div className="pb-6 min-w-0 flex-1 flex items-center gap-6">
                  <h3 className="m-0 text-[16.5px] font-[520] text-[#18202A] truncate leading-snug">
                    {displayName}
                  </h3>
                  <button
                    type="button"
                    onClick={enterEditMode}
                    className="w-26 h-26 rounded-full flex items-center justify-center text-[#4B5563] hover:text-[#18202A] hover:bg-gray-100 cursor-pointer transition-colors shrink-0"
                    title="Chỉnh sửa tên"
                  >
                    <Pencil size={14} strokeWidth={1.65} />
                  </button>
                </div>
              </div>
            </div>

            <div className="h-6 bg-[#F0F2F5]" />

            {/* Khối Thông tin cá nhân thuần typography 2 cột sạch sẽ */}
            <div className="px-18 py-16 bg-white">
              <div className="text-[14px] font-medium text-[#18202A] mb-12">
                Thông tin cá nhân
              </div>

              <div className="flex flex-col gap-10 text-[13.5px] font-[450]">
                <div className="flex items-center gap-12 group">
                  <span className="w-108 shrink-0 text-[#4B5563]">Tên đăng nhập</span>
                  <span className="flex-1 min-w-0 text-[#18202A] truncate">
                    {user?.username ? `@${user.username}` : '—'}
                  </span>
                  {user?.username && (
                    <button
                      type="button"
                      onClick={() => handleCopy('username', user.username, 'tên đăng nhập')}
                      className="w-24 h-24 rounded-md flex items-center justify-center text-[#5C6672] hover:text-[#18202A] hover:bg-gray-100 opacity-0 group-hover:opacity-100 transition-all cursor-pointer shrink-0"
                      title="Sao chép"
                    >
                      {copiedField === 'username' ? (
                        <Check size={14} className="text-primary" />
                      ) : (
                        <Copy size={13} strokeWidth={1.65} />
                      )}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-12 group">
                  <span className="w-108 shrink-0 text-[#4B5563]">Email</span>
                  <span className="flex-1 min-w-0 text-[#18202A] truncate">
                    {user?.email || '—'}
                  </span>
                  {user?.email && (
                    <button
                      type="button"
                      onClick={() => handleCopy('email', user.email, 'email')}
                      className="w-24 h-24 rounded-md flex items-center justify-center text-[#5C6672] hover:text-[#18202A] hover:bg-gray-100 opacity-0 group-hover:opacity-100 transition-all cursor-pointer shrink-0"
                      title="Sao chép"
                    >
                      {copiedField === 'email' ? (
                        <Check size={14} className="text-primary" />
                      ) : (
                        <Copy size={13} strokeWidth={1.65} />
                      )}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-12">
                  <span className="w-108 shrink-0 text-[#4B5563]">Số điện thoại</span>
                  <span
                    className={`flex-1 min-w-0 truncate ${
                      user?.phone ? 'text-[#18202A]' : 'text-[#5C6672]'
                    }`}
                  >
                    {user?.phone || 'Chưa cập nhật'}
                  </span>
                </div>

                <div className="flex items-start gap-12">
                  <span className="w-108 shrink-0 text-[#4B5563]">Giới thiệu</span>
                  <span
                    className={`flex-1 min-w-0 whitespace-pre-wrap wrap-break-words leading-relaxed ${
                      user?.bio ? 'text-[#18202A]' : 'text-[#5C6672]'
                    }`}
                  >
                    {user?.bio || 'Chưa có giới thiệu'}
                  </span>
                </div>
              </div>
            </div>

            {/* Nút Cập nhật dạng thanh phẳng tối giản chuẩn Zalo PC */}
            <div className="border-t border-gray-200/80 bg-white">
              <button
                type="button"
                onClick={enterEditMode}
                disabled={loading}
                className="w-full h-46 flex items-center justify-center gap-7 text-[14px] font-medium text-[#18202A] hover:bg-[#F3F4F6] active:bg-[#E5E7EB] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Pencil size={14} strokeWidth={1.65} className="text-[#4B5563]" />
                <span>Cập nhật</span>
              </button>
            </div>
          </div>
        ) : (
          <Form
            form={form}
            layout="vertical"
            onFinish={handleSaveProfile}
            className="[&_.ant-form-item]:mb-14! [&_.ant-form-item:last-child]:mb-0! [&_.ant-form-item-label]:pb-4!"
          >
            <div className="px-18 pt-16 pb-28">
              <Form.Item
                name="displayName"
                label={<span className="text-[13px] font-[450] text-[#374151]">Tên hiển thị</span>}
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: 'Tên hiển thị không được để trống.',
                  },
                  { max: 60, message: 'Tên hiển thị tối đa 60 ký tự.' },
                ]}
              >
                <Input
                  placeholder="Nhập tên hiển thị"
                  className="h-38! rounded-lg!"
                  disabled={loading}
                />
              </Form.Item>

              <Form.Item
                name="phone"
                label={<span className="text-[13px] font-[450] text-[#374151]">Số điện thoại</span>}
                rules={[
                  {
                    pattern: /^$|^[0-9+\-\s]{8,20}$/,
                    message: 'Số điện thoại không đúng định dạng.',
                  },
                ]}
              >
                <Input
                  placeholder="Nhập số điện thoại (tùy chọn)"
                  className="h-38! rounded-lg!"
                  disabled={loading}
                />
              </Form.Item>

              <Form.Item
                name="bio"
                label={<span className="text-[13px] font-[450] text-[#374151]">Giới thiệu</span>}
                rules={[{ max: 500, message: 'Giới thiệu tối đa 500 ký tự.' }]}
              >
                <Input.TextArea
                  rows={3}
                  maxLength={500}
                  showCount
                  placeholder="Viết vài dòng giới thiệu về bạn..."
                  className="rounded-lg!"
                  disabled={loading}
                />
              </Form.Item>
            </div>

            <div className="px-18 py-12 border-t border-gray-200/80 bg-[#FAFAFB] flex items-center justify-end gap-8">
              <Button
                onClick={() => setMode('view')}
                disabled={loading}
                className="h-36! px-16! rounded-lg! shadow-none!"
              >
                Hủy
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
                className="h-36! px-18! rounded-lg! shadow-none!"
              >
                Cập nhật
              </Button>
            </div>
          </Form>
        )}
      </Modal>

      <AvatarCropModal
        open={cropModalOpen}
        imageFile={rawAvatarFile}
        onCancel={() => {
          setCropModalOpen(false);
          setRawAvatarFile(null);
        }}
        onConfirm={handleCropConfirmed}
      />

      <CoverCropModal
        open={coverCropModalOpen}
        imageFile={rawCoverFile}
        onCancel={() => {
          setCoverCropModalOpen(false);
          setRawCoverFile(null);
        }}
        onConfirm={handleCoverCropConfirmed}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title={deleteTarget === 'avatar' ? 'Xóa ảnh đại diện' : 'Xóa ảnh bìa'}
        description={
          deleteTarget === 'avatar'
            ? 'Ảnh đại diện hiện tại sẽ bị gỡ bỏ và quay về biểu tượng mặc định.'
            : 'Ảnh bìa hiện tại sẽ bị gỡ bỏ và quay về ảnh bìa mặc định.'
        }
        confirmText={deleteTarget === 'avatar' ? 'Xóa ảnh' : 'Xóa ảnh bìa'}
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget === 'avatar') {
            await deleteAvatar();
          } else if (deleteTarget === 'cover') {
            await deleteCover();
          }
        }}
      />
    </>
  );
};

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
}

interface ChangePasswordFormValues extends ChangePasswordPayload {
  confirmPassword: string;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ open, onClose }) => {
  const loading = useAuthenticationStore((s) => s.loading);
  const changePassword = useAuthenticationStore((s) => s.changePassword);
  const [form] = Form.useForm<ChangePasswordFormValues>();

  useEffect(() => {
    if (!open) {
      form.resetFields();
    }
  }, [open, form]);

  const handleSubmit = async (values: ChangePasswordFormValues) => {
    const ok = await changePassword({
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
    });
    if (ok) {
      form.resetFields();
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      centered
      destroyOnHidden
      closable={false}
      title={null}
      footer={null}
      width={400}
      styles={modalStyles}
    >
      <div className="h-48 px-16 flex items-center justify-between border-b border-gray-200/80 bg-white">
        <span className="text-[15.5px] font-[520] text-[#18202A]">Đổi mật khẩu</span>
        <button
          type="button"
          onClick={onClose}
          className="w-28 h-28 -mr-4 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-gray-100 hover:text-[#18202A] cursor-pointer transition-colors outline-none"
          title="Đóng"
        >
          <X size={18} strokeWidth={1.65} />
        </button>
      </div>

      <Form
        form={form}
        layout="vertical"
        onFinish={handleSubmit}
        className="[&_.ant-form-item]:mb-14! [&_.ant-form-item:last-child]:mb-0! [&_.ant-form-item-label]:pb-4!"
      >
        <div className="px-18 pt-16 pb-18">
          <Form.Item
            name="currentPassword"
            label={<span className="text-[13px] font-[450] text-[#374151]">Mật khẩu hiện tại</span>}
            rules={[{ required: true, message: 'Vui lòng nhập mật khẩu hiện tại.' }]}
          >
            <Input.Password
              placeholder="Nhập mật khẩu hiện tại"
              className="h-38! rounded-lg!"
              autoComplete="current-password"
              disabled={loading}
            />
          </Form.Item>

          <Form.Item
            name="newPassword"
            label={<span className="text-[13px] font-[450] text-[#374151]">Mật khẩu mới</span>}
            rules={[
              { required: true, message: 'Vui lòng nhập mật khẩu mới.' },
              { min: 6, message: 'Mật khẩu mới phải có ít nhất 6 ký tự.' },
              { max: 128, message: 'Mật khẩu tối đa 128 ký tự.' },
            ]}
          >
            <Input.Password
              placeholder="Tối thiểu 6 ký tự"
              className="h-38! rounded-lg!"
              autoComplete="new-password"
              disabled={loading}
            />
          </Form.Item>

          <Form.Item
            name="confirmPassword"
            label={<span className="text-[13px] font-[450] text-[#374151]">Xác nhận mật khẩu mới</span>}
            dependencies={['newPassword']}
            rules={[
              { required: true, message: 'Vui lòng nhập lại mật khẩu mới.' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error('Mật khẩu xác nhận không khớp.'));
                },
              }),
            ]}
          >
            <Input.Password
              placeholder="Nhập lại mật khẩu mới"
              className="h-38! rounded-lg!"
              autoComplete="new-password"
              disabled={loading}
            />
          </Form.Item>
        </div>

        <div className="px-18 py-12 border-t border-gray-200/80 bg-[#FAFAFB] flex items-center justify-end gap-8">
          <Button
            onClick={onClose}
            disabled={loading}
            className="h-36! px-16! rounded-lg! shadow-none!"
          >
            Hủy
          </Button>
          <Button
            type="primary"
            htmlType="submit"
            loading={loading}
            className="h-36! px-18! rounded-lg! shadow-none!"
          >
            Đổi mật khẩu
          </Button>
        </div>
      </Form>
    </Modal>
  );
};
