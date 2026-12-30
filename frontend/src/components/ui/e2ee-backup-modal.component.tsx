import React, { useEffect, useState } from 'react';
import { Button, Form, Input, Modal } from 'antd';
import { X } from 'lucide-react';
import useAuthenticationStore from '@/stores/authentication.store';
import ConfirmModal from './confirm-modal.component';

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

const formatBackupDate = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${min}, ${dd}/${mm}/${yyyy}`;
};

interface BackupFormValues {
  pin: string;
  confirmPin: string;
}

interface E2EEBackupModalProps {
  open: boolean;
  onClose: () => void;
}

export const E2EEBackupModal: React.FC<E2EEBackupModalProps> = ({ open, onClose }) => {
  const loading = useAuthenticationStore((s) => s.loading);
  const hasE2eeBackup = useAuthenticationStore((s) => s.hasE2eeBackup);
  const e2eeBackupUpdatedAt = useAuthenticationStore((s) => s.e2eeBackupUpdatedAt);
  const backupE2eeKey = useAuthenticationStore((s) => s.backupE2eeKey);
  const deleteE2eeBackup = useAuthenticationStore((s) => s.deleteE2eeBackup);

  const [form] = Form.useForm<BackupFormValues>();

  useEffect(() => {
    if (!open) {
      form.resetFields();
    }
  }, [open, form]);

  const handleSubmit = async (values: BackupFormValues) => {
    const ok = await backupE2eeKey(values.pin.trim());
    if (ok) {
      form.resetFields();
      onClose();
    }
  };

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const confirmDelete = () => {
    setConfirmDeleteOpen(true);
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
      <div className="h-50 px-20 flex items-center justify-between border-b border-gray-100 bg-white">
        <span className="text-[15.5px] font-[520] text-[#18202A]">
          Sao lưu tin nhắn mã hóa
        </span>
        <button
          type="button"
          onClick={onClose}
          className="w-30 h-30 -mr-4 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-gray-100 hover:text-[#18202A] cursor-pointer transition-colors outline-none"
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
        <div className="px-20 pt-16 pb-18">
          {/* Dòng trạng thái tối giản, không khung màu hay icon rườm rà */}
          <div className="pb-14 mb-14 border-b border-gray-100 flex items-baseline justify-between gap-12 text-[13px] font-[450]">
            <span className="text-[#4B5563]">Trạng thái</span>
            <div className="text-right">
              <span className={hasE2eeBackup ? 'font-medium text-[#007E6E]' : 'text-[#4B5563]'}>
                {hasE2eeBackup ? 'Đang bật' : 'Chưa bật'}
              </span>
              {hasE2eeBackup && e2eeBackupUpdatedAt && (
                <div className="text-[12px] text-[#5C6672] mt-1">
                  Cập nhật lúc {formatBackupDate(e2eeBackupUpdatedAt)}
                </div>
              )}
            </div>
          </div>

          <p className="text-[13px] font-[450] text-[#4B5563] leading-relaxed mb-16">
            Dùng mã PIN 6 chữ số để khôi phục lịch sử tin nhắn khi đăng nhập trên thiết bị khác. Mã
            PIN chỉ được xử lý trên máy của bạn và không lưu trên máy chủ.
          </p>

          <Form.Item
            name="pin"
            label={
              <span className="text-[13px] font-[450] text-[#374151]">
                {hasE2eeBackup ? 'Mã PIN mới (6 chữ số)' : 'Mã PIN khôi phục (6 chữ số)'}
              </span>
            }
            rules={[
              { required: true, message: 'Vui lòng nhập đủ 6 chữ số.' },
              { pattern: /^\d{6}$/, message: 'Mã PIN phải gồm đúng 6 chữ số.' },
            ]}
          >
            <Input.OTP
              length={6}
              mask="•"
              size="large"
              inputMode="numeric"
              formatter={(str) => str.replace(/\D/g, '')}
              disabled={loading}
            />
          </Form.Item>

          <Form.Item
            name="confirmPin"
            label={<span className="text-[13px] font-[450] text-[#374151]">Nhập lại mã PIN</span>}
            dependencies={['pin']}
            rules={[
              { required: true, message: 'Vui lòng nhập lại mã PIN.' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('pin') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error('Mã PIN xác nhận không khớp.'));
                },
              }),
            ]}
          >
            <Input.OTP
              length={6}
              mask="•"
              size="large"
              inputMode="numeric"
              formatter={(str) => str.replace(/\D/g, '')}
              disabled={loading}
            />
          </Form.Item>
        </div>

        <div className="px-20 py-14 border-t border-gray-100 bg-[#FAFAFB] flex items-center justify-between gap-8">
          <div>
            {hasE2eeBackup && (
              <button
                type="button"
                onClick={confirmDelete}
                disabled={loading}
                className="text-[13px] text-red-600 hover:underline underline-offset-4 cursor-pointer disabled:opacity-50"
              >
                Xóa bản sao lưu
              </button>
            )}
          </div>

          <div className="flex items-center gap-8">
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
              {hasE2eeBackup ? 'Cập nhật mã PIN' : 'Bật sao lưu'}
            </Button>
          </div>
        </div>
      </Form>
      <ConfirmModal
        open={confirmDeleteOpen}
        title="Xóa bản sao lưu khóa mã hóa"
        description="Nếu xóa bản sao lưu, khi đăng nhập trên thiết bị mới hoặc xóa dữ liệu trình duyệt, bạn sẽ không thể đọc lại các tin nhắn đã mã hóa trước đó."
        confirmText="Xóa sao lưu"
        danger
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={async () => {
          await deleteE2eeBackup();
        }}
      />
    </Modal>
  );
};

interface E2EERestoreModalProps {
  open: boolean;
  onClose: () => void;
}

export const E2EERestoreModal: React.FC<E2EERestoreModalProps> = ({ open, onClose }) => {
  const loading = useAuthenticationStore((s) => s.loading);
  const restoreE2eeKey = useAuthenticationStore((s) => s.restoreE2eeKey);
  const resetE2eeKey = useAuthenticationStore((s) => s.resetE2eeKey);

  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showResetWarning, setShowResetWarning] = useState(false);

  useEffect(() => {
    if (open) {
      setPin('');
      setErrorMsg(null);
      setShowResetWarning(false);
    }
  }, [open]);

  const handleRestore = async () => {
    if (!/^\d{6}$/.test(pin)) {
      setErrorMsg('Vui lòng nhập đủ 6 chữ số mã PIN.');
      return;
    }
    setErrorMsg(null);
    const res = await restoreE2eeKey(pin);
    if (res.ok) {
      onClose();
    } else {
      setErrorMsg(res.message || 'Mã PIN khôi phục không chính xác.');
      setPin('');
    }
  };

  const handleResetKey = async () => {
    const ok = await resetE2eeKey();
    if (ok) {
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
      maskClosable={false}
      title={null}
      footer={null}
      width={420}
      styles={modalStyles}
    >
      <div className="h-50 px-20 flex items-center justify-between border-b border-gray-100 bg-white">
        <span className="text-[15.5px] font-[520] text-[#18202A]">
          Khôi phục tin nhắn mã hóa
        </span>
        <button
          type="button"
          onClick={onClose}
          className="w-30 h-30 -mr-4 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-gray-100 hover:text-[#18202A] cursor-pointer transition-colors outline-none"
          title="Để sau"
        >
          <X size={18} strokeWidth={1.65} />
        </button>
      </div>

      <div className="px-20 pt-16 pb-18">
        <p className="text-[13px] font-[450] text-[#4B5563] leading-relaxed mb-16">
          Thiết bị này chưa có khóa giải mã tin nhắn cũ. Nhập mã PIN 6 chữ số bạn đã sao lưu để đọc
          lại toàn bộ lịch sử trò chuyện.
        </p>

        <div className="mb-10">
          <div className="text-[13px] font-[450] text-[#374151] mb-6">Mã PIN khôi phục</div>
          <Input.OTP
            length={6}
            mask="•"
            size="large"
            inputMode="numeric"
            formatter={(str) => str.replace(/\D/g, '')}
            value={pin}
            onChange={(val) => {
              setPin(val);
              if (errorMsg) setErrorMsg(null);
            }}
            disabled={loading}
          />
          {errorMsg && <div className="text-[12.5px] text-red-600 mt-8">{errorMsg}</div>}
        </div>

        <Button
          type="primary"
          block
          loading={loading}
          onClick={handleRestore}
          disabled={pin.length < 6}
          className="h-40! mt-12! rounded-8! shadow-none!"
        >
          Khôi phục
        </Button>

        <div className="mt-16 pt-14 border-t border-gray-100">
          {!showResetWarning ? (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setShowResetWarning(true)}
                className="text-[13px] font-[450] text-[#4B5563] hover:text-[#18202A] hover:underline underline-offset-4 cursor-pointer"
              >
                Quên mã PIN?
              </button>
            </div>
          ) : (
            <div className="text-[12.5px] text-[#4B5563] leading-relaxed">
              <p className="m-0 mb-10">
                Nếu tạo khóa mới, bạn sẽ không thể đọc lại các tin nhắn đã mã hóa trước đây, nhưng
                vẫn nhắn tin bình thường kể từ bây giờ.
              </p>
              <div className="flex items-center justify-end gap-8">
                <Button
                  size="small"
                  onClick={() => setShowResetWarning(false)}
                  disabled={loading}
                  className="shadow-none!"
                >
                  Quay lại
                </Button>
                <Button
                  size="small"
                  danger
                  type="primary"
                  loading={loading}
                  onClick={handleResetKey}
                  className="shadow-none!"
                >
                  Tạo khóa mới
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
