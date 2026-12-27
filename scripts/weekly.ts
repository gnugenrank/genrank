/**
 * 주마다 무엇이 달라졌는지 셉니다. scripts/history.ts가 새 주를 더한 다음 불러 data/weekly.json을 만듭니다.
 *
 *   questions  질문마다 8주 동안 나온 제품 수와, 8주 모두 나온 제품
 *   changes    지난주와 이번 주에 판정이 달라진 실제 제품 짝. 두 주 모두 lib/check.ts의 같은 규칙으로 판정합니다
 *
 * 발견을 부풀리지 않으려고, 이름 하나가 다른 이름에 들어 있으면 한 제품으로 합칩니다.
 * 그러면 나온 제품 수는 적게, 매주 나온 제품 수는 많게 잡힙니다.
 */
import { checkPurchase } from '../lib/check';
import { questionCategory } from '../lib/config';
import type { Catalog, Category, Product, Weekly, WeeklyChange } from '../lib/types';
import { norm } from './clean';
import type { History } from './history';

const bits = (n: number) => n.toString(2).replace(/0/g, '').length;
const plain = (key: string) => key.replace(/[()\[\]\-–—_,/·&]/g, '');

/** seen: 이름 → 꼽힌 주(비트). 짧은 이름부터 묶어, 짧은 이름을 품은 이름을 같은 묶음에 넣습니다. */
export function groupNames(seen: Record<string, number>): string[][] {
  const groups: string[][] = [];
  for (const key of Object.keys(seen).sort((a, b) => a.length - b.length || a.localeCompare(b))) {
    const hit = groups.find((g) => g.some((k) => plain(k).length >= 5 && plain(key).includes(plain(k))));
    if (hit) hit.push(key);
    else groups.push([key]);
  }
  return groups;
}

function countQuestion(history: History, weeks: string[], steady: number, slug: string, label: Map<string, string>): Weekly['questions'][string] {
  const seen: Record<string, number> = {};
  weeks.forEach((w, i) => {
    for (const [key, mask] of Object.entries(history.weeks[w][slug]?.picks ?? {})) if (mask & steady) seen[key] = (seen[key] ?? 0) | (1 << i);
  });
  const all = (1 << weeks.length) - 1;
  const groups = groupNames(seen);
  const every = groups.filter((g) => g.reduce((m, k) => m | seen[k], 0) === all);
  return {
    total: groups.length,
    every: every.map((g) => {
      const best = [...g].sort((a, b) => bits(seen[b]) - bits(seen[a]))[0];
      return { name: label.get(best) ?? null, keys: g.filter((k) => seen[k] === all) };
    }),
  };
}

/** 그 주의 답으로 판정에 쓸 자료를 만듭니다. 제품은 이번 주 목록에 있는 것만 봅니다. */
function weekCatalog(history: History, week: string, catalog: Catalog): Catalog {
  const products = Object.values(catalog.products);
  const questions = Object.fromEntries(
    Object.values(catalog.questions).map((q) => {
      const row = history.weeks[week][q.slug] ?? { ok: 0, picks: {} };
      const items = products.flatMap((p) => {
        const mask = p.category === questionCategory(q.slug) ? (row.picks[norm(p.name)] ?? 0) : 0;
        return mask ? [{ productId: p.id, aiCount: bits(mask), aiTotal: bits(row.ok), mentions4w: 0, by: history.models.flatMap((_, i) => (mask & (1 << i) ? [i] : [])) }] : [];
      });
      return [q.slug, { ...q, items }];
    }),
  );
  return { ...catalog, weekStart: week, questions };
}

const ORDER: Category[] = ['cream', 'sun', 'serum', 'toner', 'base', 'lip', 'cleansing', 'eye'];

