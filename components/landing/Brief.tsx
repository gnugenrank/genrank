'use client';
/** 첫 화면의 이번 주 발견. "하나만 고르면"이라던 이름에 차례로 줄이 그어지고 마지막만 남습니다. 원문과 나머지는 /found에 있습니다. */
import type { CSSProperties } from 'react';
import rawCatalog from '@/data/catalog.json';
import { genrankQuestionUrl } from '@/lib/genrank-links';
import { shortDate } from '@/lib/later';
import { only, thing, turned } from '@/lib/only';
import type { Catalog } from '@/lib/types';
import { tag } from './Followed';
import { useSeen } from './Motion';

export function Brief() {
  const [ref, seen] = useSeen<HTMLOListElement>(0.6);
  const top = only.questions[0];
  if (!top) return null;
  const names = [...new Set(top.picks.map((p) => p.name))];
  return (
    <section id="brief" className="l-section brief" aria-labelledby="brief-title">
      <h2 id="brief-title" className="l-h2">
        AI가 “하나만 고르면”이라던 {thing((rawCatalog as Catalog).questions[top.slug].text)}, {turned(top)}
      </h2>
      <ol ref={ref} data-seen={seen}>
        {top.picks.map((p, i) => (
          <li key={p.week} style={{ '--i': i } as CSSProperties}>
            {i === top.picks.length - 1 ? <b>{tag(p.name, names)}</b> : <s>{tag(p.name, names)}</s>}
            <small>{shortDate(p.week)} 주</small>
          </li>
        ))}
      </ol>
      <p className="brief-go">
        <a href="/found">원문과 다른 발견 보기</a>
      </p>
      <p className="can-src">
        {only.ai}의 답,{' '}
        <a href={genrankQuestionUrl(top.slug)} target="_blank" rel="noopener">
          GenRank.com 질문
        </a>
        . 답은 물을 때마다 달라질 수 있고, 틀렸다는 뜻은 아니에요.
      </p>
    </section>
  );
}
