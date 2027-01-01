'use client';
/**
 * 이번 주 발견: AI가 "하나만 고르면"이라며 고른 그 하나가 주마다 달랐습니다. 원문의 그 문장을 주별로 놓습니다.
 * 처음에는 가장 많이 바뀐 질문을 보여 주고, 한 번도 안 바뀐 질문도 고를 수 있습니다. 첫 모습은 첫 HTML에 들어갑니다.
 */
import { useState } from 'react';
import rawCatalog from '@/data/catalog.json';
import { genrankQuestionUrl } from '@/lib/genrank-links';
import { josa } from '@/lib/josa';
import { shortDate } from '@/lib/later';
import { only, thing, turned } from '@/lib/only';
import { shortQ } from '@/lib/recommend';
import type { Catalog } from '@/lib/types';

const catalog = rawCatalog as Catalog;
const text = (slug: string) => catalog.questions[slug]?.text ?? slug;

export function Only() {
  const [slug, setSlug] = useState(only.questions[0]?.slug);
  const now = only.questions.find((q) => q.slug === slug);
  if (!now) return null;
  const what = thing(text(slug));
  const still = only.questions.filter((q) => q.kinds === 1).length;
  return (
    <section id="only" className="l-section" aria-labelledby="only-title">
      <div className="band tint butter">
      <h2 id="only-title" className="l-h2">
        AI가 “하나만 고르면”이라던 {what}, {turned(now)}
      </h2>
      <p className="l-lead">
        {only.ai}는 답 {only.answers}편 가운데 <b>{only.said}편</b>에서 “하나만 고르면”이라고 했어요. 다른 AI {only.others.ais}곳은 {only.others.answers}편 가운데 {only.others.said}편이에요.
      </p>
      <label className="only-pick">
        <span className="sr">어떤 질문</span>
        <select value={slug} onChange={(e) => setSlug(e.target.value)}>
          {only.questions.map((q) => (
            <option key={q.slug} value={q.slug}>
              {shortQ(text(q.slug))} ({q.kinds}개)
            </option>
          ))}
        </select>
      </label>
      </div>
      <ol className="only-list" aria-live="polite">
        {now.picks.map((p, i) => {
          const last = i === now.picks.length - 1;
          return (
            <li key={p.week}>
              <span>{shortDate(p.week)} 주</span>
              {last || now.kinds === 1 ? <b>{p.name}</b> : <s>{p.name}</s>}
              <q>{p.q}</q>
            </li>
          );
        })}
      </ol>
      <p className="only-then">
        {now.kinds > 1 ? `그 말대로 매번 샀다면 ${what}${josa(what, '이', '가')} ${now.kinds}개예요. 그래서 사기 전에 집에 있는 것부터 봐요.` : `이 질문의 답은 바뀌지 않았어요. 이미 있다면 새로 살 것이 없어요.`}
      </p>
      <p className="l-note">
        어느 제품인지 분명한 답만 적었어요. “지성은 이것, 건성은 저것”처럼 조건이 붙은 답은 뺐어요. 두 번 이상 분명히 말한 질문 {only.questions.length}개 가운데 {still}개는 한 번도 바뀌지 않았어요. AI 답은 물을 때마다 달라질 수 있고, 틀렸다는 뜻은 아니에요. {shortDate(only.weeks[0])}~{shortDate(only.weeks.at(-1)!)} 주 측정,{' '}
        <a href={genrankQuestionUrl(slug)} target="_blank" rel="noopener">
          GenRank.com 질문
        </a>
      </p>
    </section>
  );
}
