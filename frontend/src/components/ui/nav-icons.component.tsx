import React, { useId } from 'react';
import { BookUser, MessageCircleMore, Settings } from 'lucide-react';

interface NavIconProps {
  filled?: boolean;
  size?: number;
  className?: string;
}

/**
 * Bộ icon điều hướng đồng bộ hình học 100% với lucide-react (viewBox 24x24),
 * hỗ trợ 2 trạng thái: Outline khi chưa chọn và Filled (cắt nền bằng SVG mask) khi đang chọn.
 */
export const ChatNavIcon: React.FC<NavIconProps> = ({ filled = false, size = 24, className }) => {
  const maskId = useId();

  if (!filled) {
    return <MessageCircleMore size={size} strokeWidth={1.85} className={className} />;
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <mask id={maskId}>
          <rect width="24" height="24" fill="white" />
          <circle cx="8" cy="12" r="1.35" fill="black" />
          <circle cx="12" cy="12" r="1.35" fill="black" />
          <circle cx="16" cy="12" r="1.35" fill="black" />
        </mask>
      </defs>
      <path
        d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        mask={`url(#${maskId})`}
      />
    </svg>
  );
};

export const ContactsNavIcon: React.FC<NavIconProps> = ({
  filled = false,
  size = 24,
  className,
}) => {
  const maskId = useId();

  if (!filled) {
    return <BookUser size={size} strokeWidth={1.85} className={className} />;
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <mask id={maskId}>
          <rect width="24" height="24" fill="white" />
          {/* Đục nét hình người ở giữa bìa sổ */}
          <circle cx="12" cy="7.8" r="2.1" fill="black" />
          <path
            d="M8.7 13.7a3.3 3.3 0 0 1 6.6 0"
            stroke="black"
            strokeWidth="1.85"
            strokeLinecap="round"
            fill="none"
          />
          {/* Đục khe trang giấy phía dưới gáy sách giống Lucide BookUser */}
          <path
            d="M6.5 18.6H18.4"
            stroke="black"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </mask>
      </defs>
      <path
        d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5A2.5 2.5 0 0 1 4 19.5Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="0.8"
        strokeLinejoin="round"
        mask={`url(#${maskId})`}
      />
    </svg>
  );
};

export const SettingsNavIcon: React.FC<NavIconProps> = ({
  filled = false,
  size = 24,
  className,
}) => {
  const maskId = useId();

  if (!filled) {
    return <Settings size={size} strokeWidth={1.85} className={className} />;
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <mask id={maskId}>
          <rect width="24" height="24" fill="white" />
          <circle cx="12" cy="12" r="3.4" fill="black" />
        </mask>
      </defs>
      <path
        d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
        mask={`url(#${maskId})`}
      />
    </svg>
  );
};
