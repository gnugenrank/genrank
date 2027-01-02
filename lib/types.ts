export type Category = 'cleansing' | 'toner' | 'serum' | 'cream' | 'sun' | 'base' | 'eye' | 'lip';

export type Skin = 'dry' | 'oily' | 'sens';
export type Concern = 'water' | 'pore' | 'spot' | 'firm' | 'calm';
export type First = 'fit' | 'value';

/** 성분 연구로 말할 수 있는 도움 */
export type Help = 'water' | 'barrier' | 'calm' | 'spot' | 'oil' | 'uv';

export type Profile = {
  skin: Skin;
  concern: Concern;
  first: First;
  /** 함께 신경 쓰이는 것 (선택). 공유 링크에는 넣지 않습니다. */
  wants?: Help[];
  /** 향 성분을 피하고 싶은지 (선택). 공유 링크에는 넣지 않습니다. */
  noScent?: boolean;
};

export type Product = { id: string; name: string; category: Category; /** GenRank 엔티티 slug */ slug?: string };

export type QuestionPick = {
  slug: string;
  text: string;
  items: {
    productId: string;
    aiCount: number;
    aiTotal: number;
    mentions4w: number;
    /** 꼽은 AI. Catalog.models의 순번 */
    by?: number[];
  }[];
};

export type RankPick = { productId: string; rank: number; previousRank: number | null };

export type Catalog = {
  weekStart: string;
  /** true면 화면 확인용 가짜 데이터입니다. npm run sync로 바꿉니다. */
  sample?: boolean;
  /** 답한 AI 이름 */
  models?: string[];
  products: Record<string, Product>;
  questions: Record<string, QuestionPick>;
  hot: Record<Category, RankPick[]>;
  rising: Record<Category, RankPick[]>;
  /** 이번 주 데이터에서 찾은 발견 (sync가 전체 답변으로 계산) */
  discoveries?: Record<Category, Discovery[]>;
  /** 분야 순위 100위 안에 있는 제품의 이번 주 순위 (비교 화면용) */
  ranks?: Record<string, { rank: number; previousRank: number | null }>;
};

export type SavedItem = {
  productId: string;
  name: string;
  category: Category;
  status: 'want' | 'own';
  savedAt: string;
  /** 개봉일 'YYYY-MM-DD'. 옛 저장값에는 없습니다. */
  openedAt?: string;
  /** 용기에 적힌 개봉 후 사용 개월 수 */
  months?: number;
};

export type Tab = 'fit' | 'hot' | 'rising' | 'value';

/** 이 서비스가 아니면 알기 어려운 사실. 문장은 lib/discoveries.ts가 만듭니다. */
export type Discovery =
  | {
      /** 한 질문에서는 AI 여럿이 꼽았는데, 같은 종류의 다른 질문에서는 어느 AI도 언급하지 않은 제품 */
      kind: 'split';
      productId: string;
      a: { slug: string; aiCount: number; aiTotal: number };
      b: { slug: string; aiTotal: number };
    }
  | {
      /** 분야 순위 100위 안에는 없는데 질문 답변에서는 AI 여럿이 꼽은 제품 */
      kind: 'hidden';
      productId: string;
      q: { slug: string; aiCount: number; aiTotal: number };
    }
  | {
      /** 이 종류의 질문 여러 개에서 고르게 꼽힌 제품 */
      kind: 'broad';
      productId: string;
      hits: number;
      total: number;
      slugs: string[];
    };

/** 사기 전에 물어본 제품. 다음에 왔을 때 판단이 바뀌었는지 견줍니다. */
export type CheckLog = {
  productId: string;
  name: string;
  category: Category;
  verdict: 'use' | 'buy' | 'unsure';
  /** 판단할 때 쓴 데이터의 주 */
  week: string;
};

/** 미뤄 둔 제품. 다시 볼 날(due)이 되면 그때의 데이터로 다시 답합니다. */
export type Later = CheckLog & { due: string };

