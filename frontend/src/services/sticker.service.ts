import type { StickerItem } from '@/interfaces/sticker.interface';

const RECENT_STICKERS_KEY = 'vietalk_recent_stickers';
const MAX_RECENT_STICKERS = 16;

export const GIPHY_API_KEY = import.meta.env.VITE_GIPHY_API_KEY as string | undefined;

class StickerService {
  static getRecentStickers(): StickerItem[] {
    try {
      const raw = localStorage.getItem(RECENT_STICKERS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  static saveRecentSticker(sticker: StickerItem): StickerItem[] {
    const prev = StickerService.getRecentStickers().filter((s) => s.url !== sticker.url);
    const next = [sticker, ...prev].slice(0, MAX_RECENT_STICKERS);
    try {
      localStorage.setItem(RECENT_STICKERS_KEY, JSON.stringify(next));
    } catch {
      // Bỏ qua nếu localStorage đầy
    }
    return next;
  }

  static async searchGiphyStickers(query: string): Promise<StickerItem[]> {
    if (!GIPHY_API_KEY) return [];

    const endpoint = query.trim()
      ? `https://api.giphy.com/v1/stickers/search?api_key=${encodeURIComponent(GIPHY_API_KEY)}&q=${encodeURIComponent(query.trim())}&limit=24&rating=g`
      : `https://api.giphy.com/v1/stickers/trending?api_key=${encodeURIComponent(GIPHY_API_KEY)}&limit=24&rating=g`;

    const res = await fetch(endpoint);
    if (!res.ok) return [];
    const json = await res.json();
    const items: Array<{
      id: string;
      title?: string;
      images?: {
        fixed_width?: { webp?: string; url?: string };
        fixed_width_small?: { webp?: string; url?: string };
      };
    }> = json?.data || [];

    return items
      .map((item) => {
        const url =
          item.images?.fixed_width?.webp ||
          item.images?.fixed_width?.url ||
          item.images?.fixed_width_small?.webp ||
          '';
        return {
          id: `giphy-${item.id}`,
          url,
          fallbackUrl: item.images?.fixed_width?.url || url,
          label: item.title || 'Sticker',
          keywords: [],
        };
      })
      .filter((s) => !!s.url);
  }
}

export default StickerService;
