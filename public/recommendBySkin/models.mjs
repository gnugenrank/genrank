import {manual,samplePoints,canvas,sample} from './face.mjs'
import {rgb} from './palette.mjs'

// Traced on the 1254px previews, independent of the decoded image size.
export function geometry(model){
  const male=model==='male'
  const face=manual(male?[[.378,.412],[.634,.414],[.416,.705],[.614,.705]]:samplePoints)
  const lines=male?[
    [[389,531],[408,515],[428,505],[450,499],[473,498],[498,500],[519,510],[536,523],[549,542]],
    [[728,542],[741,524],[759,510],[777,504],[800,501],[822,503],[843,509],[862,520],[879,533]]
  ]:[
    [[390,519],[406,505],[426,493],[448,485],[471,481],[494,484],[515,494],[532,510],[545,536]],
    [[725,535],[738,510],[755,493],[775,484],[797,481],[820,484],[840,494],[856,504],[871,516]]
  ]
  face.eyes=lines.map(line=>line.map(pair=>pair.map(v=>v/1254)))
  return face
}

// Use the same lighting and texture on both sides of the comparison.
export function toneModel(photo,face,target){
  const original=sample(photo,face.spots)
  if(!original||target===original)return photo
  const delta=rgb(target).map((v,i)=>v-rgb(original)[i])
  const {width:w,height:h}=photo,out=canvas(w,h),ctx=out.getContext('2d')
  ctx.drawImage(photo,0,0)
  const pixels=ctx.getImageData(0,0,w,h), data=pixels.data
  const mask=canvas(w,h).getContext('2d')
  mask.filter='blur('+w*.012+'px)'
  mask.beginPath()
  function polygon(points){
    points.forEach(([x,y],i)=>i?mask.lineTo(x*w,y*h):mask.moveTo(x*w,y*h))
    mask.closePath()
  }
  polygon(face.outline)
  polygon(face.lip)
  for(const eye of face.eyes)polygon([...eye,...eye.slice().reverse().map(([x,y])=>[x,y+.04])])
  mask.fill('evenodd')
  const alpha=mask.getImageData(0,0,w,h).data
  for(let i=0;i<data.length;i+=4){
    const weight=alpha[i+3]/255*Math.min(1,Math.max(0,(data[i]-55)/80))
    for(let j=0;j<3;j++)data[i+j]+=delta[j]*weight
  }
  ctx.putImageData(pixels,0,0)
  return out
}
