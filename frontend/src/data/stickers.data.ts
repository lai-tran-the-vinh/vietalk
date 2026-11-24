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

const notoAnimated = (codepoint: string) =>
  `https://fonts.gstatic.com/s/e/notoemoji/latest/${codepoint}/512.webp`;

const notoStatic = (codepoint: string) =>
  `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${codepoint}.svg`;

const makeSticker = (id: string, codepoint: string, label: string, keywords: string[]): StickerItem => ({
  id,
  url: notoAnimated(codepoint),
  fallbackUrl: notoStatic(codepoint),
  label,
  keywords,
});

export const STICKER_PACKS: StickerPack[] = [
  {
    id: 'emotions',
    name: 'Biểu cảm',
    iconUrl: notoAnimated('1f602'),
    iconFallbackUrl: notoStatic('1f602'),
    stickers: [
      makeSticker('emo-joy', '1f602', 'Cười ra nước mắt', ['cuoi', 'haha', 'hihi', 'vui', 'lol']),
      makeSticker('emo-rofl', '1f923', 'Cười lăn lộn', ['cuoi', 'haha', 'bo tay', 'hai', 'rofl']),
      makeSticker('emo-heart-eyes', '1f60d', 'Mê mẩn', ['yeu', 'thich', 'tim', 'dep', 'crush', 'love']),
      makeSticker('emo-smiling-hearts', '1f970', 'Yêu thương', ['yeu', 'thuong', 'cute', 'de thuong', 'love']),
      makeSticker('emo-kiss', '1f618', 'Hôn gió', ['hon', 'kiss', 'yeu', 'chut']),
      makeSticker('emo-cry', '1f62d', 'Khóc òa', ['khoc', 'huhu', 'buon', 'cry']),
      makeSticker('emo-pleading', '1f97a', 'Năn nỉ', ['nan ni', 'xin', 'toi nghiep', 'please', 'thuong']),
      makeSticker('emo-angry', '1f621', 'Tức giận', ['gian', 'tuc', 'buc', 'angry', 'cay']),
      makeSticker('emo-mind-blown', '1f92f', 'Sốc nổ não', ['soc', 'bat ngo', 'wow', 'omg', 'troi oi']),
      makeSticker('emo-scream', '1f631', 'Hốt hoảng', ['so', 'hoang', 'omg', 'troi oi', 'soc']),
      makeSticker('emo-thinking', '1f914', 'Suy nghĩ', ['suy nghi', 'hmm', 'thac mac', 'think']),
      makeSticker('emo-cool', '1f60e', 'Ngầu lòi', ['ngau', 'cool', 'chat', 'dinh', 'pro']),
      makeSticker('emo-party', '1f973', 'Chúc mừng', ['chuc mung', 'tiec', 'party', 'sinh nhat', 'vui']),
      makeSticker('emo-sleep', '1f634', 'Buồn ngủ', ['ngu', 'buon ngu', 'met', 'zzz', 'sleep']),
      makeSticker('emo-eyeroll', '1f644', 'Bó tay', ['bo tay', 'chan', 'chiu', 'troi']),
      makeSticker('emo-giggle', '1f92d', 'Cười thầm', ['ngai', 'hihi', 'cuoi', 'mac co']),
    ],
  },
  {
    id: 'reactions',
    name: 'Tương tác',
    iconUrl: notoAnimated('1f496'),
    iconFallbackUrl: notoStatic('1f496'),
    stickers: [
      makeSticker('rea-sparkle-heart', '1f496', 'Tim lấp lánh', ['tim', 'yeu', 'love', 'heart']),
      makeSticker('rea-two-hearts', '1f495', 'Hai trái tim', ['tim', 'yeu thuong', 'love']),
      makeSticker('rea-gift-heart', '1f49d', 'Tặng tim', ['tim', 'qua', 'tang', 'yeu']),
      makeSticker('rea-broken-heart', '1f494', 'Tan vỡ', ['buon', 'that tinh', 'dau long', 'tim']),
      makeSticker('rea-thumbs-up', '1f44d', 'OK luôn', ['ok', 'like', 'dong y', 'tuyet', 'chuan']),
      makeSticker('rea-clap', '1f44f', 'Vỗ tay', ['vo tay', 'chuc mung', 'gioi', 'hay', 'tuyet']),
      makeSticker('rea-pray', '1f64f', 'Cảm ơn / Xin lỗi', ['cam on', 'xin loi', 'lay', 'please', 'thank']),
      makeSticker('rea-wave', '1f44b', 'Chào bạn', ['chao', 'hello', 'hi', 'bye', 'tam biet']),
      makeSticker('rea-ok', '1f44c', 'Chuẩn chỉnh', ['ok', 'chuan', 'on ap', 'duoc']),
      makeSticker('rea-handshake', '1f91d', 'Chốt kèo', ['bat tay', 'chot', 'dong y', 'hop tac']),
      makeSticker('rea-muscle', '1f4aa', 'Cố lên', ['co len', 'manh me', 'quyet tam', 'fighting']),
      makeSticker('rea-crossed-fingers', '1f91e', 'May mắn nhé', ['may man', 'cau mong', 'chuc', 'lucky']),
      makeSticker('rea-fire', '1f525', 'Cháy quá', ['chay', 'hot', 'dinh', 'lua', 'fire']),
      makeSticker('rea-tada', '1f389', 'Ăn mừng', ['chuc mung', 'phao giay', 'party', 'vui']),
      makeSticker('rea-100', '1f4af', '100 điểm', ['100', 'chuan', 'xuat sac', 'tuyet doi']),
      makeSticker('rea-sparkles', '2728', 'Lấp lánh', ['lap lanh', 'xin', 'dep', 'lung linh']),
    ],
  },
  {
    id: 'animals',
    name: 'Thú cưng',
    iconUrl: notoAnimated('1f63b'),
    iconFallbackUrl: notoStatic('1f63b'),
    stickers: [
      makeSticker('ani-cat-smile', '1f63a', 'Mèo vui', ['meo', 'cuoi', 'vui', 'cat', 'cute']),
      makeSticker('ani-cat-love', '1f63b', 'Mèo thả tim', ['meo', 'yeu', 'tim', 'cat', 'love']),
      makeSticker('ani-cat-joy', '1f639', 'Mèo cười sảng', ['meo', 'cuoi', 'haha', 'cat']),
      makeSticker('ani-cat-cry', '1f63f', 'Mèo khóc', ['meo', 'khoc', 'buon', 'cat']),
      makeSticker('ani-see-no-evil', '1f648', 'Ngại quá đi', ['khi', 'ngai', 'xau ho', 'che mat']),
      makeSticker('ani-hear-no-evil', '1f649', 'Không nghe thấy gì', ['khi', 'bit tai', 'khong nghe']),
      makeSticker('ani-speak-no-evil', '1f64a', 'Suỵt lỡ lời', ['khi', 'bit mieng', 'suyt', 'lo loi']),
      makeSticker('ani-dog', '1f415', 'Cún con', ['cho', 'cun', 'dog', 'de thuong']),
      makeSticker('ani-cat', '1f431', 'Mèo con', ['meo', 'cat', 'de thuong', 'cute']),
      makeSticker('ani-unicorn', '1f984', 'Kỳ lân đáng yêu', ['ky lan', 'unicorn', 'cute', 'de thuong']),
      makeSticker('ani-bear', '1f43b', 'Gấu nâu', ['gau', 'bear', 'cute']),
      makeSticker('ani-panda', '1f43c', 'Gấu trúc', ['gau truc', 'panda', 'cute']),
      makeSticker('ani-chick', '1f425', 'Gà con', ['ga', 'vit', 'chick', 'cute']),
      makeSticker('ani-penguin', '1f427', 'Cánh cụt', ['canh cut', 'penguin', 'cute']),
      makeSticker('ani-fox', '1f98a', 'Cáo tinh nghịch', ['cao', 'fox']),
      makeSticker('ani-frog', '1f438', 'Ếch xanh', ['ech', 'frog', 'pepe', 'hai']),
    ],
  },
  {
    id: 'fun',
    name: 'Đời sống',
    iconUrl: notoAnimated('1f381'),
    iconFallbackUrl: notoStatic('1f381'),
    stickers: [
      makeSticker('fun-coffee', '2615', 'Cà phê nhé', ['ca phe', 'coffee', 'sang', 'nghi']),
      makeSticker('fun-beers', '1f37b', 'Cụng ly nào', ['bia', 'nhau', 'cung ly', 'di choi', 'cheers']),
      makeSticker('fun-gift', '1f381', 'Tặng quà nè', ['qua', 'sinh nhat', 'tang', 'chuc mung', 'gift']),
      makeSticker('fun-pizza', '1f355', 'Ăn pizza', ['pizza', 'an', 'doi']),
      makeSticker('fun-ramen', '1f35c', 'Đi ăn thôi', ['mi', 'pho', 'bun', 'an', 'doi']),
      makeSticker('fun-music', '1f3b6', 'Chill nhạc', ['nhac', 'chill', 'hat', 'music']),
      makeSticker('fun-money', '1f4b8', 'Tiền bay mất', ['tien', 'luong', 'ton tien', 'giau']),
      makeSticker('fun-trophy', '1f3c6', 'Đỉnh của chóp', ['cup', 'vo dich', 'dinh', 'gioi', 'win']),
      makeSticker('fun-boom', '1f4a5', 'Bùng nổ', ['bung no', 'boom', 'soc']),
      makeSticker('fun-balloon', '1f388', 'Vui quá nè', ['bong bay', 'sinh nhat', 'vui', 'party']),
      makeSticker('fun-ghost', '1f47b', 'Hù nè', ['ma', 'hu', 'ghost', 'treu']),
      makeSticker('fun-poop', '1f4a9', 'Cục phân hài', ['troll', 'hai', 'bua', 'poop']),
      makeSticker('fun-rocket', '1f680', 'Lên nóc', ['ten lua', 'nhanh', 'phong', 'rocket']),
      makeSticker('fun-star', '1f31f', 'Xuất sắc', ['sao', 'star', 'xuat sac', 'gioi']),
      makeSticker('fun-rainbow', '1f308', 'Cầu vồng', ['cau vong', 'dep', 'vui']),
      makeSticker('fun-dance', '1f483', 'Quẩy lên', ['nhay', 'quay', 'vui', 'dance']),
    ],
  },
];

const RECENT_STICKERS_KEY = 'vietalk_recent_stickers';
const MAX_RECENT_STICKERS = 16;

export const getRecentStickers = (): StickerItem[] => {
  try {
    const raw = localStorage.getItem(RECENT_STICKERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveRecentSticker = (sticker: StickerItem): StickerItem[] => {
  const prev = getRecentStickers().filter((s) => s.url !== sticker.url);
  const next = [sticker, ...prev].slice(0, MAX_RECENT_STICKERS);
  try {
    localStorage.setItem(RECENT_STICKERS_KEY, JSON.stringify(next));
  } catch {
    // Bỏ qua nếu localStorage đầy
  }
  return next;
};

export const GIPHY_API_KEY = import.meta.env.VITE_GIPHY_API_KEY as string | undefined;

export const searchGiphyStickers = async (query: string): Promise<StickerItem[]> => {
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
};
