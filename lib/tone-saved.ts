/**
 * /tone에서 잰 내 피부 호수를 이 기기에만 기억하고, 다른 페이지(/mirror 베이스 단계 등)가 읽어 쓰게 합니다.
 * 사진과 화소 값은 담지 않습니다. 호수, 톤, 어떻게 쟀는지, 잰 날짜만 담습니다.
 */
import { UNDERTONE_LABEL, type SkinShade, type Undertone } from './tone';

export const SKIN_KEY = 'hangyeop:tone-skin:v1';
export type SavedSkin = { text: string; undertone: Undertone; basis: SkinShade['basis']; at: string };

const BASES = ['anchor', 'paper', 'rough'];
const TONES = ['warm', 'neutral', 'cool'];

export const toSaved = (me: SkinShade, today: string): SavedSkin => ({ text: me.text, undertone: me.undertone, basis: me.basis, at: today });

/** 저장된 글자를 읽습니다. 없거나 모양이 다르면 null */
export function parseSaved(raw: string | null | undefined): SavedSkin | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<SavedSkin> | null;
    if (!v || typeof v.text !== 'string' || !v.text || v.text.length > 60) return null;
    if (!TONES.includes(v.undertone as string) || !BASES.includes(v.basis as string)) return null;
    if (typeof v.at !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.at)) return null;
    return { text: v.text, undertone: v.undertone!, basis: v.basis!, at: v.at };
  } catch {
    return null;
  }
}

/** 다른 페이지에 한 줄로 보여 줄 말. 어림값이면 어림값이라고 말합니다. */
export function savedSentence(s: SavedSkin): string {
  const [, m, d] = s.at.split('-').map(Number);
  const how = s.basis === 'rough' ? ' 흰 종이 없이 잰 어림값이에요.' : s.basis === 'paper' ? ' 흰 종이로 조명을 맞춰 쟀어요.' : '';
  const text = s.text.replace(' (어림값)', '');
  return `${m}월 ${d}일에 잰 내 피부는 ${text}, ${UNDERTONE_LABEL[s.undertone]} 톤이에요.${how}`;
}

export function readSaved(): SavedSkin | null {
  try {
    return parseSaved(localStorage.getItem(SKIN_KEY));
  } catch {
    return null;
  }
}
export function writeSaved(s: SavedSkin | null): boolean {
  try {
    if (s) localStorage.setItem(SKIN_KEY, JSON.stringify(s));
    else localStorage.removeItem(SKIN_KEY);
    return true;
  } catch {
    return false;
  }
}