/** public/quotes/<질문>.json. 제품마다 꼽은 AI와, 그 답에서 제품을 말한 문장 */
export type QuoteFile = {
  week: string;
  slug: string;
  picks: Record<
    string,
    {
      /** Catalog.models의 순번 */
      m: number;
      /** 답에서 몇 번째로 나왔는지. 순번이 고르지 않은 답은 null */
      rank: number | null;
      /** 원문 그대로의 문장. 자동으로 찾지 못하면 null */
      q: string | null;
      /** 다른 제품도 함께 말한 문장 */
      shared?: boolean;
    }[]
  >;
};

/** AI ai곳이 꼽은 제품 from개 가운데 다음에 잴 때도 꼽힌 stayed개. ai가 3이면 3곳 이상 */
export type StayRate = { ai: number; from: number; stayed: number };

/** data/stay.json. 최근 8번의 측정에서 제품이 얼마나 꾸준히 꼽혔는지 (scripts/history.ts) */
export type Stay = {
  /** 측정한 주. 오래된 것부터 */
  weeks: string[];
  /** 8번 모두 잰 AI */
  models: string[];
  /** 한 주 뒤에도 남은 비율 */
  next: StayRate[];
  /** 첫 측정에서 마지막 측정까지 남은 비율 */
  last: StayRate[];
  /** 질문 → 제품 → 주마다 꼽은 AI (비트). 재지 않은 주는 -1 */
  products: Record<string, Record<string, number[]>>;
};

/** data/followed.json. 같은 AI가 같은 질문에 맨 먼저 꼽은 제품을 주별로 적은 것 (scripts/history.ts) */
export type Followed = {
  weeks: string[];
  /** first[i]는 weeks[i] 주에 맨 먼저 꼽은 제품. 공동 1번이면 여럿, 순서를 알 수 없으면 빈 배열 */
  runs: { slug: string; ai: string; first: string[][] }[];
};

/** data/only.json (scripts/only.ts): "하나만 고르면"이라고 가장 자주 말한 AI와, 그 하나가 주마다 무엇이었는지 */
export type Only = {
  weeks: string[];
  ai: string;
  /** 그 말을 한 답 수와 전체 답 수 */
  said: number;
  answers: number;
  others: { ais: number; said: number; answers: number };
  /** 어느 제품인지 분명한 주만 적습니다. kinds는 서로 다른 제품 수 */
  questions: { slug: string; picks: { week: string; name: string; q: string }[]; kinds: number }[];
};

/** 한 주의 판정과, 그 질문에서 살 것과 가진 것을 꼽은 AI 수 */
type WeekVerdict = { verdict: 'use' | 'buy' | 'unsure'; title: string; item: number; own: number };
/** 지난주와 이번 주에 판정이 달라진 제품 짝 */
export type WeeklyChange = { itemId: string; ownId: string; category: Category; slug: string; before: WeekVerdict; after: WeekVerdict & { weak: boolean } };
/** data/weekly.json (scripts/weekly.ts) */
export type Weekly = {
  weeks: string[];
  /** 8주 모두 잰 AI 수 */
  ais: number;
  /** total: 8주 동안 나온 제품 수. every: 8주 모두 나온 제품. keys는 똑같은 이름으로 8번 나온 것 */
  questions: Record<string, { total: number; every: { name: string | null; keys: string[] }[] }>;
  changes: WeeklyChange[];
};

/** "집에 있는 것부터 쓰라"는 말을 AI 답에서 센 결과 (scripts/own.ts) */
export type OwnQuote = { week: string; slug: string; ai: string; q: string };
export type Own = { weeks: string[]; /** 글이 있는 답 */ answers: number; questions: number; /** 있는 것부터 쓰라는 답 */ first: OwnQuote[]; /** 가장 가까운 답 */ near: OwnQuote[]; /** 추천을 맞추려고 지금 쓰는 제품을 알려 달라는 답 */ asks: number; /** 쟁여 두기 좋다는 답 */ stock: OwnQuote[] };
