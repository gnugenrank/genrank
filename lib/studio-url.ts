export type StudioLook = { ai?: string; slug?: string; lip?: string; shade?: string };
/** 고른 것을 그대로 들고 들어가는 주소. 뒤쪽 값은 public/recommendBySkin/studio.mjs가 읽습니다. */
export const studioUrl = ({ ai, slug, lip, shade }: StudioLook = {}) => {
  const q = new URLSearchParams(Object.entries({ ai, q: slug, lip, shade }).filter((e): e is [string, string] => !!e[1]));
  return `/recommendBySkin${q.size ? `#${q}` : ''}`;
};
