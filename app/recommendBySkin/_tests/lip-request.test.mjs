import test from 'node:test'
import assert from 'node:assert/strict'
import {LipLibrary} from '../../../public/recommendBySkin/lip-library.mjs'
import {look} from '../../../public/recommendBySkin/palette.mjs'

test('default browser fetch keeps its Window receiver and populates the renderer', async t=>{
  const original=globalThis.fetch
  t.after(()=>{globalThis.fetch=original})
  globalThis.fetch=function(){
    if(this!==globalThis)throw new TypeError('Illegal invocation')
    return Response.json({state:'ok',shades:[{color:'#b75c5f',method:'image',label:'05'}]})
  }
  const name='에뛰드 픽싱 틴트'
  let library
  await new Promise(done=>{
    library=new LipLibrary(done)
    library.watch([name])
  })
  assert.equal(library.entry(name).state,'ok')
  const preview=look('#d0a090',1,{lip:name},{},.8,library)
  assert.equal(preview.colors.lip,'#b75c5f')
  assert.ok(preview.alpha.lip>0)
  library.close()
})
