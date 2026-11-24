export interface StickerItem {
  id: string;
  url: string;
  fallbackUrl: string;
  label: string;
  keywords: string[];
}

export interface StickerPack {
  id: string;
  name: string;
  iconUrl: string;
  iconFallbackUrl: string;
  stickers: StickerItem[];
}

export type PickerTab = 'sticker' | 'emoji';
export type PickerAnchor = 'left' | 'right';

export interface StickerStoreInterface {
  pickerOpen: boolean;
  pickerTab: PickerTab;
  pickerAnchor: PickerAnchor;
  selectedPackId: string;
  searchQuery: string;
  recentStickers: StickerItem[];
  giphyStickers: StickerItem[];
  giphyLoading: boolean;

  togglePicker: (tab: PickerTab, anchor?: PickerAnchor) => void;
  closePicker: () => void;
  setPickerTab: (tab: PickerTab) => void;
  setSelectedPackId: (packId: string) => void;
  setSearchQuery: (query: string) => void;
  loadRecentStickers: () => void;
  addRecentSticker: (sticker: StickerItem) => void;
  fetchGiphyStickers: (query: string) => Promise<void>;
}
