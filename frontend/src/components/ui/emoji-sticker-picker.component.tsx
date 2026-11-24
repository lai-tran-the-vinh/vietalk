import React, { useEffect, useMemo } from 'react';
import EmojiPicker, { EmojiStyle, Theme, type EmojiClickData } from 'emoji-picker-react';
import { Input, Spin, Tooltip } from 'antd';
import {
  ClockCircleOutlined,
  CloseOutlined,
  FireOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { STICKER_PACKS } from '@/data/stickers.data';
import { GIPHY_API_KEY } from '@/services/sticker.service';
import useStickerStore from '@/stores/sticker.store';
import type { StickerItem } from '@/interfaces/sticker.interface';
import { removeAccents } from '@/helpers/text.helper';

interface EmojiStickerPickerProps {
  onSelectEmoji: (emoji: string) => void;
  onSelectSticker: (sticker: StickerItem) => void;
}

const EmojiStickerPicker: React.FC<EmojiStickerPickerProps> = ({
  onSelectEmoji,
  onSelectSticker,
}) => {
  const pickerOpen = useStickerStore((s) => s.pickerOpen);
  const pickerTab = useStickerStore((s) => s.pickerTab);
  const pickerAnchor = useStickerStore((s) => s.pickerAnchor);
  const selectedPackId = useStickerStore((s) => s.selectedPackId);
  const searchQuery = useStickerStore((s) => s.searchQuery);
  const recentStickers = useStickerStore((s) => s.recentStickers);
  const giphyStickers = useStickerStore((s) => s.giphyStickers);
  const giphyLoading = useStickerStore((s) => s.giphyLoading);

  const closePicker = useStickerStore((s) => s.closePicker);
  const setPickerTab = useStickerStore((s) => s.setPickerTab);
  const setSelectedPackId = useStickerStore((s) => s.setSelectedPackId);
  const setSearchQuery = useStickerStore((s) => s.setSearchQuery);
  const addRecentSticker = useStickerStore((s) => s.addRecentSticker);
  const fetchGiphyStickers = useStickerStore((s) => s.fetchGiphyStickers);

  // Đóng bằng phím Escape
  useEffect(() => {
    if (!pickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePicker();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickerOpen, closePicker]);

  // Gọi Giphy Stickers API qua store (chỉ khi có VITE_GIPHY_API_KEY)
  useEffect(() => {
    if (!pickerOpen || pickerTab !== 'sticker' || !GIPHY_API_KEY) return;
    const shouldFetch = selectedPackId === 'giphy' || searchQuery.trim().length > 0;
    if (!shouldFetch) return;

    const timer = setTimeout(() => {
      fetchGiphyStickers(searchQuery);
    }, 350);

    return () => clearTimeout(timer);
  }, [pickerOpen, pickerTab, selectedPackId, searchQuery, fetchGiphyStickers]);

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

  if (!pickerOpen) return null;

  const handleStickerClick = (sticker: StickerItem) => {
    addRecentSticker(sticker);
    onSelectSticker(sticker);
  };

  return (
    <div
      className={`w-full h-310 border-t border-gray-200 bg-white flex flex-col overflow-hidden select-none animate-in fade-in duration-150 md:absolute md:bottom-[calc(100%+8px)] md:w-360 md:h-420 md:rounded-xl md:border md:border-gray-200 md:shadow-[0_8px_28px_rgba(0,0,0,0.12)] md:z-50 ${
        pickerAnchor === 'right' ? 'md:right-10' : 'md:left-10'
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
              onClick={() => setPickerTab(tab.key)}
              className={`h-full px-4 text-[12px] font-semibold tracking-wide border-b-2 transition-colors cursor-pointer ${
                pickerTab === tab.key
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
          onClick={closePicker}
          className="w-28 h-28 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer transition-colors"
          title="Đóng"
        >
          <CloseOutlined style={{ fontSize: 13 }} />
        </button>
      </div>

      {/* Nội dung Tab STICKER */}
      {pickerTab === 'sticker' ? (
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
                onClick={() => setSelectedPackId('recent')}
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
                    onClick={() => setSelectedPackId(pack.id)}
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
                  onClick={() => setSelectedPackId('giphy')}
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
