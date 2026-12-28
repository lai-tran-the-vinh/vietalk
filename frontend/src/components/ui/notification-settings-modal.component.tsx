import { useState } from 'react';
import { Modal, Switch } from 'antd';
import { Bell, Eye, Volume2 } from 'lucide-react';
import useNotificationStore from '@/stores/notification.store';

interface NotificationSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

const NotificationSettingsModal: React.FC<NotificationSettingsModalProps> = ({ open, onClose }) => {
  const desktopEnabled = useNotificationStore((s) => s.desktopEnabled);
  const soundEnabled = useNotificationStore((s) => s.soundEnabled);
  const showPreview = useNotificationStore((s) => s.showPreview);
  const permission = useNotificationStore((s) => s.permission);
  const isPushSubscribed = useNotificationStore((s) => s.isPushSubscribed);
  const swWarning = useNotificationStore((s) => s.swWarning);
  const pushBusy = useNotificationStore((s) => s.pushBusy);

  const setDesktopEnabled = useNotificationStore((s) => s.setDesktopEnabled);
  const setSoundEnabled = useNotificationStore((s) => s.setSoundEnabled);
  const setShowPreview = useNotificationStore((s) => s.setShowPreview);
  const sendTestNotification = useNotificationStore((s) => s.sendTestNotification);

  const [testing, setTesting] = useState(false);

  const handleTest = async () => {
    setTesting(true);
    try {
      await sendTestNotification();
    } finally {
      setTesting(false);
    }
  };

  const desktopStatusText = (() => {
    if (permission === 'unsupported') return 'Trình duyệt không hỗ trợ thông báo hệ thống';
    if (permission === 'denied') return 'Quyền thông báo đang bị chặn trên trình duyệt';
    if (!desktopEnabled) return 'Đang tắt thông báo đẩy trên thiết bị này';
    if (isPushSubscribed) return 'Đang bật (nhận được cả khi đã tắt tab)';
    if (permission === 'granted') return 'Đang bật khi mở trình duyệt';
    return 'Nhận thông báo khi có tin nhắn, kết bạn hoặc cuộc gọi';
  })();

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={420}
      title={<span className="text-[16px] font-semibold text-[#111827]">Cài đặt thông báo</span>}
      styles={{
        body: { paddingTop: 8, paddingBottom: 4 },
      }}
    >
      <div className="divide-y divide-gray-100 select-none">
        {/* Thông báo đẩy / Desktop */}
        <div className="py-12 flex items-start justify-between gap-14">
          <div className="flex items-start gap-10 min-w-0">
            <Bell size={17} strokeWidth={1.8} className="text-gray-500 mt-2 shrink-0" />
            <div className="min-w-0">
              <div className="text-[14px] font-normal text-[#111827]">Thông báo trên thiết bị</div>
              <div className="text-[12.5px] text-[#6B7280] mt-2 leading-snug">
                {desktopStatusText}
              </div>
              {swWarning && desktopEnabled && (
                <div className="text-[12px] text-[#B45309] mt-4 leading-snug">{swWarning}</div>
              )}
            </div>
          </div>
          <Switch
            checked={desktopEnabled && permission === 'granted'}
            loading={pushBusy}
            disabled={permission === 'unsupported'}
            onChange={(checked) => void setDesktopEnabled(checked)}
          />
        </div>

        {/* Âm thanh thông báo */}
        <div className="py-12 flex items-center justify-between gap-14">
          <div className="flex items-start gap-10 min-w-0">
            <Volume2 size={17} strokeWidth={1.8} className="text-gray-500 mt-2 shrink-0" />
            <div className="min-w-0">
              <div className="text-[14px] font-normal text-[#111827]">Âm thanh thông báo</div>
              <div className="text-[12.5px] text-[#6B7280] mt-2 leading-snug">
                Phát tiếng chuông nhẹ khi có tin nhắn hoặc lời mời mới
              </div>
            </div>
          </div>
          <Switch checked={soundEnabled} onChange={setSoundEnabled} />
        </div>

        {/* Xem trước nội dung */}
        <div className="py-12 flex items-center justify-between gap-14">
          <div className="flex items-start gap-10 min-w-0">
            <Eye size={17} strokeWidth={1.8} className="text-gray-500 mt-2 shrink-0" />
            <div className="min-w-0">
              <div className="text-[14px] font-normal text-[#111827]">Hiển thị nội dung xem trước</div>
              <div className="text-[12.5px] text-[#6B7280] mt-2 leading-snug">
                Tắt để ẩn nội dung tin nhắn trên popup thông báo
              </div>
            </div>
          </div>
          <Switch checked={showPreview} onChange={setShowPreview} />
        </div>
      </div>

      <div className="mt-12 pt-12 border-t border-gray-100 flex items-center justify-end gap-8">
        <button
          type="button"
          disabled={testing}
          onClick={() => void handleTest()}
          className="h-34 px-14 rounded-8 border border-gray-200 bg-white hover:bg-gray-50 text-[13px] text-[#374151] cursor-pointer transition-colors disabled:opacity-50"
        >
          {testing ? 'Đang gửi...' : 'Gửi thông báo thử'}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="h-34 px-16 rounded-8 bg-primary hover:opacity-90 text-[13px] text-white cursor-pointer transition-opacity"
        >
          Xong
        </button>
      </div>
    </Modal>
  );
};

export default NotificationSettingsModal;
