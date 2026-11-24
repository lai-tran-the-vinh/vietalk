import { create } from 'zustand';
import { STICKER_PACKS } from '@/data/stickers.data';
import StickerService, { GIPHY_API_KEY } from '@/services/sticker.service';
import type {
  PickerAnchor,
  PickerTab,
  StickerItem,
  StickerStoreInterface,
} from '@/interfaces/sticker.interface';

let giphyRequestId = 0;

const useStickerStore = create<StickerStoreInterface>((set, get) => ({
  pickerOpen: false,
  pickerTab: 'sticker',
  pickerAnchor: 'left',
  selectedPackId: STICKER_PACKS[0].id,
  searchQuery: '',
  recentStickers: StickerService.getRecentStickers(),
  giphyStickers: [],
  giphyLoading: false,

  togglePicker: (tab: PickerTab, anchor: PickerAnchor = 'left') => {
    const { pickerOpen, pickerTab } = get();
    if (pickerOpen && pickerTab === tab) {
      set({ pickerOpen: false });
    } else {
      set({
        pickerOpen: true,
        pickerTab: tab,
        pickerAnchor: anchor,
        recentStickers: StickerService.getRecentStickers(),
      });
    }
  },

  closePicker: () => set({ pickerOpen: false }),

  setPickerTab: (tab: PickerTab) => set({ pickerTab: tab }),

  setSelectedPackId: (packId: string) => set({ selectedPackId: packId, searchQuery: '' }),

  setSearchQuery: (query: string) => set({ searchQuery: query }),

  loadRecentStickers: () => set({ recentStickers: StickerService.getRecentStickers() }),

  addRecentSticker: (sticker: StickerItem) => {
    const updated = StickerService.saveRecentSticker(sticker);
    set({ recentStickers: updated });
  },

  fetchGiphyStickers: async (query: string) => {
    if (!GIPHY_API_KEY) return;
    const requestId = ++giphyRequestId;
    set({ giphyLoading: true });
    try {
      const results = await StickerService.searchGiphyStickers(query);
      if (requestId === giphyRequestId) {
        set({ giphyStickers: results });
      }
    } catch {
      if (requestId === giphyRequestId) {
        set({ giphyStickers: [] });
      }
    } finally {
      if (requestId === giphyRequestId) {
        set({ giphyLoading: false });
      }
    }
  },
}));

export default useStickerStore;
