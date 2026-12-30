/**
 * AI가 "하나만 고르면"이라고 말한 답을 찾고, 그 하나가 무엇이었는지 원문에서 읽습니다. scripts/history.ts가 주마다 부릅니다.
 *
 * 부풀리지 않으려고 이렇게 읽습니다.
 *   - "하나만 고르면"이 든 문장이 제품 하나만 말할 때만 그 제품으로 봅니다.
 *   - "지성은 A, 건성은 B"처럼 조건이 붙거나 둘 이상이면 어느 것인지 정하지 않습니다.
 *   - "하나만 고르면 A, 더 가벼운 걸 원하면 B"는 조건 없이 먼저 말한 A로 봅니다.
 *   - "이 제품"이라고만 하면 바로 앞에서 말한 제품으로 봅니다.
 */
import { sameLine } from '../lib/check';
import type { Only } from '../lib/types';
import type { History } from './history';

const SAY = /(하나|한 개|한 가지|1개|한 제품)만(?: 먼저| 딱)?\s*(?:고르|고른|골라|꼽|산다|사려|추천|선택)/;
const plain = (s: string) => s.toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
const words = (s: string) => s.replace(/\(.*?\)/g, ' ').split(/[\s\-–—,/·]+/).map(plain).filter((w) => w.length >= 2);

export type Said = { /** 그 하나. 정할 수 없으면 null */ pick: string | null; /** 원문의 그 문장 */ q: string };

/** text에 "하나만 고르면"이 없으면 null */
export function readOnly(text: string, names: string[]): Said | null {
  // 출처 링크 안의 글자는 답이 아니므로 먼저 지웁니다
  const body = text.replace(/\(\[[^\]]*\]\([^)]*\)[^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  const at = SAY.exec(body);
  if (!at) return null;
  const line = body.slice(at.index).split('\n').map((l) => l.trim()).filter(Boolean);
  // "하나만 고르면:" 다음 줄에 답이 오기도 합니다
  const first = plain(line[0]).length < 14 && line[1] ? `${line[0]} ${line[1]}` : line[0];
  const end = first.search(/[.!?](?:\s|\*|$)/);
  const q = first.slice(0, end < 0 ? 160 : end + 1).replace(/[*`_]/g, '').trim();

  const list = [...new Set(names)];
  const has = (name: string, s: string) => {
    const own = words(name);
    const rest = new Set(list.filter((n) => n !== name).flatMap(words));
    const hit = own.filter((w) => s.includes(w));
    // 브랜드가 하나뿐이면 브랜드만으로, 같은 브랜드가 또 있으면 그 제품에만 있는 낱말로 알아봅니다
    return rest.has(own[0]) ? hit.includes(own[0]) && hit.some((w) => !rest.has(w)) : hit.includes(own[0]);
  };
  const inName = new Set(list.flatMap(words));
  /** 제품 이름이 아닌 낱말이 '~면, ~땐, ~은, ~는'으로 끝나면 조건이 붙은 것으로 봅니다 */
  const bound = (s: string) => s.split(/\s+/).map(plain).some((w) => /(면|땐|때는|은|는|엔)$/.test(w) && !inName.has(w));
  const rest = q.replace(SAY, '').replace(/^[^\s,:—]*[\s,:—]*/, '');
  const clause = rest.split(/,|—/)[0];
  for (const s of [clause, rest]) {
    const said = list.filter((n) => has(n, plain(s)));
    if (said.length === 1 && !bound(s)) return { pick: said[0], q };
  }
  const said = list.filter((n) => has(n, plain(q)));
  if (!said.length && /이 제품|이걸|이거|이 (?:립|크림|세럼|토너)/.test(q)) {
    const before = body.slice(0, at.index).split('\n').filter((l) => l.trim());
    for (const l of before.reverse()) {
      const near = list.filter((n) => has(n, plain(l)));
      if (near.length) return { pick: near.length === 1 ? near[0] : null, q };
    }
  }
  return { pick: null, q };
}

/** 8주를 모두 잰 AI마다 "하나만 고르면"이라고 말한 답을 세고, 가장 많이 말한 AI의 그 하나를 질문마다 주별로 적습니다. */
export function buildOnly(history: History, weeks: string[], steady: number, slugs: string[]): Only {
  const rows = history.models.flatMap((id, i) => {
    if (!(steady & (1 << i))) return [];
    let [answers, said] = [0, 0];
    for (const w of weeks)
      for (const slug of slugs) {
        const row = history.weeks[w][slug];
        if (row && row.ok & (1 << i)) answers++;
        if (row?.only?.[i]) said++;
      }
    return [{ i, ai: history.names?.[id] ?? id, answers, said }];
  });
  const top = [...rows].sort((a, b) => b.said - a.said)[0];
  const others = rows.filter((r) => r !== top);
  const questions = slugs.flatMap((slug) => {
    const picks = weeks.flatMap((week) => {
      const x = history.weeks[week][slug]?.only?.[top.i];
      return x?.pick ? [{ week, name: x.pick, q: x.q }] : [];
    });
    const kinds: string[] = [];
    for (const { name } of picks) if (!kinds.some((k) => k === name || sameLine(k, name))) kinds.push(name);
    return picks.length > 1 ? [{ slug, picks, kinds: kinds.length }] : [];
  });
  return {
    weeks,
    ai: top.ai,
    said: top.said,
    answers: top.answers,
    others: { ais: others.length, said: others.reduce((n, r) => n + r.said, 0), answers: others.reduce((n, r) => n + r.answers, 0) },
    // 많이 바뀐 것부터. 한 번도 안 바뀐 질문도 그대로 둡니다
    questions: questions.sort((a, b) => b.kinds - a.kinds || a.picks.length - b.picks.length || a.slug.localeCompare(b.slug)),
  };
}
