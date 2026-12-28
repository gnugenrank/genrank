import {hex} from './palette.mjs'

export function canvas(w,h=w) {
  const c=document.createElement('canvas')
  c.width=w
  c.height=h
  return c
}
export const samplePoints=[[.378,.405],[.63,.405],[.397,.684],[.624,.681]]
// Manual fallback uses the eye axis and both corners of the mouth.
export function manual(points,aspect=1) {
  const [left,right,start,end]=points.map(([x,y])=>[x,y/aspect])
  const span=Math.hypot(left[0]-right[0],left[1]-right[1])
  const angle=Math.atan2(right[1]-left[1],right[0]-left[0])
  const project=(x,y)=>[(left[0]+right[0])/2+span*(x*Math.cos(angle)-y*Math.sin(angle)),
    (left[1]+right[1])/2+span*(x*Math.sin(angle)+y*Math.cos(angle))]
  const arc=(cx,cy,w,h)=>Array.from({length:40},(_,i)=>project(cx+w*Math.cos(i*Math.PI/20),cy+h*Math.sin(i*Math.PI/20)))
  const eye=x=>[[-.24,.04],[-.17,-.047],[-.09,-.08],[0,-.09],[.11,-.072],[.2,-.025],[.24,.06]].map(([u,v])=>project(x+u,v))
  const lip=[[0,0],[.19,-.025],[.39,-.06],[.5,-.04],[.61,-.06],[.81,-.025],[1,0],[.84,.14],[.68,.25],[.5,.29],[.32,.25],[.16,.14]]
    .map(([u,v])=>[start[0]+u*(end[0]-start[0])-v*(end[1]-start[1]),start[1]+u*(end[1]-start[1])+v*(end[0]-start[0])])
  const scaled=path=>path.map(([x,y])=>[x,y*aspect])
  return {outline:scaled(arc(0,.33,1.11,1.48)),eyes:[eye(-.5),eye(.5)].map(scaled),lip:scaled(lip),
    spots:scaled([project(-.68,.52),project(.68,.52),project(0,-.68),project(0,1.55)]),span}
}

export async function detector() {
  const root='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304'
  const {FaceLandmarker,FilesetResolver}=await import(root+'/vision_bundle.mjs')
  return FaceLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(root+'/wasm'),{
    baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'},
    runningMode:'IMAGE',numFaces:2
  })
}

export async function detect(image,existing) {
  const task=existing??await detector()
  try {
    const faces=task.detect(image).faceLandmarks
    if(faces.length>1) return 'multiple'
    if(!faces.length) return null
    const points=faces[0].map(p=>[p.x,p.y])
    const path=ids=>ids.map(i=>points[i])
    return {
      outline:path([10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]),
      eyes:[path([33,246,161,160,159,158,157,173,133]),path([362,398,384,385,386,387,388,466,263])],
      lip:path([61,185,40,39,37,0,267,269,270,409,291,375,321,405,314,17,84,181,91,146]),
      hole:path([78,81,13,311,308,402,14,178]),
      spots:path([205,425,151,175]),
      span:Math.hypot(points[33][0]-points[263][0],points[33][1]-points[263][1])*.65
    }
  } finally { if(!existing)task.close() }
}

export function sample(image,spots,fraction=.025,allowBright=false) {
  const ctx=image.getContext('2d')
  const channels=[[],[],[]]
  const size=Math.max(2,Math.round(image.width*fraction))
  for(const [x,y] of spots) {
    const {data}=ctx.getImageData(x*image.width-size/2,y*image.height-size/2,size,size)
    for(let i=0;i<data.length;i+=4) if(data[i+3] && (allowBright||Math.max(...data.slice(i,i+3))<252))
      channels.forEach((list,j)=>list.push(data[i+j]))
  }
  return channels[0].length?hex(channels.map(list=>list.sort((a,b)=>a-b)[Math.floor(list.length/2)])):null
}

