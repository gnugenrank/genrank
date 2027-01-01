'use client';
/**
 * 사기 전에 확인하기. 살 제품을 고르고, 같은 종류로 가진 것을 알려 주면 바로 답합니다.
 * 첫 화면(/)과 화장대(/vanity)가 함께 씁니다. 판단 규칙은 lib/check.ts에 있습니다.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type KeyboardEvent } from 'react';
import { ArrowCounterClockwise, BagSimple, MagnifyingGlass, Plus, ShoppingBagOpen, X } from '@phosphor-icons/react';
import rawCatalog from '@/data/catalog.json';
import { CATEGORIES, categoryLabel, shoppingUrl } from '@/lib/config';
import { addOwned, checkPurchase, type CheckResult, customItem, hasName, isCustom, ownSuggestions, recheck, searchProducts, topProducts, type Candidate } from '@/lib/check';
import { genrankEntityUrl, genrankQuestionUrl } from '@/lib/genrank-links';
import { dueText, shortDate } from '@/lib/later';
import { josa } from '@/lib/josa';
import { hasLayers } from '@/lib/layers';
import { weeklyBoth } from '@/lib/stay';
import { useChecks, useLater, useProfile, useSaved } from '@/lib/storage';
import { todayLocal } from '@/lib/usage';
import { compareTraits, traitsOf } from '@/lib/traits';
import type { Catalog, Category, Profile, SavedItem } from '@/lib/types';
import { weekText } from '@/lib/week';
import { Because, CoatsMark } from './Coats';
import { ProductArt, artStyle } from './art/ProductArt';
import { Opened } from './Opened';
import { Postpone } from './Postpone';
import { TogetherRecord } from './Weeks';
import type { Answer } from './Vanity3D';
import { Evidence, QuoteList } from './Quotes';
import { QuoteStatus, useQuotes } from './QuoteStatus';

const catalog = rawCatalog as Catalog;
/** 바로 눌러 볼 예시: 많이 사는 네 종류에서, 권하는 가진 제품과 모두 비교할 수 있는 것 가운데 이번 주 가장 많이 꼽힌 제품 */
const EXAMPLES = (['sun', 'cream', 'serum', 'lip'] as Category[]).flatMap((c) => {
  const top = topProducts(catalog, c, 8);
  const clear = (p: Candidate) => ownSuggestions(catalog, p).every((o) => checkPurchase(catalog, p, [{ ...o, status: 'own', savedAt: '' }], null).verdict !== 'unsure');
  return (top.find(clear) ? [top.find(clear)!] : top.slice(0, 1));
});

/** 단계가 바뀐 다음 옮겨 갈 곳 */
type Goal = 'title' | 'search' | 'step' | 'undo';

type SetSaved = (fn: (prev: SavedItem[]) => SavedItem[]) => void;

/** 첫 화면의 두 칸: 살 것과 가진 것 */
export type Side = 'buy' | 'own';
/** 한 번에 보여 줄 검색 결과 수 */
const FEW = 6;

type Quick = (postpone: (buy: Candidate, own: Candidate) => void, /** 이미 정해 둔 다시 볼 날 */ dueOf: (id: string) => string | undefined) => ReactNode;

/** 첫 화면용: 이 브라우저에 저장된 화장대를 읽어 씁니다. */
export function HomeChecker({ children, onSearch, seek, kind, fixed }: { /** 살 것을 직접 골랐는지 */ fixed?: boolean; /** 맨 위에 둘 것. 받은 함수를 부르면 그 짝으로 다시 볼 날을 정합니다 */ children?: Quick; /** 찾은 제품을 맨 위의 두 칸 가운데 하나에 넣습니다 */ onSearch?: (x: Candidate, side: Side) => void; /** 지금 찾는 칸 */ seek?: Side; /** 지금 견주는 종류 */ kind?: Category }) {
  const [profile] = useProfile();
  const [saved, setSaved] = useSaved();
  return <Checker saved={saved} setSaved={setSaved} profile={profile} compact quick={children} onSearch={onSearch} seek={seek} kind={kind} fixed={fixed} />;
}

/** 판정을 움직임으로 먼저 보여 줍니다: 겹치면 두 제품이 포개지고, 쓰임이 다르면 떨어져 섭니다. */
const MEET: Record<CheckResult['reason'], 'over' | 'apart' | 'solo' | 'beside'> = {
  self: 'over',
  twin: 'over',
  covered: 'over',
  weak: 'over',
  different: 'apart',
  expired: 'solo',
  empty: 'solo',
  thin: 'beside',
  price: 'beside',
  unknown: 'beside',
  faint: 'beside',
};

