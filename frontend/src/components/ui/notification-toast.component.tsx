import Avatar from 'react-avatar';
import { UserRoundPlus, X } from 'lucide-react';
import useNotificationStore from '@/stores/notification.store';

const NotificationToastStack = () => {
  const toasts = useNotificationStore((s) => s.toasts);
  const dismissToast = useNotificationStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed right-14 bottom-16 md:bottom-20 z-9998 flex flex-col gap-8 w-310 max-w-[calc(100vw-28px)] pointer-events-none select-none">
      {toasts.map((item) => (
        <div
          key={item.id}
          onClick={() => {
            dismissToast(item.id);
            item.onClick?.();
          }}
          className="pointer-events-auto bg-white border border-gray-200/90 rounded-xl px-12 py-10 shadow-[0_10px_28px_rgba(15,23,42,0.14),0_2px_6px_rgba(15,23,42,0.06)] flex items-center gap-10 cursor-pointer hover:bg-[#F9FAFB] transition-colors"
        >
          <div className="shrink-0">
            {item.avatarUrl ? (
              <img
                src={item.avatarUrl}
                alt={item.title}
                className="w-40 h-40 rounded-full object-cover border border-black/5"
              />
            ) : item.type === 'friend_request' || item.type === 'friend_accepted' ? (
              <div className="w-40 h-40 rounded-full bg-primary/12 text-primary flex items-center justify-center">
                <UserRoundPlus size={18} strokeWidth={1.8} />
              </div>
            ) : (
              <Avatar
                name={item.title}
                size="40"
                round={true}
                maxInitials={2}
                color="var(--color-primary)"
              />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-medium text-[#18202A] truncate leading-snug">
              {item.title}
            </div>
            <div className="text-[12.5px] font-[450] text-[#4B5563] truncate leading-snug mt-2">
              {item.body}
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dismissToast(item.id);
            }}
            aria-label="Đóng thông báo"
            className="shrink-0 w-24 h-24 rounded-full text-[#5C6672] hover:text-[#18202A] hover:bg-gray-100 flex items-center justify-center cursor-pointer transition-colors"
          >
            <X size={14} strokeWidth={1.65} />
          </button>
        </div>
      ))}
    </div>
  );
};

export default NotificationToastStack;
