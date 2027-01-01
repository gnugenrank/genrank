/** 첫 화면의 이번 주 발견 한 문장. 원문과 나머지 발견은 /found에 있습니다. */
import rawCatalog from '@/data/catalog.json';
import { genrankQuestionUrl } from '@/lib/genrank-links';
import { only, thing, turned } from '@/lib/only';
import type { Catalog } from '@/lib/types';

export function Brief() {
  const top = only.questions[0];
  if (!top) return null;
  return (
    <section id="brief" className="brief tint butter" aria-labelledby="brief-title">
      <h2 id="brief-title" className="l-h2">
        AI가 “하나만 고르면”이라며 꼽은 {thing((rawCatalog as Catalog).questions[top.slug].text)}, {turned(top)}
      </h2>
      <p>
        <a className="l-cta" href="/found">
          이번 주 발견 보기
        </a>
        <small>
          {only.ai}의 답,{' '}
          <a href={genrankQuestionUrl(top.slug)} target="_blank" rel="noopener">
            GenRank.com 질문
          </a>
        </small>
      </p>
    </section>
  );
}