export function paint(source,face,{colors,alpha,glossy,lashes},enabled) {
  const {width:w,height:h}=source
  const out=canvas(w,h), ctx=out.getContext('2d')
  ctx.drawImage(source,0,0)
  const unit=face.span*w
  function path(points,close=true) {
    points.forEach(([x,y],i)=>i?ctx.lineTo(x*w,y*h):ctx.moveTo(x*w,y*h))
    if(close) ctx.closePath()
  }
  function layer(key,opacity,blur,mode='source-over') {
    ctx.globalCompositeOperation=mode
    ctx.globalAlpha=enabled[key]?Math.min(1,alpha[key]*opacity):0
    ctx.filter=blur?'blur('+Math.max(.5,unit*blur)+'px)':'none'
    ctx.strokeStyle=ctx.fillStyle=colors[key]
    ctx.beginPath()
  }
  layer('base',1,.055)
  path(face.outline)
  for(const eye of face.eyes) path([...eye,...eye.slice().reverse().map(([x,y])=>[x,y+unit*.12/h])])
  path(face.lip)
  ctx.fill('evenodd')
  for(const [x,y] of face.spots.slice(0,2)) {
    layer('cheek',1,.14,'multiply')
    ctx.ellipse(x*w,y*h,.39*unit,.21*unit,0,0,Math.PI*2)
    ctx.fill()
  }
  // Each eye has its own scale. Only the upper lash line gets pigment.
  for(const eye of face.eyes) {
    const {line,thickness}=lashLine(eye,w,h)
    if(!thickness)continue
    layer('eye',.82,0,'multiply')
    path(line,false)
    ctx.lineWidth=thickness*(lashes==='volume'?1.4:1)
    ctx.lineCap='round'
    ctx.lineJoin='round'
    ctx.stroke()
    if(lashes==='natural'||!lashes||!enabled.eye||!alpha.eye)continue
    ctx.lineWidth=thickness*.32
    ctx.beginPath()
    for(let i=1;i<line.length;i++){
      const [x,y]=line[i-1], [u,v]=line[i]
      const angle=Math.atan2((v-y)*h,(u-x)*w)
      const len=thickness*(lashes==='long'?2.6:1.55)
      const direction=eye===face.eyes[0]?-1:1
      for(const t of [.25,.65]){
        const px=(x+t*(u-x))*w,py=(y+t*(v-y))*h
        ctx.moveTo(px,py)
        ctx.quadraticCurveTo(px+direction*thickness*.5,py-len*.45,px+len*(Math.sin(angle)*.4+direction*.28),py-len*Math.cos(angle))
      }
    }
    ctx.stroke()
  }
  for(const mode of ['multiply','source-over']) {
    layer('lip',mode==='multiply'?.85:.62,.009,mode)
    path(face.lip)
    if(face.hole) path(face.hole)
    ctx.fill('evenodd')
  }
  if(glossy) {
    layer('lip',.65,.012,'screen')
    const [x,y]=face.lip.reduce((a,b)=>a[1]>b[1]?a:b)
    ctx.fillStyle='white'
    ctx.ellipse(x*w,y*h-unit*.1,unit*.13,unit*.016,0,0,Math.PI*2)
    ctx.fill()
  }
  return out
}

export function lashLine(eye,w,h){
  const [x,y]=eye[0], [u,v]=eye.at(-1)
  return {line:eye.slice(1,-1),thickness:Math.hypot((x-u)*w,(y-v)*h)*.022}
}

// Manual entry: three points per upper lid, then both lip corners.
export function tracedFace(points,aspect){
  const middle=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2]
  const face=manual([middle(points[0],points[2]),middle(points[3],points[5]),points[6],points[7]],aspect)
  face.eyes=[0,3].map(i=>{
    const [a,m,b]=points.slice(i,i+3)
    const control=m.map((v,j)=>2*v-(a[j]+b[j])/2)
    return Array.from({length:9},(_,n)=>{
      const t=n/8
      return a.map((v,j)=>v*(1-t)**2+2*control[j]*t*(1-t)+b[j]*t*t)
    })
  })
  return face
}
