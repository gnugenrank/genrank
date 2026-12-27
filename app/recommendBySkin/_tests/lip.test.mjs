import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {ProductResolver} from '../_lip/sources.ts'
import {SwatchParser,PigmentSampler} from '../_lip/extract.ts'
import {LipService} from '../_lip/service.ts'
import {LipLibrary} from '../../../public/recommendBySkin/lip-library.mjs'
import {look} from '../../../public/recommendBySkin/palette.mjs'

const name='에뛰드 픽싱 틴트'
const resolver=new ProductResolver()
const product=resolver.find(name)
const page=body=>'<title>픽싱 틴트 4g</title><form class="variations_form">'+body+'</form>'+
  '<form class="variations_form"><div class="swatch" title="Snail" data-color="#da8300"></div></form>'
const parse=html=>new SwatchParser(resolver).read(html,product)
const swatch='<div class="wd-swatch" title="#01 Rose" style="background-color:rgb(197,45,71)"></div>'
test('only exact registered products and HTTPS swatch origins',()=>{
  assert.equal(resolver.find('에뛰드픽싱틴트'),product)
  assert.equal(resolver.find('에뛰드 픽싱 틴트 바'),undefined)
  for(const path of ['http://www.etude.com/img.png','https://www.etude.com.invalid/s.jpg','//localhost/s.png','file:///img.jpg','/p.svg'])
    assert.equal(resolver.imageURL(product,path),undefined)
})
test('scope by product title and first variation form, skip cross-sells',()=>{
  assert.deepEqual(parse(page(swatch)).shades,[{label:'#01 Rose',method:'option',color:'#c52d47'}])
  assert.throws(()=>parse(page(swatch).replace('픽싱 틴트','다른 제품')))
  assert.deepEqual(parse(page('')).shades,[])
})
test('ignore charts repeated across multiple shade names',()=>{
  const html=['Rose','Pink'].map(label=>'<div title="'+label+'" class="swatch" style="background-image:url(/a.jpg)"></div>').join('')
  assert.equal(parse(page(html)).images.length,0)
})
test('sample the pigment on either side of a bottle, reject white and tiny patches',async()=>{
  const chip=background=>sharp({create:{width:100,height:100,channels:3,background}})
  const bottle=await sharp({create:{width:24,height:100,channels:3,background:'#aa0033'}}).png().toBuffer()
  const sampler=new PigmentSampler()
  for(const background of ['#df2861','#ffffff']){
    const bytes=await chip(background).composite([{input:bottle}]).png().toBuffer()
    assert.equal(await sampler.extract(bytes,true),background==='#ffffff'?undefined:background)
  }
})
test('deduplicate in-flight requests and expire stale data',async()=>{
  let now=100,calls=0
  const service=new LipService({async bytes(){if(++calls>1)throw Error('offline');return Buffer.from(page(swatch))}},()=>now)
  const results=await Promise.all([service.get(name),service.get(name)])
  assert.equal(results[0].state,'ok')
  assert.equal(results[1].shades.length,1)
  assert.equal(calls,1)
  now+=86400001
  assert.equal((await service.get(name)).state,'stale')
  now+=7*86400000
  assert.equal((await service.get(name)).state,'offline')
  assert.equal((await service.get('unknown')).state,'unsupported')
  assert.equal(calls,3)
})
test('8-week client reuses a lookup and manual samples stay authoritative',async()=>{
  let calls=0,resolve
  const ready=new Promise(r=>resolve=r)
  const library=new LipLibrary(resolve,async url=>{
    calls++
    assert.equal(url,'/recommendBySkin/lip?product='+encodeURIComponent(name))
    return Response.json({state:'ok',url:product.url,shades:parse(page(swatch)).shades})
  })
  const preview=overrides=>look('#da9977',1,{lip:name},overrides,.8,library)
  library.watch(Array(8).fill(name))
  assert.equal(preview({}).alpha.lip,0)
  await ready
  library.watch([name])
  assert.equal(calls,1)
  assert.equal(preview({}).colors.lip,'#c52d47')
  assert.equal(preview({['lip:'+name]:{color:'#bb0055',sampled:true}}).colors.lip,'#bb0055')
  library.close()
})
