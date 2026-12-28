import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lab,groups,look,styles,hex,rgb,closestWeek} from '../../../public/recommendBySkin/palette.mjs'
import {manual,samplePoints,sample} from '../../../public/recommendBySkin/face.mjs'

const history=JSON.parse(readFileSync(new URL('../../../data/followed.json',import.meta.url),'utf8'))
test('skin match skips missing weeks and breaks ties by recency',()=>{
  const {ideal,index}=closestWeek('#ab7688',1,[null])
  assert.equal(index,-1)
  assert.equal(closestWeek('#ab7688',1,[ideal,null,ideal,'#ffffff']).index,2)
})
test('D65 white, black and duplicate colors',()=>{
  assert.ok(Math.abs(lab('#ffffff')[0]-100)<.001)
  assert.equal(lab('#000000')[0],0)
  assert.equal(groups(['#ab2154','#ab2154','#ffffff']),2)
  assert.equal(hex(rgb('#ca70b1')),'#ca70b1')
})
test('skin sampling rejects highlights and extreme shadow outliers',()=>{
  const data=[255,255,255,255,0,0,0,255,201,170,155,255,201,170,155,255]
  const image={width:400,height:400,getContext:()=>({getImageData:()=>({data})})}
  assert.equal(sample(image,[[.5,.5]]),'#c9aa9b')
})
test('manual points preserve lip corners in portrait and landscape',()=>{
  for(const ratio of [.6,1,1.6]){
    const face=manual(samplePoints,ratio)
    assert.ok(Math.abs(face.lip[0][1]-samplePoints[2][1])<1e-6)
    assert.equal(face.eyes.length,2)
    assert.equal(face.spots.length,4)
  }
})
test('no tint on missing weeks or zero intensity',()=>{
  assert.equal(look('#eccbaa',1,{}, {},1).alpha.lip,0)
  assert.equal(look('#eccbaa',1,{lip:'틴트'}, {},0).swatch,'#eccbaa')
})
test('different skin and overrides produce different looks',()=>{
  const products={lip:'에뛰드 픽싱 틴트'}
  const a=look('#eca17f',1,products,{},.75)
  const b=look('#ad7888',1,products,{},.75)
  assert.notEqual(a.colors.lip,b.colors.lip)
  assert.equal(look('#ad7888',1,products,{'lip:에뛰드 픽싱 틴트':{color:'#aabbcc',sampled:true}},.75).colors.lip,'#aabbcc')
})
test('all recorded makeup runs generate consistent palettes for repeat products',()=>{
  const runs=history.runs.filter(r=>/^beauty-(lip|eye-makeup|base-makeup)-/.test(r.slug))
  assert.ok(runs.length>0)
  for(const r of runs){
    const k=r.slug.split('-')[1]
    assert.equal(r.first.length,history.weeks.length)
    styles.forEach((_,style)=>{
      const seen=new Map()
      for(const [name] of r.first){
        const p=look('#d9a487',style,{[k]:name},{},.85)
        if(!name)assert.equal(p.alpha[k],0)
        if(seen.has(name))assert.deepEqual(p,seen.get(name))
        seen.set(name,p)
      }
    })
  }
})
