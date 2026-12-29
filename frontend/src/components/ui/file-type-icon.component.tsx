import React from 'react';

interface FileTypeIconProps {
  fileName?: string;
  size?: number;
}

const getFileBadgeStyle = (fileName?: string): { bg: string; fold: string; label: string } => {
  const ext = (fileName?.split('.').pop() || '').toLowerCase();

  if (ext === 'pdf') return { bg: '#E53935', fold: '#B71C1C', label: 'PDF' };
  if (['doc', 'docx'].includes(ext)) return { bg: '#2B579A', fold: '#1B3A6B', label: 'W' };
  if (['xls', 'xlsx', 'csv'].includes(ext)) return { bg: '#1D6F42', fold: '#124D2C', label: 'X' };
  if (['ppt', 'pptx'].includes(ext)) return { bg: '#D24726', fold: '#9E3117', label: 'P' };
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext))
    return { bg: '#7E57C2', fold: '#512DA8', label: 'ZIP' };
  if (['mp3', 'wav', 'm4a', 'ogg', 'flac'].includes(ext))
    return { bg: '#EC407A', fold: '#AD1457', label: 'MP3' };
  if (['txt', 'md', 'rtf'].includes(ext)) return { bg: '#29B6F6', fold: '#0288D1', label: 'TXT' };
  if (['json', 'sql', 'js', 'ts', 'tsx', 'jsx', 'html', 'css', 'xml', 'ino', 'py'].includes(ext))
    return { bg: '#29B6F6', fold: '#0288D1', label: ext.toUpperCase().slice(0, 4) };

  const fallback = ext ? ext.toUpperCase().slice(0, 4) : 'FILE';
  return { bg: '#007E6E', fold: '#005A4E', label: fallback };
};

const FileTypeIcon: React.FC<FileTypeIconProps> = ({ fileName, size = 40 }) => {
  const { bg, fold, label } = getFileBadgeStyle(fileName);
  const width = Math.round(size * 0.86);
  const fontSize = label.length <= 1 ? 19 : label.length === 2 ? 14 : label.length === 3 ? 11.5 : 9.5;

  return (
    <svg
      width={width}
      height={size}
      viewBox="0 0 36 42"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 select-none"
    >
      {/* Thân file bo góc với góc trên phải bị gập */}
      <path
        d="M4 0H24L36 12V38C36 40.2091 34.2091 42 32 42H4C1.79086 42 0 40.2091 0 38V4C0 1.79086 1.79086 0 4 0Z"
        fill={bg}
      />
      {/* Mép góc gập phía trên bên phải */}
      <path d="M24 0L36 12H27C25.3431 12 24 10.6569 24 9V0Z" fill={fold} />
      {/* Chữ định dạng màu trắng nổi bật ở giữa */}
      <text
        x="18"
        y="29"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={fontSize}
        fontWeight="700"
        fontFamily="'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
      >
        {label}
      </text>
    </svg>
  );
};

export default FileTypeIcon;
