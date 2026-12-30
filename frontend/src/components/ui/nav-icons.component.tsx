import React, { useId } from 'react';
import { BookUser, MessageCircleMore, Newspaper, Search, Settings, UserRound } from 'lucide-react';

interface NavIconProps {
  filled?: boolean;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

/**
 * Bộ icon điều hướng đồng bộ hình học 100% với lucide-react (viewBox 24x24),
 * hỗ trợ 2 trạng thái: Outline khi chưa chọn và Filled (cắt nền bằng SVG mask) khi đang chọn.
 */
export const ChatNavIcon: React.FC<NavIconProps> = ({
  filled = false,
  size = 24,
  strokeWidth = 1.65,
  className,
}) => {
  const maskId = useId();

  if (!filled) {
    return <MessageCircleMore size={size} strokeWidth={strokeWidth} className={className} />;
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
          <circle cx="8" cy="12" r="1.25" fill="black" />
          <circle cx="12" cy="12" r="1.25" fill="black" />
          <circle cx="16" cy="12" r="1.25" fill="black" />
        </mask>
      </defs>
      <path
        d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="0.5"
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
  strokeWidth = 1.65,
  className,
}) => {
  const maskId = useId();

  if (!filled) {
    return <BookUser size={size} strokeWidth={strokeWidth} className={className} />;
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
          <circle cx="12" cy="7.8" r="2" fill="black" />
          <path
            d="M8.7 13.7a3.3 3.3 0 0 1 6.6 0"
            stroke="black"
            strokeWidth="1.65"
            strokeLinecap="round"
            fill="none"
          />
          {/* Đục khe trang giấy phía dưới gáy sách giống Lucide BookUser */}
          <path
            d="M6.5 18.6H18.4"
            stroke="black"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </mask>
      </defs>
      <path
        d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5A2.5 2.5 0 0 1 4 19.5Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="0.4"
        strokeLinejoin="round"
        mask={`url(#${maskId})`}
      />
    </svg>
  );
};

export const SettingsNavIcon: React.FC<NavIconProps> = ({
  filled = false,
  size = 24,
  strokeWidth = 1.65,
  className,
}) => {
  const maskId = useId();

  if (!filled) {
    return <Settings size={size} strokeWidth={strokeWidth} className={className} />;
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

export const FeedNavIcon: React.FC<NavIconProps> = ({
  filled = false,
  size = 24,
  strokeWidth = 1.65,
  className,
}) => {
  const maskId = useId();

  if (!filled) {
    return <Newspaper size={size} strokeWidth={strokeWidth} className={className} />;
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
          <rect x="6.5" y="7" width="5.5" height="5" rx="1" fill="black" />
          <path
            d="M14.5 8H17.5M14.5 11.5H17.5M6.5 15.5H17.5"
            stroke="black"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </mask>
      </defs>
      <path
        d="M4 20h15a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v13a2 2 0 0 1-1 1.73Z"
        fill="currentColor"
        mask={`url(#${maskId})`}
      />
      <path
        d="M4 20a2 2 0 0 1-2-2V9a1 1 0 0 1 1-1h2v10a2 2 0 0 1-1 2Z"
        fill="currentColor"
      />
    </svg>
  );
};

export const SearchNavIcon: React.FC<NavIconProps> = ({
  filled = false,
  size = 24,
  strokeWidth = 1.65,
  className,
}) => {
  const maskId = useId();

  if (!filled) {
    return <Search size={size} strokeWidth={strokeWidth} className={className} />;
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
          <circle cx="11" cy="11" r="4.2" fill="black" />
        </mask>
      </defs>
      <circle cx="11" cy="11" r="8.2" fill="currentColor" mask={`url(#${maskId})`} />
      <path
        d="m21 21-4.35-4.35"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const ProfileNavIcon: React.FC<NavIconProps> = ({
  filled = false,
  size = 24,
  strokeWidth = 1.65,
  className,
}) => {
  if (!filled) {
    return <UserRound size={size} strokeWidth={strokeWidth} className={className} />;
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
      <circle cx="12" cy="8" r="4.2" fill="currentColor" />
      <path
        d="M4.6 19.9C5.15 16.5 8.1 14.2 12 14.2s6.85 2.3 7.4 5.7a.9.9 0 0 1-.89 1.05H5.49a.9.9 0 0 1-.89-1.05Z"
        fill="currentColor"
      />
    </svg>
  );
};

interface StrokeIconProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
}

/**
 * Icon Tạo nhóm đồng bộ 100% nét vẽ Lucide UserRoundPlus + UsersRound (2 người kèm dấu +)
 */
export const UsersRoundPlusIcon: React.FC<StrokeIconProps> = ({
  size = 18,
  strokeWidth = 1.8,
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path d="M2 21a7.5 7.5 0 0 1 12.2-5.8" />
    <circle cx="9.5" cy="8" r="4.5" />
    <path d="M16 3.7a4.3 4.3 0 0 1 .4 8.3" />
    <path d="M16.4 12.2a7 7 0 0 1 2.8 1.9" />
    <path d="M19 16v6" />
    <path d="M22 19h-6" />
  </svg>
);
