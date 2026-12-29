'use client';
/**
 * /tone에서 기억해 둔 내 피부 호수를 한 줄로 보여 줍니다. 다른 페이지의 단계 안에 넣어 쓰는 작은 조각입니다.
 * 기억해 둔 값이 없으면 재러 가는 링크만 보여 줍니다. 서버에서는 링크만 그려서 글이 처음 HTML에 들어갑니다.
 */
import { useEffect, useState } from 'react';
import { readSaved, savedSentence, type SavedSkin } from '@/lib/tone-saved';

export function SavedShade({ className }: { className?: string }) {
  const [saved, setSaved] = useState<SavedSkin | null>(null);
  useEffect(() => setSaved(readSaved()), []);
  return (
    <p className={className}>
      {saved ? `${savedSentence(saved)} ` : '내 피부에 맞는 호수를 모른다면 '}
      <a href="/tone">{saved ? '다시 재기' : '사진으로 내 호수 재기'}</a>
    </p>
  );
}
