import React, { useEffect, useRef, useState } from 'react';
import { Button, Form, Input, Modal } from 'antd';
import {
  ArrowLeft,
  AtSign,
  Camera,
  Check,
  Copy,
  FileText,
  Mail,
  Pencil,
  Phone,
  X,
} from 'lucide-react';
import Avatar from 'react-avatar';
import { toast } from 'sonner';
import useAuthenticationStore from '@/stores/authentication.store';
import type {
  ChangePasswordPayload,
  UpdateProfilePayload,
} from '@/interfaces/authentication.interface';
import AvatarCropModal from './avatar-crop-modal.component';

const modalStyles = {
  container: {
    padding: 0,
    overflow: 'hidden',
    borderRadius: 14,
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

  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [form] = Form.useForm<UpdateProfilePayload>();

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [rawAvatarFile, setRawAvatarFile] = useState<File | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);

  // Reset về chế độ xem mỗi khi mở modal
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

  const handleCropConfirmed = async (croppedFile: File, previewUrl: string) => {
    URL.revokeObjectURL(previewUrl);
    setCropModalOpen(false);
    setRawAvatarFile(null);
    await updateAvatar(croppedFile);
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
        width={440}
        styles={modalStyles}
      >
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={handlePickAvatar}
        />

        {/* Thanh tiêu đề tùy biến gọn gàng, không có viền focus thừa */}
        <div className="h-50 px-18 flex items-center justify-between border-b border-gray-100 bg-white">
          <div className="flex items-center gap-8 min-w-0">
            {mode === 'edit' && (
              <button
                type="button"
                onClick={() => setMode('view')}
                disabled={loading}
                className="w-28 h-28 -ml-6 rounded-full flex items-center justify-center text-gray-600 hover:bg-gray-100 hover:text-gray-900 cursor-pointer transition-colors outline-none"
                title="Quay lại"
              >
                <ArrowLeft size={17} strokeWidth={2} />
              </button>
            )}
            <span className="text-[15.5px] font-semibold text-[#111827] tracking-[-0.01em] truncate">
              {mode === 'edit' ? 'Cập nhật thông tin cá nhân' : 'Thông tin tài khoản'}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-30 h-30 -mr-4 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100 hover:text-gray-800 cursor-pointer transition-colors outline-none"
            title="Đóng"
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        {mode === 'view' ? (
          <div>
            {/* Ảnh bìa đồng bộ màu thương hiệu + Avatar nổi bật kiểu Zalo PC */}
            <div
              className="h-108 relative overflow-hidden"
              style={{
                background: 'linear-gradient(125deg, #00584C 0%, #007E6E 55%, #0D9684 100%)',
              }}
            >
              <div className="absolute -top-32 -right-24 w-160 h-160 rounded-full bg-white/8 pointer-events-none" />
              <div className="absolute -bottom-44 left-24 w-130 h-130 rounded-full bg-white/6 pointer-events-none" />
            </div>

            <div className="px-20 pb-18 bg-white">
              <div className="flex items-start gap-14">
                <div className="relative -mt-42 shrink-0">
                  <div
                    onClick={() => !loading && avatarInputRef.current?.click()}
                    className="w-84 h-84 rounded-full border-[3.5px] border-white bg-white shadow-[0_4px_14px_rgba(0,0,0,0.14)] overflow-hidden cursor-pointer group relative"
                    title="Đổi ảnh đại diện"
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
                        size="78"
                        round={true}
                        maxInitials={2}
                        color="var(--color-primary)"
                      />
                    )}
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                      <Camera
                        size={20}
                        className="text-white opacity-0 group-hover:opacity-100 transition-opacity"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => avatarInputRef.current?.click()}
                    className="absolute bottom-0 right-0 w-28 h-28 rounded-full bg-white border border-gray-200/90 shadow-sm text-gray-700 hover:text-primary hover:border-primary/40 flex items-center justify-center cursor-pointer transition-colors"
                    title="Đổi ảnh đại diện"
                  >
                    <Camera size={14} strokeWidth={2} />
                  </button>
                </div>

                <div className="pt-10 min-w-0 flex-1">
                  <div className="flex items-center gap-6">
                    <h3 className="m-0 text-[18px] font-semibold text-[#111827] truncate leading-tight">
                      {displayName}
                    </h3>
                    <button
                      type="button"
                      onClick={enterEditMode}
                      className="w-26 h-26 rounded-full flex items-center justify-center text-gray-400 hover:text-[#111827] hover:bg-gray-100 cursor-pointer transition-colors shrink-0"
                      title="Chỉnh sửa thông tin"
                    >
                      <Pencil size={14} strokeWidth={2} />
                    </button>
                  </div>
                  {user?.username && (
                    <div className="text-[13px] text-[#6B7280] leading-snug mt-2 truncate">
                      @{user.username}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Thanh ngăn cách nhẹ kiểu Zalo PC */}
            <div className="h-6 bg-[#F3F4F6] border-y border-gray-200/50" />

            {/* Khối Thông tin cá nhân */}
            <div className="px-20 py-18 bg-white">
              <div className="text-[13.5px] font-semibold text-[#111827] mb-14">
                Thông tin cá nhân
              </div>

              <div className="flex flex-col gap-12 text-[13.5px]">
                <div className="flex items-center gap-12 group">
                  <span className="w-126 shrink-0 flex items-center gap-8 text-[#6B7280]">
                    <AtSign size={15} className="text-gray-400 shrink-0" />
                    <span>Tên đăng nhập</span>
                  </span>
                  <span className="flex-1 min-w-0 text-[#111827] truncate">
                    {user?.username || '—'}
                  </span>
                  {user?.username && (
                    <button
                      type="button"
                      onClick={() => handleCopy('username', user.username, 'tên đăng nhập')}
                      className="w-24 h-24 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 opacity-0 group-hover:opacity-100 transition-all cursor-pointer shrink-0"
                      title="Sao chép tên đăng nhập"
                    >
                      {copiedField === 'username' ? (
                        <Check size={14} className="text-emerald-600" />
                      ) : (
                        <Copy size={13.5} />
                      )}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-12 group">
                  <span className="w-126 shrink-0 flex items-center gap-8 text-[#6B7280]">
                    <Mail size={15} className="text-gray-400 shrink-0" />
                    <span>Email</span>
                  </span>
                  <span className="flex-1 min-w-0 text-[#111827] truncate">
                    {user?.email || '—'}
                  </span>
                  {user?.email && (
                    <button
                      type="button"
                      onClick={() => handleCopy('email', user.email, 'email')}
                      className="w-24 h-24 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 opacity-0 group-hover:opacity-100 transition-all cursor-pointer shrink-0"
                      title="Sao chép email"
                    >
                      {copiedField === 'email' ? (
                        <Check size={14} className="text-emerald-600" />
                      ) : (
                        <Copy size={13.5} />
                      )}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-12">
                  <span className="w-126 shrink-0 flex items-center gap-8 text-[#6B7280]">
                    <Phone size={15} className="text-gray-400 shrink-0" />
                    <span>Số điện thoại</span>
                  </span>
                  <span
                    className={`flex-1 min-w-0 truncate ${
                      user?.phone ? 'text-[#111827]' : 'text-gray-400'
                    }`}
                  >
                    {user?.phone || 'Chưa cập nhật'}
                  </span>
                </div>

                <div className="flex items-start gap-12">
                  <span className="w-126 shrink-0 flex items-center gap-8 text-[#6B7280] pt-1">
                    <FileText size={15} className="text-gray-400 shrink-0" />
                    <span>Giới thiệu</span>
                  </span>
                  <span
                    className={`flex-1 min-w-0 whitespace-pre-wrap wrap-break-words leading-relaxed ${
                      user?.bio ? 'text-[#111827]' : 'text-gray-400'
                    }`}
                  >
                    {user?.bio || 'Chưa có giới thiệu'}
                  </span>
                </div>
              </div>
            </div>

            {/* Footer đồng bộ tông màu thương hiệu */}
            <div className="px-20 py-14 border-t border-gray-100 bg-[#FAFAFB]">
              <button
                type="button"
                onClick={enterEditMode}
                disabled={loading}
                className="w-full h-40 rounded-[9px] flex items-center justify-center gap-8 text-[14px] font-normal bg-[#E3F5F2] text-[#00695C] hover:bg-[#D5EFEA] active:bg-[#C6E8E1] border border-[#CFE8E3]/80 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Pencil size={15} strokeWidth={1.8} />
                <span>Cập nhật thông tin</span>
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
            <div className="px-20 pt-16 pb-28">
              <Form.Item
                name="displayName"
                label={<span className="text-[13px] text-gray-700">Tên hiển thị</span>}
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
                  className="h-38! rounded-8!"
                  disabled={loading}
                />
              </Form.Item>

              <Form.Item
                name="phone"
                label={<span className="text-[13px] text-gray-700">Số điện thoại</span>}
                rules={[
                  {
                    pattern: /^$|^[0-9+\-\s]{8,20}$/,
                    message: 'Số điện thoại không đúng định dạng.',
                  },
                ]}
              >
                <Input
                  placeholder="Nhập số điện thoại (tùy chọn)"
                  className="h-38! rounded-8!"
                  disabled={loading}
                />
              </Form.Item>

              <Form.Item
                name="bio"
                label={<span className="text-[13px] text-gray-700">Giới thiệu</span>}
                rules={[{ max: 500, message: 'Giới thiệu tối đa 500 ký tự.' }]}
              >
                <Input.TextArea
                  rows={3}
                  maxLength={500}
                  showCount
                  placeholder="Viết vài dòng giới thiệu về bạn..."
                  className="rounded-8!"
                  disabled={loading}
                />
              </Form.Item>
            </div>

            <div className="px-20 py-14 border-t border-gray-100 bg-[#FAFAFB] flex items-center justify-end gap-8">
              <Button
                onClick={() => setMode('view')}
                disabled={loading}
                className="h-38! px-16! rounded-8! shadow-none!"
              >
                Hủy
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
                className="h-38! px-20! rounded-8! shadow-none!"
              >
                Lưu thay đổi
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
      width={420}
      styles={modalStyles}
    >
      <div className="h-50 px-18 flex items-center justify-between border-b border-gray-100 bg-white">
        <span className="text-[15.5px] font-semibold text-[#111827] tracking-[-0.01em]">
          Đổi mật khẩu
        </span>
        <button
          type="button"
          onClick={onClose}
          className="w-30 h-30 -mr-4 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100 hover:text-gray-800 cursor-pointer transition-colors outline-none"
          title="Đóng"
        >
          <X size={18} strokeWidth={2} />
        </button>
      </div>

      <Form
        form={form}
        layout="vertical"
        onFinish={handleSubmit}
        className="[&_.ant-form-item]:mb-14! [&_.ant-form-item:last-child]:mb-0! [&_.ant-form-item-label]:pb-4!"
      >
        <div className="px-20 pt-16 pb-18">
          <Form.Item
            name="currentPassword"
            label={<span className="text-[13px] text-gray-700">Mật khẩu hiện tại</span>}
            rules={[{ required: true, message: 'Vui lòng nhập mật khẩu hiện tại.' }]}
          >
            <Input.Password
              placeholder="Nhập mật khẩu hiện tại"
              className="h-38! rounded-8!"
              autoComplete="current-password"
              disabled={loading}
            />
          </Form.Item>

          <Form.Item
            name="newPassword"
            label={<span className="text-[13px] text-gray-700">Mật khẩu mới</span>}
            rules={[
              { required: true, message: 'Vui lòng nhập mật khẩu mới.' },
              { min: 6, message: 'Mật khẩu mới phải có ít nhất 6 ký tự.' },
              { max: 128, message: 'Mật khẩu tối đa 128 ký tự.' },
            ]}
          >
            <Input.Password
              placeholder="Tối thiểu 6 ký tự"
              className="h-38! rounded-8!"
              autoComplete="new-password"
              disabled={loading}
            />
          </Form.Item>

          <Form.Item
            name="confirmPassword"
            label={<span className="text-[13px] text-gray-700">Xác nhận mật khẩu mới</span>}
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
              className="h-38! rounded-8!"
              autoComplete="new-password"
              disabled={loading}
            />
          </Form.Item>
        </div>

        <div className="px-20 py-14 border-t border-gray-100 bg-[#FAFAFB] flex items-center justify-end gap-8">
          <Button
            onClick={onClose}
            disabled={loading}
            className="h-38! px-16! rounded-8! shadow-none!"
          >
            Hủy
          </Button>
          <Button
            type="primary"
            htmlType="submit"
            loading={loading}
            className="h-38! px-20! rounded-8! shadow-none!"
          >
            Đổi mật khẩu
          </Button>
        </div>
      </Form>
    </Modal>
  );
};