export function findChanges(history: History, prevWeek: string, catalog: Catalog): WeeklyChange[] {
  // 답한 AI가 달라졌으면 추천이 바뀐 것인지 알 수 없어 견주지 않습니다
  const answered = (w: string) => Object.values(history.weeks[w]).reduce((m, q) => m | q.ok, 0);
  if (answered(prevWeek) !== answered(catalog.weekStart)) return [];
  const [before, after] = [weekCatalog(history, prevWeek, catalog), weekCatalog(history, catalog.weekStart, catalog)];
  const live = (c: Catalog) => new Set(Object.values(c.questions).flatMap((q) => q.items.map((i) => i.productId)));
  const [a, b] = [live(before), live(after)];
  const products = Object.values(catalog.products).filter((p) => a.has(p.id) && b.has(p.id));
  const judge = (c: Catalog, item: Product, own: Product) =>
    checkPurchase(c, { productId: item.id, name: item.name, category: item.category }, [{ productId: own.id, name: own.name, category: own.category, status: 'own', savedAt: '' }], null);
  const count = (c: Catalog, slug: string, id: string) => c.questions[slug].items.find((i) => i.productId === id)?.aiCount ?? 0;

  const found: (WeeklyChange & { score: number })[] = [];
  for (const item of products)
    for (const own of products) {
      // 같은 브랜드는 이름 표기만 바뀐 것일 수 있어 예로 쓰지 않습니다
      if (item === own || item.category !== own.category || item.name.split(/\s+/)[0] === own.name.split(/\s+/)[0]) continue;
      const [x, y] = [judge(before, item, own), judge(after, item, own)];
      // 한쪽 주에는 두 제품을 AI 2곳 이상이 꼽았거나 쓰임이 갈렸던, 분명한 답이어야 합니다
      if (x.verdict === y.verdict || ![x.reason, y.reason].some((r) => r === 'covered' || r === 'different')) continue;
      // 화면이 실제로 내놓는 답과 같아야 합니다
      if (judge(catalog, item, own).reason !== y.reason) continue;
      const slug = (y.verdict === 'use' ? y : x.verdict === 'use' ? x : y).evidence?.slug;
      if (!slug) continue;
      const row = { item: count(after, slug, item.id), own: count(after, slug, own.id) };
      const was = { item: count(before, slug, item.id), own: count(before, slug, own.id) };
      found.push({
        itemId: item.id, ownId: own.id, category: item.category, slug,
        before: { verdict: x.verdict, title: x.title, ...was },
        after: { verdict: y.verdict, title: y.title, ...row, weak: y.reason === 'weak' },
        score: Math.max(Math.min(row.item, row.own), Math.min(was.item, was.own)) * 100 + (row.item + was.item) * 10 + row.own + was.own,
      });
    }
  const out: WeeklyChange[] = [];
  for (const [from, to] of [['buy', 'use'], ['use', 'unsure'], ['unsure', 'use']] as const) {
    const rows = found.filter((f) => f.before.verdict === from && f.after.verdict === to && !out.some((o) => o.category === f.category));
    const best = rows.sort((p, q) => ORDER.indexOf(p.category) - ORDER.indexOf(q.category) || q.score - p.score || p.itemId.localeCompare(q.itemId) || p.ownId.localeCompare(q.ownId))[0];
    if (best) {
      const { score: _score, ...row } = best;
      out.push(row);
    }
  }
  return out;
}

export function buildWeekly(history: History, weeks: string[], steady: number, catalog: Catalog): Weekly {
  const label = new Map(Object.values(catalog.products).map((p) => [norm(p.name), p.name]));
  for (const w of weeks)
    for (const q of Object.values(history.weeks[w])) for (const names of Object.values(q.first ?? {})) for (const n of names) if (!label.has(norm(n))) label.set(norm(n), n);
  const prev = weeks.at(-2)!;
  return {
    weeks,
    ais: bits(steady),
    questions: Object.fromEntries(Object.keys(catalog.questions).map((slug) => [slug, countQuestion(history, weeks, steady, slug, label)])),
    changes: findChanges(history, prev, catalog),
  };
}
