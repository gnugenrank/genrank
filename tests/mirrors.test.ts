/** 첫 화면의 거울: 보여 줄 립이 실제 답에서 나왔는지, 자료가 비는 주에도 깨지지 않는지 */
import assert from 'node:assert/strict';
import { followed } from '../lib/followed';
import { lipMirror } from '../lib/mirrors';
import { studioUrl } from '../lib/studio-url';

const lip = lipMirror();
if (lip) {
  const run = followed.runs.find((r) => r.slug === lip.slug && r.ai === lip.ai)!;
  for (const p of lip.picks) {
    assert.ok(p.weeks >= 1 && p.weeks === run.first.filter((f) => f[0] === p.name).length, `${p.name}을 꼽은 주 수`);
    assert.ok(p.shades.length >= 1 && p.shades.length <= 6);
    for (const s of p.shades) assert.match(s.color, /^#[0-9a-f]{6}$/i);
  }
  assert.ok(lip.colors >= lip.picks.reduce((n, p) => n + p.shades.length, 0));
}
assert.equal(lipMirror([]), null);
assert.equal(lipMirror([{ slug: 'beauty-lip-best-general', ai: 'x', first: [['색을 모르는 립']] }] as typeof followed.runs), null);

assert.equal(studioUrl(), '/recommendBySkin');
const back = new URLSearchParams(studioUrl({ ai: 'A B', lip: '토니모리 - 립', shade: '#01 & 로즈' }).split('#').slice(1).join('#'));
assert.deepEqual([back.get('ai'), back.get('lip'), back.get('shade')], ['A B', '토니모리 - 립', '#01 & 로즈']);
console.log('거울 테스트 통과');