/** AI가 두 제품에 붙인 말을 나란히 놓습니다. 어느 한쪽이라도 찾지 못하면 보여 주지 않습니다. */
function Traits({ a, b }: { a: string[]; b: string[] }) {
  if (!a.length || !b.length) return null;
  const { both, onlyA, onlyB } = compareTraits(a, b);
  const rows = ([['둘 다', both], ['살 것만', onlyA], ['가진 것만', onlyB]] as const).filter(([, list]) => list.length);
  return (
    <div className="chk-traits">
      <p>AI가 두 제품에 붙인 말</p>
      <dl>
        {rows.map(([k, list]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{list.join(', ')}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
/** 첫 화면에서는 근거를 접어 두고, 화장대에서는 그대로 폅니다. */
const Why = ({ fold, children }: { fold: boolean; children: ReactNode }) =>
  fold ? (
    <details className="chk-why">
      <summary>왜 이렇게 답했나요?</summary>
      <div>{children}</div>
    </details>
  ) : (
    <>{children}</>
  );
/** 날을 정하는 동안에는 가진 제품 목록을 접어, 날짜와 저장 버튼이 한 화면에 들어오게 합니다. */
const Fold = ({ on, label, children }: { on: boolean; label: string; children: ReactNode }) =>
  on ? (
    <details className="chk-why">
      <summary>{label}</summary>
      <div>{children}</div>
    </details>
  ) : (
    <>{children}</>
  );
function Meet({ item, result }: { item: Candidate; result: CheckResult }) {
  const how = MEET[result.reason];
  const own = how === 'solo' ? null : result.own;
  return (
    <div className={`chk-meet ${own ? how : 'solo'}`} aria-hidden>
      {own && (
        <span className="own">
          <ProductArt category={item.category} id={own.productId} size={72} />
        </span>
      )}
      <span className="new">
        <ProductArt category={item.category} id={item.productId} size={72} />
      </span>
    </div>
  );
}

function Search({ label, placeholder, category, exclude, onPick, onMissing, clear, side }: {
  /** 고른 뒤에도 남아 있는 검색창이면 글자를 비웁니다 */
  clear?: boolean;
  /** 결과를 눌렀을 때의 선택과, 그 옆에 두는 두 번째 선택. 있으면 결과를 화면 위에 띄워 아래 내용을 밀지 않습니다 */
  side?: { main: string; label: string; /** 이 결과에 두 번째 선택을 둘지 */ on?: (c: Candidate) => boolean; onPick: (c: Candidate) => void };
  label: string;
  placeholder: string;
  category?: Category;
  exclude?: Set<string>;
  onPick: (c: Candidate) => void;
  onMissing: (c: Category, name: string) => void;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const found = useMemo(() => searchProducts(catalog, text, category, Infinity).filter((p) => !exclude?.has(p.productId)), [text, category, exclude]);
  const [all, setAll] = useState(false);
  const shown = all ? found : found.slice(0, FEW);
  /** 띄운 결과는 바깥을 누르거나 초점이 나가면 닫습니다. 글자는 남습니다 */
  const [open, setOpen] = useState(true);
  /** 아래에 자리가 모자라면 결과를 검색창 위로 띄웁니다 */
  const [up, setUp] = useState(false);
  const typed = text.trim().length > 0;
  const root = useRef<HTMLDivElement>(null);
  const float = !!side;
  useEffect(() => {
    if (!float) return;
    const away = (e: Event) => {
      const to = e.type === 'focusin' || e.type === 'pointerdown' ? (e.target as Node) : null;
      if (to && !root.current?.contains(to)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('focusin', away);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('focusin', away);
    };
  }, [float]);
  const place = () => {
    setOpen(true);
    const box = root.current?.querySelector('.chk-input')?.getBoundingClientRect();
    const tall = window.visualViewport?.height ?? window.innerHeight;
    if (box) setUp(tall - box.bottom < 260 && box.top - 72 > tall - box.bottom);
  };
  const type = (t: string) => {
    setText(t);
    setAll(false);
    place();
  };
  // '모두 보기'는 누르면 사라지므로, 새로 나온 첫 결과로 초점을 옮깁니다
  useEffect(() => {
    if (all) root.current?.querySelectorAll<HTMLElement>('.chk-results [data-main]')[FEW]?.focus();
  }, [all]);
  const pick = (c: Candidate, how = onPick) => {
    how(c);
    if (clear) type('');
  };
  /** 엔터는 첫 결과를 고르고, 화살표는 결과 사이를 옮겨 다니고, Esc는 글자를 지웁니다 */
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    // 한글을 조합하는 중의 엔터는 글자를 마치는 엔터입니다
    if (e.nativeEvent.isComposing) return;
    const input = root.current?.querySelector('input');
    const at = e.target === input;
    if (e.key === 'Enter' && at && found.length) {
      e.preventDefault();
      pick(found[0]);
    } else if (e.key === 'Escape' && typed) {
      e.preventDefault();
      type('');
      input?.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const list = [...(root.current?.querySelectorAll<HTMLElement>('.chk-results [data-main]') ?? [])];
      if (!list.length) return;
      e.preventDefault();
      const next = list.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1);
      if (next < 0) input?.focus();
      else list[Math.min(next, list.length - 1)].focus();
    }
  };
  return (
    <div className="chk-search" ref={root} onKeyDown={keys}>
      <label htmlFor={id}>{label}</label>
      <div className="chk-input">
        <MagnifyingGlass size={18} weight="bold" aria-hidden />
        <input id={id} type="search" autoComplete="off" placeholder={placeholder} value={text} onFocus={place} onChange={(e) => type(e.target.value)} />
      </div>
      <p className="sr" aria-live="polite">
        {typed ? `검색 결과 ${found.length}개${found.length ? `. 엔터를 누르면 ${found[0].name}` : ''}` : ''}
      </p>
      {typed && (open || !float) && (
        <div className={float ? `chk-pop${up ? ' up' : ''}` : undefined}>
          {found.length > 0 && (
            <ul className="chk-results">
              {shown.map((p) => (
                <li key={p.productId}>
                  <button data-main onClick={() => pick(p)}>
                    {side ? (
                      <>
                        <span>
                          {p.name} <small>{categoryLabel(p.category)}</small>
                        </span>
                        <b>{side.main}</b>
                      </>
                    ) : (
                      <>
                        <span>{p.name}</span>
                        <small>{categoryLabel(p.category)}</small>
                      </>
                    )}
                  </button>
                  {side && side.on?.(p) !== false && (
                    <button className="side" aria-label={`${p.name}, ${side.label}`} onClick={() => pick(p, side.onPick)}>
                      {side.label}
                    </button>
                  )}
                </li>
              ))}
              {found.length > shown.length && (
                <li>
                  <button className="more" onClick={() => setAll(true)}>
                    {found.length}개 중 {shown.length}개예요. 모두 보기
                  </button>
                </li>
              )}
            </ul>
          )}
      {!found.length && (
            <div className="chk-missing">
              <p>
                <b>‘{text.trim()}’ 검색 결과가 없어요.</b> 브랜드 이름만 넣거나 낱말을 줄여 보세요.{' '}
                {category ? '그래도 없으면 아래를 눌러 이 이름으로 넣을 수 있어요. 쓰임까지는 비교하지 못해요.' : '그래도 없으면 종류를 골라 주세요. 같은 종류를 이미 가지고 있는지 확인해 드려요.'}
              </p>
              <div className="chk-chips">
                {CATEGORIES.filter((c) => !category || c.id === category).map((c) => (
                  <button key={c.id} onClick={() => {
                    onMissing(c.id, text);
                    if (clear) type('');
                  }}>
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function Checker({ saved, setSaved, profile, initial, example, exampleItem, compact, quick, onSearch, seek = 'buy', kind, fixed, onAnswer }: { quick?: Quick; onSearch?: (x: Candidate, side: Side) => void; seek?: Side; /** 살 것을 직접 골랐는지. 그러면 다른 종류의 가진 것으로 밀어내지 않습니다 */ fixed?: boolean; kind?: Category; /** 판정이 바뀔 때마다 알립니다 (화장대가 함께 반응). 판정이 없으면 null */ onAnswer?: (a: Answer | null) => void; saved: SavedItem[]; setSaved: SetSaved; profile: Profile | null; initial?: Candidate | null; example?: ReactNode; /** 예시 카드의 살 제품 */ exampleItem?: Candidate; /** 해 볼 제품을 그림 없이 짧게 */ compact?: boolean }) {
  const [later, setLater] = useLater();
  const [log, setLog] = useChecks();
  const [item, setItem] = useState<Candidate | null>(initial ?? null);
  const [previous, setPrevious] = useState<(typeof log)[number] | null>(null);
  /** 이 종류를 가지고 있지 않다고 답했는지 */
  const [none, setNone] = useState(false);
  const [adding, setAdding] = useState(false);
  /** 첫 화면에서 '다 쓸 때쯤 다시 보기'를 눌러 들어왔으면 날 정하기를 편 채로 엽니다 */
  const [planning, setPlanning] = useState(false);
  const [undo, setUndo] = useState<SavedItem | null>(null);
  /** 첫 화면에서 고른 가진 제품. 날짜를 저장하기 전에는 화장대에 넣지 않습니다 */
  const [trial, setTrial] = useState<SavedItem | null>(null);
  /** 날짜와 함께 화장대에 넣은 제품과, 되돌릴 때 돌려놓을 그 전의 기록 */
  const [added, setAdded] = useState<{ /** 이미 화장대에 있던 제품이면 없습니다 */ own?: SavedItem; /** 살 것에도 새로 담았는지 */ want: boolean; before: SavedItem[] } | null>(null);
  /** 미뤄 둔 제품이 여럿이면 가장 빠른 것만 보여 주고 나머지는 접어 둡니다 */
  const [allWaiting, setAllWaiting] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const goal = useRef<Goal | null>(null);
  const today = todayLocal();

  const list = useMemo(() => (trial ? [trial, ...saved.filter((s) => s.productId !== trial.productId)] : saved), [trial, saved]);
  const owned = item ? list.filter((s) => s.status === 'own' && s.category === item.category) : [];
  const ownedIds = useMemo(() => new Set(list.filter((s) => s.status === 'own').map((s) => s.productId)), [list]);
  const answered = !!item && (owned.length > 0 || none);
  const result = answered ? checkPurchase(catalog, item, list, profile, today) : null;
  const verdict = result?.verdict;
  const ownId = result?.own?.productId;
  const askedId = item?.productId;
  useEffect(() => {
    if (!onAnswer) return;
    onAnswer(verdict && askedId ? { key: `${askedId}-${ownId}-${verdict}`, verdict, ownId } : null);
    return () => onAnswer(null);
  }, [onAnswer, verdict, ownId, askedId]);
  const quotes = useQuotes(result?.evidence?.slug, catalog.weekStart);
  const ownQuotes = useQuotes(result?.ownEvidence?.slug, catalog.weekStart);
  const wanted = !!item && saved.some((s) => s.productId === item.productId && s.status === 'want');
  const dueOf = (id: string) => later.find((l) => l.productId === id);
  const waiting = useMemo(() => recheck(catalog, [...later].sort((a, b) => a.due.localeCompare(b.due)), saved, profile, today), [later, saved, profile, today]);
  /** 첫 화면에서는 한 줄로 줄이고, 볼 날이 됐거나 답이 달라진 것을 앞에 둡니다. 화장대에서는 늘 폅니다 */
  const line = !!quick;
  const calls = ({ entry, changed }: (typeof waiting)[number]) => changed || (dueOf(entry.productId)?.due ?? '') <= today;
  const rows = line ? [...waiting.filter(calls), ...waiting.filter((w) => !calls(w))] : waiting;
  const history = useMemo(() => recheck(catalog, log.filter((l) => !later.some((x) => x.productId === l.productId)), saved, profile, today), [log, later, saved, profile, today]);

  /** 누른 버튼이 사라져도 길을 잃지 않게, 다음에 볼 곳으로 포커스를 옮기고 화면 밖이면 보이는 곳까지 스크롤합니다. */
  useEffect(() => {
    const to = goal.current;
    const root = rootRef.current;
    if (!to || !root) return;
    goal.current = null;
    const el = root.querySelector<HTMLElement>(`[data-goal='${to}']`) ?? root.querySelector<HTMLElement>("input[type='search']");
    if (!el) return;
    el.focus({ preventScroll: true });
    const box = el.getBoundingClientRect();
    const panel = root.closest('.panel')?.getBoundingClientRect();
    // 제목이나 검색창이 화면 위쪽 절반에 있으면 그 아래 내용도 보이므로 그대로 둡니다
    if (box.top >= (panel ? Math.max(panel.top, 0) : 72) && box.top < window.innerHeight * 0.55) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 첫 화면에서 다시 고를 때는 물음까지 보이는 맨 위로 돌아갑니다
    (to === 'title' || to === 'undo' ? el : root.closest('.l-hero') ?? root).scrollIntoView({ block: to === 'undo' ? 'center' : 'start', behavior: calm ? 'auto' : 'smooth' });
  });

  const remember = (x: Candidate, nextSaved: SavedItem[]) => {
    const r = checkPurchase(catalog, x, nextSaved, profile, today);
    const entry = { productId: x.productId, name: x.name, category: x.category, verdict: r.verdict, week: catalog.weekStart };
    setLog((prev) => [entry, ...prev.filter((l) => l.productId !== x.productId)].slice(0, 8));
  };
  /** 추천 카드에서 열었을 때도 기록에 남깁니다. */
  useEffect(() => {
    if (initial && owned.length) remember(initial, saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** 달력 일정의 주소(#check=)로 돌아오면 그 제품을 고른 채 엽니다. */
  useEffect(() => {
    const read = (e?: Event) => {
      const id = new URLSearchParams(window.location.hash.slice(1)).get('check');
      const p = id ? catalog.products[id] : undefined;
      if (!p) return;
      setItem({ productId: p.id, name: p.name, category: p.category });
      setTrial(null);
      setAdded(null);
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      if (e) goal.current = 'title';
    };
    read();
    // 첫 화면의 'AI 말대로 샀더라면'에서 가진 것을 고르면 이 주소로 넘어옵니다
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  /** answeredBefore: 지난 기록에서 고르면 '없어요'라고 이미 답한 것으로 봅니다. */
  const pick = ({ productId, name, category }: Candidate, answeredBefore = false) => {
    const x = { productId, name, category };
    setPrevious(answeredBefore
      ? later.find(entry => entry.productId === productId) ?? log.find(entry => entry.productId === productId) ?? null
      : null);
    setItem(x);
    setTrial(null);
    setAdded(null);
    setNone(answeredBefore);
    setAdding(false);
    setUndo(null);
    const has = saved.some((s) => s.status === 'own' && s.category === x.category);
    if (has) remember(x, saved);
    goal.current = has || answeredBefore ? 'title' : 'step';
  };
  const own = (x: Candidate) => {
    setSaved((prev) => addOwned(prev, x));
    setNone(false);
    setAdding(false);
    setUndo(null);
    if (item) remember(item, addOwned(saved, x));
    goal.current = 'title';
  };
  const postponeNow = (buy: Candidate, have: Candidate) => {
    setTrial(ownedIds.has(have.productId) ? null : { ...have, status: 'own', savedAt: '' });
    setAdded(null);
    setPrevious(null);
    setItem(buy);
    setNone(false);
    setAdding(false);
    setUndo(null);
    // 이미 날을 정해 둔 제품이면 빈 양식 대신 그 날짜를 보여 줍니다
    setPlanning(!dueOf(buy.productId));
    goal.current = 'title';
  };
  /** 다 쓴 제품을 화장대에서 뺍니다. 남은 것이 없으면 '없어요'와 같은 상태가 됩니다. */
  const finish = (id: string) => {
    if (trial?.productId === id) {
      setTrial(null);
      setNone(true);
      goal.current = 'title';
      return;
    }
    setAdded(null);
    const drop = (list: SavedItem[]) => list.filter((s) => s.productId !== id);
    setUndo(saved.find((s) => s.productId === id) ?? null);
    setSaved(drop);
    setNone(true);
    if (item) {
      remember(item, drop(saved));
      forget(item.productId);
    }
    goal.current = 'undo';
  };
  const restore = (x: SavedItem) => {
    const back = (list: SavedItem[]) => (list.some((s) => s.productId === x.productId) ? list : [x, ...list]);
    setSaved(back);
    setUndo(null);
    if (item) remember(item, back(saved));
    goal.current = 'title';
  };
  const reset = () => {
    setItem(null);
    setTrial(null);
    setAdded(null);
    setPlanning(false);
    setPrevious(null);
    goal.current = 'search';
  };
  const patch = (id: string, p: Pick<SavedItem, 'openedAt' | 'months'>) => {
    if (trial?.productId === id) return setTrial({ ...trial, ...p });
    const apply = (list: SavedItem[]) => list.map((s) => (s.productId === id ? { ...s, ...p } : s));
    setSaved(apply);
    if (item) remember(item, apply(saved));
  };
  const forget = (id: string) => setLater((prev) => prev.filter((l) => l.productId !== id));
  /** 다시 볼 날을 저장하고, 살 것에도 담아 둡니다. */
  const postpone = (due: string) => {
    if (!item || !verdict) return;
    const ids = [trial?.productId, item.productId];
    const adds = !isCustom(item.productId) && trial?.productId !== item.productId && !saved.some((s) => s.productId === item.productId);
    setAdded(trial || adds ? { own: trial ?? undefined, want: adds, before: saved.filter((s) => ids.includes(s.productId)) } : null);
    if (trial) {
      const put = { ...trial, savedAt: new Date().toISOString() };
      setSaved((prev) => [put, ...prev.filter((s) => s.productId !== put.productId)]);
      remember(item, list);
      setTrial(null);
    }
    setLater((prev) => [{ ...item, verdict, week: catalog.weekStart, due }, ...prev.filter((l) => l.productId !== item.productId)]);
    if (!isCustom(item.productId)) want();
  };
  /** 날짜와 함께 넣은 것을 모두 저장하기 전으로 돌립니다 */
  const takeBack = () => {
    if (!added || !item) return;
    const ids = [added.own?.productId, item.productId];
    setSaved((prev) => [...added.before, ...prev.filter((s) => !ids.includes(s.productId))]);
    setLog((prev) => prev.filter((l) => l.productId !== item.productId));
    forget(item.productId);
    setTrial(added.own ?? null);
    setAdded(null);
    goal.current = 'title';
  };
  const want = () =>
    item &&
    setSaved((prev) =>
      prev.some((s) => s.productId === item.productId) ? prev : [{ ...item, status: 'want', savedAt: new Date().toISOString() }, ...prev],
    );

  if (!item)
    return (
      <div className="chk" ref={rootRef}>
        {waiting.length > 0 && (
          <div className={`chk-history chk-waiting${line ? ' line' : ''}`}>
            <h2 className={line ? 'sr' : undefined}>미뤄 둔 제품</h2>
            <ul>
              {(!line || allWaiting ? rows : rows.slice(0, 1)).map((row) => {
                const { entry, now, changed, newWeek } = row;
                const due = dueOf(entry.productId)!.due;
                return (
                  <li key={entry.productId}>
                    <button data-due={line && calls(row) ? true : undefined} onClick={() => pick(entry, true)}>
                      <span>{entry.name}</span>
                      {!line ? (
                        <>
                          <b className={now.verdict}>최신 판정 · {now.title}</b>
                          <small className={due <= today ? 'changed' : ''}>{dueText(due, today)}</small>
                          <small className={changed ? 'changed' : ''}>
                            {changed ? '미룰 때와 답이 달라졌어요 · 이유 보기' : newWeek ? `${weekText}으로 다시 봐도 같은 답이에요` : '미룰 때와 같은 답이에요'}
                          </small>
                        </>
                      ) : (
                        <small>{changed ? '답이 달라졌어요' : due <= today ? '다시 볼 날이에요' : `${shortDate(due)}에 다시 보기`}</small>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            {line && !allWaiting && waiting.length > 1 && (
              <button className="rest" aria-label={`미뤄 둔 제품 ${waiting.length - 1}개 더 보기`} onClick={() => setAllWaiting(true)}>
                외 {waiting.length - 1}개
              </button>
            )}
          </div>
        )}
        {quick?.(postponeNow, (id) => dueOf(id)?.due)}
        <Search
          label={!onSearch ? '뭘 사려고 하세요?' : seek === 'own' ? '집에 있는 것 찾기' : '다른 제품으로 확인하기'}
          placeholder={!onSearch ? '제품이나 브랜드 이름' : seek === 'own' ? `집에 있는 ${kind ? categoryLabel(kind) : '제품'} 찾기` : '다른 제품 찾기 (제품, 브랜드)'}
          category={onSearch && seek === 'own' ? kind : undefined}
          onPick={(x) => (onSearch ? onSearch(x, seek) : pick(x))}
          onMissing={(c, name) => (onSearch && seek === 'own' ? onSearch(customItem(c, 1, name), 'own') : pick(customItem(c, 1, name)))}
          clear={!!onSearch}
          side={onSearch && { main: seek === 'own' ? '집에 있어요' : '살 거예요', label: seek === 'own' ? '살 거예요' : '집에 있어요', on: (x) => seek === 'own' || !fixed || x.category === kind, onPick: (x) => onSearch(x, seek === 'own' ? 'buy' : 'own') }}
        />
        {!example && !compact && <p className="chk-sub">가진 제품은 다음 단계에서 물어볼게요. 가입은 필요 없어요.</p>}
        {history.length + waiting.length === 0 && example && (
          <div className="chk-try">
            {example}
            {exampleItem && (
              <button className="btn" onClick={() => pick(exampleItem)}>
                이 제품으로 직접 해 보기
              </button>
            )}
          </div>
        )}
        {!compact && <p className="chk-sub">이번 주 AI가 많이 꼽은 제품으로 해 보기</p>}
        {quick ? null : compact ? (
          <div className="chk-picks">
            {EXAMPLES.map((p) => (
              <button key={p.productId} aria-label={`${p.name} 확인하기`} onClick={() => pick(p)}>
                {p.name.split(/\s+/)[0]} {categoryLabel(p.category)}
              </button>
            ))}
          </div>
        ) : (
        <div className="chk-examples">
          {EXAMPLES.map((p) => (
            <button key={p.productId} onClick={() => pick(p)}>
              <span className="rec-thumb" style={artStyle(p.category, p.productId)}>
                <ProductArt category={p.category} id={p.productId} size={40} />
              </span>
              <span>
                <small>{categoryLabel(p.category)}</small>
                {p.name}
              </span>
            </button>
          ))}
        </div>
        )}
        {history.length > 0 && (
          <div className="chk-history">
            <h3>지난번에 물어본 제품</h3>
            <ul>
              {history.map(({ entry, now, changed, newWeek }) => (
                <li key={entry.productId}>
                  <button onClick={() => pick(entry, true)}>
                    <span>{entry.name}</span>
                    <b className={now.verdict}>{now.title}</b>
                    {changed ? <small className="changed">지난번과 답이 달라졌어요 · 이유 보기</small> : newWeek ? <small>새 주 데이터로 다시 봐도 같아요</small> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );

  const label = categoryLabel(item.category);
  const earlier = previous?.productId === item.productId && result && previous.verdict !== result.verdict ? previous : null;
  const titles = { use: '있는 것부터 쓰기', buy: '사도 돼요', unsure: '아직 비교할 수 없어요' };
  const together = result?.evidence?.both != null && result.own ? weeklyBoth(result.evidence.slug, item.productId, result.own.productId) : null;
  return (
    <div className="chk" ref={rootRef}>
      <div className="chk-item">
        <span className="rec-thumb" style={artStyle(item.category, item.productId)}>
          <ProductArt category={item.category} id={item.productId} size={26} />
        </span>
        <div>
          <small>사려는 {label}</small>
          <strong>{item.name}</strong>
        </div>
        <button className="icon-btn" aria-label="다른 제품 확인하기" onClick={reset}>
          <X size={18} weight="bold" />
        </button>
      </div>

      <Fold on={planning && owned.length > 0} label={`가진 ${label} ${owned.length}개 고치기`}>
      <div data-goal="step" tabIndex={-1} className="chk-step">
        {owned.length > 0 && (
          <>
            <p className="chk-q">지금 가진 {label}</p>
            <ul className="chk-owned">
              {owned.map((o) => (
                <li key={o.productId}>
                  <div className="chk-owned-row">
                    <span>{o.name}</span>
                    <button onClick={() => finish(o.productId)} aria-label={`${o.name} 다 썼어요`}>
                      다 썼어요
                    </button>
                  </div>
                  <Opened item={o} onChange={(p) => patch(o.productId, p)} />
                </li>
              ))}
            </ul>
          </>
        )}
        {undo && (
          <p className="chk-undo" role="status">
            {undo.name} 제품을 화장대에서 뺐어요.{' '}
            <button data-goal="undo" onClick={() => restore(undo)}>되돌리기</button>
          </p>
        )}
        {answered && !adding && (
          <button
            className="chk-more"
            onClick={() => {
              setAdding(true);
              goal.current = 'search';
            }}
          >
            <Plus size={14} weight="bold" aria-hidden /> {owned.length ? `가진 ${label} 더 넣기` : `가진 ${label} 넣기`}
          </button>
        )}
        {(!answered || adding) && (
          <>
            {!owned.length && <p className="chk-q">지금 가지고 있는 {label}, 있나요?</p>}
            <Search
              label={`가진 ${label} 찾기`}
              placeholder="제품이나 브랜드 이름"
              category={item.category}
              exclude={ownedIds}
              onPick={own}
              onMissing={(c, name) => own(customItem(c, 1, name))}
            />
            <div className="chk-chips">
              {ownSuggestions(catalog, item, 8)
                .filter((p) => !ownedIds.has(p.productId))
                .slice(0, 3)
                .map((p) => (
                  <button key={p.productId} onClick={() => own(p)}>
                    {p.name}
                  </button>
                ))}
              {!isCustom(item.productId) && !ownedIds.has(item.productId) && <button onClick={() => own(item)}>이 제품이 이미 있어요</button>}
              <button onClick={() => own(customItem(item.category))}>다른 {label} 있어요</button>
              {!owned.length && (
                <button
                  className="none"
                  onClick={() => {
                    setNone(true);
                    setAdding(false);
                    remember(item, saved);
                    goal.current = 'title';
                  }}
                >
                  없어요
                </button>
              )}
            </div>
          </>
        )}
      </div>
      </Fold>

      {/* 제목은 포커스를 받아 읽히므로, 여기서는 이유만 알립니다 */}
      <p className="sr" role="status">
        {result?.body}
      </p>
      <div>
        {result && (
          <div key={`${item.productId}-${result.own?.productId}-${result.reason}`} className={`chk-verdict ${result.verdict}`}>
            <p className="chk-title" role="heading" aria-level={compact ? 2 : 3} data-goal="title" tabIndex={-1}>
              {result.title}
              {compact && result.evidence && <CoatsMark evidence={result.evidence} />}
            </p>
            <p className="chk-body">
              <Because result={result} />
            </p>
            {earlier && (
              <p className="chk-timing">
                {earlier.week.slice(5).replace('-', '월 ')}일 주에 저장한 답은 ‘{titles[earlier.verdict]}’였어요. 위는 현재 화장대와 {weekText} 기준의 답이에요.
              </p>
            )}
            {result.timing && <p className="chk-timing">{result.timing}</p>}
            <div className="chk-next">
              {result.verdict === 'buy' && hasName(item) ? (
                <a className="btn primary" href={shoppingUrl(item.name)} target="_blank" rel="noopener noreferrer">
                  <ShoppingBagOpen size={18} weight="bold" aria-hidden /> 쇼핑 검색으로 가격 보기
                </a>
              ) : result.verdict === 'unsure' ? (
                <button className="btn primary later-open" onClick={() => {
                  if (result.change === 'buy') {
                    reset();
                    requestAnimationFrame(() => rootRef.current?.querySelector<HTMLInputElement>("input[type='search']")?.focus());
                  } else if (adding) rootRef.current?.querySelector<HTMLInputElement>('[data-goal="search"]')?.focus();
                  else {
                    goal.current = 'search';
                    setAdding(true);
                  }
                }}>
                  {result.change === 'buy' ? '사려는 것 바꾸기' : '집에 있는 것 바꾸기'}
                </button>
              ) : result.verdict === 'use' ? (
                <Postpone
                  key={item.productId}
                  start={planning}
                  item={item}
                  result={result}
                  today={today}
                  week={catalog.weekStart}
                  later={dueOf(item.productId)}
                  onSave={postpone}
                  onCancel={() => forget(item.productId)}
                  onFinish={() => result.own && finish(result.own.productId)}
                />
              ) : null}
            </div>
            {added && (
              <p className="chk-undo" role="status">
                {added.own && `${added.own.name}${josa(added.own.name, '은', '는')} 내 화장대에`}
                {added.own && added.want && ', '}
                {added.want && `${item.name}${josa(item.name, '은', '는')} 살 것에`} 넣었어요. <button onClick={takeBack}>되돌리기</button>
              </p>
            )}
            {result.verdict === 'unsure' && (
              <details open={planning || dueOf(item.productId) ? true : undefined}>
                <summary>지금 비교하기 어렵다면</summary>
                <Postpone start={planning} item={item} result={result} today={today} week={catalog.weekStart}
                  later={dueOf(item.productId)} onSave={postpone} onCancel={() => forget(item.productId)}
                  onFinish={() => result.own && finish(result.own.productId)} />
              </details>
            )}
            <Why fold={!!compact}>
            <Meet item={item} result={result} />
            {hasLayers(item.category) ? (
              <a className="chk-door" href={`/layers#mine=${item.category}`}>
                가진 것에 하나 더 사면 얼굴에 몇 mm인지 보기
              </a>
            ) : (
              ['base', 'eye', 'lip'].includes(item.category) && (
                <a className="chk-door" href="/recommendBySkin">
                  사기 전에, AI가 꼽은 색을 얼굴에 입혀 보기
                </a>
              )
            )}
            {result.evidence && (
              <div className="chk-evidence">
                <Evidence item={item.name} result={result} />
                {together && <TogetherRecord weeks={together} />}
                {result.own && (
                  <Traits a={traitsOf(quotes?.file, item.productId)} b={traitsOf(result.ownEvidence ? ownQuotes?.file : quotes?.file, result.own.productId)} />
                )}
                {quotes?.file ? (
                  <QuoteList
                    key={item.productId + (result.own?.productId ?? '')}
                    file={quotes.file}
                    items={[item, ...(result.evidence.own && result.own ? [result.own] : [])]}
                  />
                ) : (
                  quotes && <QuoteStatus state={quotes} />
                )}
                <p className="chk-links">
                  <a href={`/q/${result.evidence.slug}`}>AI 답 모아 보기</a>
                  <a href={genrankQuestionUrl(result.evidence.slug)} target="_blank" rel="noopener">
                    GenRank.com 질문
                  </a>
                  {!isCustom(item.productId) && (
                    <a href={genrankEntityUrl(catalog.products[item.productId]?.slug)} target="_blank" rel="noopener">
                      GenRank.com 제품
                    </a>
                  )}
                </p>
              </div>
            )}
            </Why>
            {result.caution && <p className="chk-caution">{result.caution}</p>}
            <div className="chk-actions">
              {result.reason === 'expired' && result.own && (
                <button className="btn" onClick={() => {
                  patch(result.own!.productId, { openedAt: undefined, months: undefined });
                  goal.current = 'title';
                }}>
                  새것으로 바꿨어요
                </button>
              )}
              {result.verdict === 'buy' && !isCustom(item.productId) && !ownedIds.has(item.productId) && (
                <button className="btn" onClick={want} disabled={wanted}>
                  <BagSimple size={18} weight="bold" aria-hidden />
                  {wanted ? '담아 뒀어요' : '살 것에 담기'}
                </button>
              )}
              {result.verdict === 'unsure' && hasName(item) && (
                <a className="btn" href={shoppingUrl(item.name)} target="_blank" rel="noopener noreferrer">
                  <ShoppingBagOpen size={18} weight="bold" aria-hidden /> 쇼핑 검색
                </a>
              )}
              <button className="btn" onClick={reset}>
                <ArrowCounterClockwise size={16} weight="bold" aria-hidden /> 다른 제품 확인
              </button>
            </div>
            <p className="chk-src">출처: GenRank.com, {weekText}. AI의 의견이고, 제품 이름은 GenRank.com이 정리한 기준으로 셌어요. 성분과 사용감은 비교하지 않아요.</p>
          </div>
        )}
      </div>
    </div>
  );
}
