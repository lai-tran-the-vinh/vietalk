import React, { useEffect } from 'react';
import { Button, Form, Input, Modal } from 'antd';
import { X } from 'lucide-react';
import useAuthenticationStore from '@/stores/authentication.store';
import type {
  ChangePasswordPayload,
  UpdateProfilePayload,
} from '@/interfaces/authentication.interface';

const flatModalStyles = {
  container: {
    padding: 0,
    overflow: 'hidden',
    borderRadius: 10,
    boxShadow: 'none',
    border: '1px solid #E5E7EB',
  },
  body: {
    padding: 0,
  },
  mask: {
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
};

interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
  onUpdated?: () => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  open,
  onClose,
  onUpdated,
}) => {
  const user = useAuthenticationStore((s) => s.user);
  const loading = useAuthenticationStore((s) => s.loading);
  const updateProfile = useAuthenticationStore((s) => s.updateProfile);
  const [form] = Form.useForm<UpdateProfilePayload>();

  useEffect(() => {
    if (open) {
      form.setFieldsValue({
        displayName: user?.displayName || '',
        phone: user?.phone || '',
        bio: user?.bio || '',
      });
    }
  }, [open, user, form]);

  const handleSaveProfile = async (values: UpdateProfilePayload) => {
    const ok = await updateProfile({
      displayName: values.displayName.trim(),
      phone: values.phone?.trim() || '',
      bio: values.bio?.trim() || '',
    });
    if (ok) {
      onUpdated?.();
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onCancel={loading ? undefined : onClose}
      centered
      destroyOnHidden
      closable={false}
      title={null}
      footer={null}
      width={440}
      styles={flatModalStyles}
    >
      <div className="h-48 px-16 flex items-center justify-between border-b border-[#E5E7EB] bg-white">
        <span className="text-[15.5px] font-[520] text-[#18202A]">Chỉnh sửa hồ sơ</span>
        <button
          type="button"
          disabled={loading}
          onClick={onClose}
          className="w-28 h-28 -mr-4 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#18202A] cursor-pointer transition-colors outline-none disabled:opacity-40"
          title="Đóng"
        >
          <X size={17} strokeWidth={1.65} />
        </button>
      </div>

      <Form
        form={form}
        layout="vertical"
        onFinish={handleSaveProfile}
        className="[&_.ant-form-item]:mb-14! [&_.ant-form-item:last-child]:mb-0! [&_.ant-form-item-label]:pb-4!"
      >
        <div className="px-16 pt-16 pb-26 bg-white">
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

        <div className="px-16 py-12 border-t border-[#E5E7EB] bg-[#FAFAFB] flex items-center justify-end gap-8">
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
            Lưu thay đổi
          </Button>
        </div>
      </Form>
    </Modal>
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
      styles={flatModalStyles}
    >
      <div className="h-48 px-16 flex items-center justify-between border-b border-[#E5E7EB] bg-white">
        <span className="text-[15.5px] font-[520] text-[#18202A]">Đổi mật khẩu</span>
        <button
          type="button"
          onClick={onClose}
          className="w-28 h-28 -mr-4 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#18202A] cursor-pointer transition-colors outline-none"
          title="Đóng"
        >
          <X size={17} strokeWidth={1.65} />
        </button>
      </div>

      <Form
        form={form}
        layout="vertical"
        onFinish={handleSubmit}
        className="[&_.ant-form-item]:mb-14! [&_.ant-form-item:last-child]:mb-0! [&_.ant-form-item-label]:pb-4!"
      >
        <div className="px-16 pt-16 pb-18 bg-white">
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

        <div className="px-16 py-12 border-t border-[#E5E7EB] bg-[#FAFAFB] flex items-center justify-end gap-8">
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
