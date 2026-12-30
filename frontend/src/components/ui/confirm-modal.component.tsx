import React, { useState } from 'react';
import { Modal } from 'antd';
import { X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  zIndex?: number;
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
}

const confirmModalStyles = {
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
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
  },
};

const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmText = 'Xác nhận',
  cancelText = 'Hủy',
  danger = false,
  zIndex,
  onCancel,
  onConfirm,
}) => {
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm();
      onCancel();
    } catch {
      // Lỗi đã được caller xử lý và hiển thị thông báo
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={submitting ? undefined : onCancel}
      centered
      destroyOnHidden
      closable={false}
      title={null}
      footer={null}
      width={384}
      zIndex={zIndex}
      styles={confirmModalStyles}
    >
      <div className="bg-white font-sans">
        {/* Thanh tiêu đề phẳng, tinh tế */}
        <div className="h-46 px-16 flex items-center justify-between border-b border-[#E5E7EB]">
          <h3 className="m-0 text-[15px] font-[520] text-[#18202A] truncate pr-8">{title}</h3>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Đóng"
            className="w-28 h-28 -mr-4 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#18202A] cursor-pointer transition-colors disabled:opacity-40"
          >
            <X size={17} strokeWidth={1.65} />
          </button>
        </div>

        {/* Nội dung mô tả */}
        <div className="px-16 py-16 text-[13.5px] font-[450] text-[#4B5563] leading-[1.55]">
          {description}
        </div>

        {/* Thanh nút hành động phẳng */}
        <div className="px-16 py-12 border-t border-[#E5E7EB] bg-[#FAFAFB] flex items-center justify-end gap-8">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="h-34 px-14 rounded-lg border border-[#D8DEE6] bg-white hover:bg-[#F3F4F6] text-[13px] font-medium text-[#18202A] cursor-pointer transition-colors disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className={`h-34 px-16 rounded-lg text-[13px] font-medium text-white inline-flex items-center justify-center gap-6 cursor-pointer transition-colors disabled:opacity-60 ${
              danger
                ? 'bg-[#C83232] hover:bg-[#B22929]'
                : 'bg-primary hover:bg-primary/90'
            }`}
          >
            {submitting && (
              <span className="w-12 h-12 rounded-full border-[1.5px] border-white/85 border-t-transparent animate-spin shrink-0" />
            )}
            <span>{confirmText}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default ConfirmModal;
