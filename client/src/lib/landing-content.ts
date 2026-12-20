// Website copy and photos for the landing page (from the 12 Nov 2026 demo). Photos live in public/images.
// Every photo of a student is used with that student's media consent (LEGAL.md §3); replace a file to change a photo.

export interface SitePhoto { caption: string; src: string; lqip?: string }

const img = (name: string) => `${import.meta.env.BASE_URL}images/${name}.webp`;
const STUDIO_LQIP = 'data:image/webp;base64,UklGRvgAAABXRUJQVlA4IOwAAACwBQCdASoYABIAPu1ur1IppiQiqAgBMB2JQBWHKCpoHyNFySUQTH4NDTcPJucZBSCDcHs24ZAA+7T+RU6ofZnerRD7yq/O8Ndt6ND6vHd7dR0EzKPKQFsAsMVJGN7yKYAPxwX3kSC0pgfLv7eWlE+iU5nzJhWBUetMhiTCsOAf6DfrGRqRubJQAbNv357FQNwu9TWN069waAg4LmbHsEPeiglE9/zif0saKxH6jaKg3Rpr2ENqzQYNSNyqBCeGwRfd0+Jx+bjzyCtn361UG7jOhEtOxRl4ZI4EdiJWBFAndOLLM2WntFKKCpIwAA==';
const PORTRAIT_LQIP = 'data:image/webp;base64,UklGRqoAAABXRUJQVlA4IJ4AAADQBACdASoSABgAPu1ur1IppiQiqAgBMB2JZQC/7A8wKOFNX1IY2wFsqnbgaNdSoAD+5zm+GAqjL5nMC8rHttD9mzNBzGAQNwD2C96bUfE5r9VYEREdIq08gSmwM0vHinwwkp9bpURb4PkR8Jtpm7tEoJ5ICDAQMocyvsT3tn6jjYfGAIEasbcETvKUi2LxgcKtg8lt2DcA6qDnDdIgAA==';

export const HERO: SitePhoto = { caption: 'Iris 在工作室帶學生練唱', src: img('hero-iris'), lqip: STUDIO_LQIP };

/** 工作室照片 (also used by the events' photo strips). */
export const GALLERY: SitePhoto[] = [
  { caption: '老師和學生聊歌曲的感覺', src: img('iris-1') },
  { caption: '腹式呼吸團體練習', src: img('iris-2') },
  { caption: '學生上台演唱，老師現場指導', src: img('iris-3') },
  { caption: '合唱練習', src: img('iris-4') },
  { caption: '鋼琴伴奏一起練唱', src: img('iris-5') },
  { caption: '站姿與暖聲練習', src: img('iris-6') },
  { caption: '共鳴位置講解', src: img('iris-7') },
];

/** 關於 Iris carousel. */
export const ABOUT_PHOTOS: SitePhoto[] = [
  { caption: 'Iris 老師個人照', src: img('iris-1'), lqip: PORTRAIT_LQIP },
  ...[1, 2, 4, 6].map((i) => GALLERY[i]),
].slice(0, 6);

/** 課程內容 cards. */
export const LESSONS = [
  { icon: 'mic', title: '把基礎打穩', text: '呼吸、發聲、音準和換聲區，一步一步練到身體記得。', note: '一對一 · 每堂 1 小時' },
  { icon: 'notes', title: '唱你真正想唱的歌', text: '練習從你喜歡的歌開始設計，技巧直接用在歌裡。', note: '流行 · 音樂劇 · 古典' },
  { icon: 'phones', title: '準備重要的舞台', text: '婚禮獻唱、比賽、試鏡前的密集練習，還有工作室發表會。', note: '可和一般課程一起安排' },
] as const;
export type LessonIcon = (typeof LESSONS)[number]['icon'];

export interface Voice {
  name: string;
  /** who they are, under the quote: 教會敬拜, 上班族… */
  job?: string;
  time?: string;
  /** the line the card shows; a longer one is cut at three lines and gets 閱讀完整心得 */
  quote: string;
  /** the whole testimonial, one string per paragraph, read inside the card via 閱讀完整心得 */
  fullQuote?: string[];
  photo: string;
  /** CSS object-position for the card's crop of the photo (default 50% 25%) */
  photoPosition?: string;
}

