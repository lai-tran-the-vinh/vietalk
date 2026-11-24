import React, { useEffect, useMemo, useState } from 'react';
import EmojiPicker, { EmojiStyle, Theme, type EmojiClickData } from 'emoji-picker-react';
import { Input, Spin, Tooltip } from 'antd';
import {
  ClockCircleOutlined,
  CloseOutlined,
  FireOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  GIPHY_API_KEY,
  getRecentStickers,
  saveRecentSticker,
  searchGiphyStickers,
  STICKER_PACKS,
  type StickerItem,
} from '@/data/stickers.data';
import { removeAccents } from '@/helpers/text.helper';

export type PickerTab = 'sticker' | 'emoji';

interface EmojiStickerPickerProps {
  open: boolean;
  activeTab: PickerTab;
  onTabChange: (tab: PickerTab) => void;
  onSelectEmoji: (emoji: string) => void;
  onSelectSticker: (sticker: StickerItem) => void;
  onClose: () => void;
  anchorAlign?: 'left' | 'right';
}

const EmojiStickerPicker: React.FC<EmojiStickerPickerProps> = ({
  open,
  activeTab,
  onTabChange,
  onSelectEmoji,
  onSelectSticker,
  onClose,
  anchorAlign = 'left',
}) => {
  const [selectedPackId, setSelectedPackId] = useState<string>(STICKER_PACKS[0].id);
  const [searchQuery, setSearchQuery] = useState('');
  const [recentStickers, setRecentStickers] = useState<StickerItem[]>(() => getRecentStickers());
  const [giphyStickers, setGiphyStickers] = useState<StickerItem[]>([]);
  const [giphyLoading, setGiphyLoading] = useState(false);

  // Đóng bằng phím Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Tải lại danh sách gần đây khi mở bảng
  useEffect(() => {
    if (open) {
      setRecentStickers(getRecentStickers());
    }
  }, [open]);

  // Gọi Giphy Stickers API (chỉ khi có VITE_GIPHY_API_KEY)
  useEffect(() => {
    if (!open || activeTab !== 'sticker' || !GIPHY_API_KEY) return;
    const shouldFetch = selectedPackId === 'giphy' || searchQuery.trim().length > 0;
    if (!shouldFetch) return;

    let cancelled = false;
    setGiphyLoading(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchGiphyStickers(searchQuery);
        if (!cancelled) setGiphyStickers(results);
      } catch {
        if (!cancelled) setGiphyStickers([]);
      } finally {
        if (!cancelled) setGiphyLoading(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, activeTab, selectedPackId, searchQuery]);

  const displayedStickers = useMemo(() => {
    const normalized = removeAccents(searchQuery.trim().toLowerCase());
    if (normalized) {
      const localMatches = STICKER_PACKS.flatMap((pack) => pack.stickers).filter((s) => {
        const inLabel = removeAccents(s.label.toLowerCase()).includes(normalized);
        const inKeywords = s.keywords.some((kw) => kw.includes(normalized));
        return inLabel || inKeywords;
      });
      return GIPHY_API_KEY ? [...localMatches, ...giphyStickers] : localMatches;
    }

    if (selectedPackId === 'recent') return recentStickers;
    if (selectedPackId === 'giphy') return giphyStickers;
    return STICKER_PACKS.find((p) => p.id === selectedPackId)?.stickers || [];
  }, [searchQuery, selectedPackId, recentStickers, giphyStickers]);

  if (!open) return null;

  const handleStickerClick = (sticker: StickerItem) => {
    const updatedRecent = saveRecentSticker(sticker);
    setRecentStickers(updatedRecent);
    onSelectSticker(sticker);
  };

  return (
    <div
      className={`w-full h-310 border-t border-gray-200 bg-white flex flex-col overflow-hidden select-none animate-in fade-in duration-150 md:absolute md:bottom-[calc(100%+8px)] md:w-360 md:h-420 md:rounded-xl md:border md:border-gray-200 md:shadow-[0_8px_28px_rgba(0,0,0,0.12)] md:z-50 ${
        anchorAlign === 'right' ? 'md:right-10' : 'md:left-10'
      }`}
    >
      {/* Header 2 tab STICKER | EMOJI */}
      <div className="flex items-center justify-between px-12 border-b border-gray-200 shrink-0 h-42">
        <div className="flex items-center gap-16 h-full">
          {(
            [
              { key: 'sticker', label: 'STICKER' },
              { key: 'emoji', label: 'EMOJI' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => onTabChange(tab.key)}
              className={`h-full px-4 text-[12px] font-semibold tracking-wide border-b-2 transition-colors cursor-pointer ${
                activeTab === tab.key
                  ? 'border-primary text-primary'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-28 h-28 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer transition-colors"
          title="Đóng"
        >
          <CloseOutlined style={{ fontSize: 13 }} />
        </button>
      </div>

      {/* Nội dung Tab STICKER */}
      {activeTab === 'sticker' ? (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Ô tìm kiếm sticker */}
          <div className="px-10 py-8 border-b border-gray-100 shrink-0">
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm sticker (cười, yêu, mèo, ok...)"
              prefix={<SearchOutlined className="text-gray-400" />}
              allowClear
              className="h-32! text-[13px]!"
            />
          </div>

          {/* Lưới sticker 4 cột */}
          <div className="flex-1 overflow-y-auto custom-scrollbar p-10 min-h-0">
            {giphyLoading && displayedStickers.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <Spin size="small" />
              </div>
            ) : displayedStickers.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-16 text-gray-400 text-[13px]">
                {selectedPackId === 'recent' && !searchQuery.trim()
                  ? 'Chưa có sticker nào được dùng gần đây'
                  : 'Không tìm thấy sticker phù hợp'}
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-8">
                {displayedStickers.map((sticker) => (
                  <button
                    key={sticker.id}
                    type="button"
                    onClick={() => handleStickerClick(sticker)}
                    title={sticker.label}
                    className="aspect-square rounded-xl p-6 hover:bg-gray-100 active:scale-95 flex items-center justify-center cursor-pointer transition-all group"
                  >
                    <img
                      src={sticker.url}
                      alt={sticker.label}
                      loading="lazy"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (img.src !== sticker.fallbackUrl) {
                          img.src = sticker.fallbackUrl;
                        }
                      }}
                      className="w-full h-full object-contain group-hover:scale-110 transition-transform duration-150 pointer-events-none"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Thanh chọn bộ sticker ở đáy bảng giống Zalo */}
          <div className="h-44 px-8 border-t border-gray-200 bg-gray-50/70 flex items-center gap-4 overflow-x-auto scrollbar-hide shrink-0">
            <Tooltip title="Dùng gần đây">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedPackId('recent');
                }}
                className={`w-34 h-34 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                  !searchQuery.trim() && selectedPackId === 'recent'
                    ? 'bg-primary/15 text-primary'
                    : 'text-gray-500 hover:bg-gray-200/70'
                }`}
              >
                <ClockCircleOutlined style={{ fontSize: 17 }} />
              </button>
            </Tooltip>

            {STICKER_PACKS.map((pack) => {
              const isActive = !searchQuery.trim() && selectedPackId === pack.id;
              return (
                <Tooltip key={pack.id} title={pack.name}>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedPackId(pack.id);
                    }}
                    className={`w-34 h-34 p-5 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      isActive ? 'bg-primary/15' : 'hover:bg-gray-200/70'
                    }`}
                  >
                    <img
                      src={pack.iconUrl}
                      alt={pack.name}
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (img.src !== pack.iconFallbackUrl) {
                          img.src = pack.iconFallbackUrl;
                        }
                      }}
                      className="w-full h-full object-contain pointer-events-none"
                    />
                  </button>
                </Tooltip>
              );
            })}

            {GIPHY_API_KEY && (
              <Tooltip title="Khám phá Giphy">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedPackId('giphy');
                  }}
                  className={`w-34 h-34 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    !searchQuery.trim() && selectedPackId === 'giphy'
                      ? 'bg-primary/15 text-primary'
                      : 'text-gray-500 hover:bg-gray-200/70'
                  }`}
                >
                  <FireOutlined style={{ fontSize: 17 }} />
                </button>
              </Tooltip>
            )}
          </div>
        </div>
      ) : (
        /* Nội dung Tab EMOJI */
        <div className="flex-1 min-h-0 overflow-hidden [&_.EmojiPickerReact]:border-none! [&_.EmojiPickerReact]:rounded-none!">
          <EmojiPicker
            width="100%"
            height="100%"
            theme={Theme.LIGHT}
            emojiStyle={EmojiStyle.NATIVE}
            searchPlaceholder="Tìm kiếm emoji..."
            previewConfig={{ showPreview: false }}
            lazyLoadEmojis={true}
            onEmojiClick={(emojiData: EmojiClickData) => onSelectEmoji(emojiData.emoji)}
          />
        </div>
      )}
    </div>
  );
};

export default EmojiStickerPicker;
