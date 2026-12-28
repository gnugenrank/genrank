import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'
import {geometry} from '../../../public/recommendBySkin/models.mjs'
import {lashLine,tracedFace} from '../../../public/recommendBySkin/face.mjs'
import {artwork,options} from '../../../public/recommendBySkin/swatches.mjs'
import {hex,look} from '../../../public/recommendBySkin/palette.mjs'

for(const name of ['male','female']){
  test(name+' lash line stays inside the measured upper eyelids',()=>{
    for(const eye of geometry(name).eyes){
      const {line,thickness}=lashLine(eye,1254,1254)
      assert.ok(thickness<4)
      assert.ok(line.every(([x,y])=>x>eye[0][0]&&x<eye.at(-1)[0]&&y>=.38&&y<.44))
      assert.deepEqual(line,eye.slice(1,-1))
    }
  })
}
test('manual lid curve passes through the actual lash midpoint',()=>{
  const points=[[.2,.4],[.29,.37],[.4,.41],[.55,.43],[.66,.39],[.76,.4],[.35,.71],[.61,.7]]
  const face=tracedFace(points,.75)
  face.eyes.forEach((eye,i)=>eye[4].forEach((v,j)=>assert.ok(Math.abs(v-points[i*3+1][j])<1e-8)))
})
test('image-derived colors reproduce the landing resources',async()=>{
  for(const {src,color,region:[left,top,width,height]} of Object.values(artwork)){
    const path=fileURLToPath(new URL('../../../public'+src,import.meta.url))
    const patch=await sharp(path).extract({left,top,width,height}).png().toBuffer()
    const {channels}=await sharp(patch).stats()
    assert.equal(hex(channels.slice(0,3).map(c=>c.mean)),color)
  }
})
test('swatch sample overrides only the selected product',()=>{
  const lip='에뛰드 픽싱 틴트'
  const saved={['lip:'+lip]:{color:'#ec1221',sampled:true}}
  const result=name=>look('#d5a489',1,{lip:name},saved,.8)
  assert.equal(result(lip).colors.lip,'#ec1221')
  assert.equal(result('알 수 없는 틴트').colors.lip,artwork.lip.color)
  assert.ok(options('롬앤 블러 퍼지 틴트').some(x=>x.color===result('롬앤 블러 퍼지 틴트').colors.lip))
})