/** 學生心得 — published only with each student's consent. */
export const VOICES: Voice[] = [
  {
    name: 'Aaron',
    job: '教會敬拜',
    quote: '高音不再需要用力硬推，而是找到對的位置和氣流，自然地唱上去，聲音也輕鬆、穩定很多。',
    photo: `${import.meta.env.BASE_URL}images/voice-aaron.jpg`,
    photoPosition: '25% 25%',
    fullQuote: [
      '當初在想開始學習唱歌是因為每週都要在教會帶領敬拜，喉嚨的使用強度很高，唱久了聲音越來越不行，高音常常是硬扯上去的，唱完也很累。跟 Iris 上課之後，最大的改變是打開了混聲區的運用。高音不再需要用力硬推，而是找到對的位置和氣流，自然地唱上去，聲音也輕鬆、穩定很多。',
      'Iris 上課非常細心，她不會只說「放鬆一點」或「再用力一點」，而是會一個一個拆解：呼吸怎麼配合核心、彈唇怎麼讓氣流順、舌頭和下巴怎麼放鬆、母音要怎麼調整、共鳴要放在哪裡，甚至一句歌詞裡的重音、尾音要怎麼收、大小聲要怎麼做，她都聽得出來，也會帶著我一遍一遍練。',
      '我也很喜歡她上課的方式，不只是練發聲練習，而是直接帶著我實際要唱的歌去練，像是敬拜歌和我自己喜歡的歌，練完回家還有作業，錄音回來自己聽，就會更清楚哪裡還可以調整。',
      '如果你跟我一樣，是需要長時間、高強度用聲音的人，或是覺得自己唱歌卡住了，高音上不去、聲音容易累，真心推薦 Iris。她讓我重新認識自己的聲音，也讓唱歌變成一件比較輕鬆、有選擇的事。',
    ],
  },
  {
    name: '江江',
    job: '上班族',
    quote: '一開始真的很難開口唱歌，也很不習慣接受自己的聲音。',
    photo: `${import.meta.env.BASE_URL}images/voice-jiangjiang.jpg`,
    photoPosition: '50% 60%',
    fullQuote: [
      '一開始真的很難開口唱歌，也很不習慣接受自己的聲音。',
      '老師很重視基本練習，也會陪伴一起尋找舒服跟對的發聲位置真的很有幫助，連平常講話的方式也不知不覺有點轉變。',
      '也很喜歡老師對音樂的表達不會太抽象，哪裡需要轉音或是滑音表達得很具體，對我很有幫助♡',
    ],
  },
  { name: '陳小姐', job: '上班族', time: '學了 6 個月', quote: '以前唱高音一定破音，現在知道怎麼用氣息支撐，KTV 終於敢點自己喜歡的歌了。', photo: img('voice-chen') },
  { name: '林先生', job: '準備婚禮獻唱', time: '學了 3 個月', quote: 'Iris 幫我把一首歌拆成小段慢慢練，婚禮當天很穩，太太和家人都很感動。', photo: img('voice-lin') },
  { name: '黃媽媽', job: '孩子國小五年級', time: '學了 1 年', quote: '孩子本來很怕上台，現在每次成果發表會都很期待，自信心進步很多。', photo: img('voice-huang') },
];

/** Gallery rotated so each event starts with a different photo. */
const rotated = (start: number) => GALLERY.map((_, i) => GALLERY[(start + i) % GALLERY.length]);

export interface StudioEvent { title: string; date: string; place: string; summary: string; photos: SitePhoto[] }
export const EVENTS: StudioEvent[] = [
  { title: '秋季小型發表會', date: '2026/10/18（六）', place: '[場地名稱]', summary: '學生們第一次在親友面前完整演唱一首歌，從流行歌到音樂劇選曲，每個人都很勇敢。', photos: rotated(2) },
  { title: '夏日聲樂工作坊', date: '2026/07/26（六）', place: 'Iris Studio A 教室', summary: '半天的呼吸與共鳴密集練習，最後大家一起合唱了一首歌。', photos: rotated(1) },
];

export const INSTAGRAM_URL = 'https://www.instagram.com/iamcheniris/';
export const SOCIAL = [
  { name: 'Instagram', icon: 'instagram', url: INSTAGRAM_URL },
  { name: 'Facebook', icon: 'facebook', url: 'https://www.facebook.com/Iamcheniris/' },
  { name: 'YouTube', icon: 'youtube', url: 'https://www.youtube.com/channel/UCOWU0qWYtGaD6Twe-lZ_pyQ' },
] as const;
export type SocialIcon = (typeof SOCIAL)[number]['icon'];
