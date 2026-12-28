import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Comparison,closestPair,deltaE} from '../../../public/recommendBySkin/comparison.mjs'
import {CosmeticLibrary} from '../../../public/recommendBySkin/lip-library.mjs'
import {look} from '../../../public/recommendBySkin/palette.mjs'
import {SwatchParser} from '../_lip/extract.ts'
import {ProductResolver} from '../_lip/sources.ts'
const read=file=>JSON.parse(readFileSync(new URL('../_lip/'+file,import.meta.url)))
const saved={...read('last-good.json'),...read('cosmetics.json')}
const products={base:'헤라 리플렉션 스킨 글로우 쿠션',lip:'토니모리 - 퍼펙트립스 쇼킹립',eye:'에뛰드 컬픽스 마스카라',cheek:'에뛰드 러블리 쿠키 블러셔'}
const catalog=new CosmeticLibrary(()=>{})
catalog.seed(saved,[])
test('all four default layers have attributed colors before any fetch',()=>{
  const p=look('#e9c0a2',1,products,{},.8,catalog)
  for(const k in products){
    assert.ok(p.alpha[k]>0)
    assert.ok(p.info[k].url.startsWith('https://'))
  }
  assert.equal(p.info.base.delta,0)
  assert.match(p.info.base.label,/21N1/)
  assert.equal(p.lashes,'curl')
})
test('base shade is chosen by Lab distance across the actual product range',()=>{
  for(const tone of ['#9c6551','#ffe4ce','#dbb690']){
    const p=look(tone,2,products,{},1,catalog)
    assert.equal(p.info.base.delta,Math.min(...catalog.options(products.base).map(s=>deltaE(tone,s.color))))
  }
  assert.equal(look('#eecf99',1,{...products,base:'unknown'},{},1,catalog).alpha.base,0)
})
test('same number on two cushions is not the same RGB',()=>{
  const shade=k=>catalog.options(k).find(x=>x.label.startsWith('21N1')).color
  assert.notEqual(shade(products.base),shade('헤라 블랙 쿠션'))
})
test('official button CSS is associated with its own shade label',()=>{
  const resolver=new ProductResolver()
  const html='<title>Black Cushion</title><li data-color-code="21N1" data-kor-name="VANILLA"><span class="chipcell" style="background-color:rgb(242, 207, 181)"></span></li>'
  const result=new SwatchParser(resolver).read(html,resolver.find('헤라 블랙 쿠션'))
  assert.deepEqual(result.shades,[{label:'21N1 VANILLA',color:'#f2cfb5',method:'option'}])
})
test('comparison supports original, other AI and a fixed historical week',()=>{
  const left={value:''}
  const compare=new Comparison(left,{value:'A'},(i,ai)=>[i,ai])
  assert.equal(compare.render(6),null)
  left.value='B'
  assert.deepEqual(compare.render(6),[6,'B'])
  left.value='week:1'
  assert.deepEqual(compare.render(6),[1,'A'])
})
test('repeated picks and unattributed colors do not become duplicates',()=>{
  const item=(name,color)=>({name,info:{color,method:'option'}})
  const a=item('a','#992233')
  assert.equal(closestPair([a,a,{name:'b',info:{color:'#992233'}}]),undefined)
  const pair=closestPair([a,a,item('b','#992234'),item('c','#ff6699')])
  assert.ok(pair.distance<1)
  assert.equal(pair.second.name,'b')
})
test('refresh avoids unknown products and keeps saved shades visible until completion',async()=>{
  let done,requests=0
  const finished=new Promise(r=>done=r)
  const library=new CosmeticLibrary(done,async()=>{
    requests++
    return Response.json({state:'ok',url:'https://example.org',shades:[{color:'#e9c0a2',method:'option'}]})
  })
  library.seed(saved,[])
  library.watch(['unknown',products.base,products.base])
  assert.equal(library.entry(products.base).state,'saved')
  await finished
  assert.equal(library.options(products.base).length,1)
  assert.equal(requests,1)
  library.close()
})
