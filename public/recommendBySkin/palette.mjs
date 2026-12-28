import {resolveColor} from './swatches.mjs'

export const rgb = hex => hex.slice(1).match(/../g).map(v => parseInt(v,16))
export const hex = values => '#' + values.map(v => Math.round(Math.min(255,Math.max(0,v))).toString(16).padStart(2,'0')).join('')
export const blend = (a,b,t) => hex(rgb(a).map((v,i)=>v*(1-t)+rgb(b)[i]*t))

// sRGB → CIE Lab, D65 white point.
export function lab(color) {
  const [r,g,b] = rgb(color).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  const [x,y,z] = [(.4124564*r+.3575761*g+.1804375*b)/.95047,
    .2126729*r+.7151522*g+.072175*b,(.0193339*r+.119192*g+.9503041*b)/1.08883]
    .map(v=>v>216/24389?Math.cbrt(v):v*841/108+4/29)
  return [116*y-16,500*(x-y),200*(y-z)]
}
export function groups(colors) {
  const result=[]
  for(const color of colors.map(lab)) {
    if(!result.some(ref=>Math.hypot(...ref.map((v,i)=>v-color[i]))<6)) result.push(color)
  }
  return result.length
}

// Compare only weeks with a real pick. Prefer the newest on equal distance.
export function closestWeek(skin,style,swatches){
  const [l,a,b]=lab(skin)
  const ideal=blend(skin,style===1?(b>a?'#bc4537':'#a54b60'):shades.lip[style],l>65?.46:.59)
  const ref=lab(ideal)
  let index=-1,best=Infinity
  swatches.forEach((color,i)=>{
    if(!color)return
    const distance=Math.hypot(...lab(color).map((v,j)=>v-ref[j]))
    if(distance<=best){index=i;best=distance}
  })
  return {index,ideal}
}

export const styles = ['내추럴','데일리','코랄','뮤트','포인트']
export const shades = {
  base:['#f5d8c1','#ebc2a5','#dca689','#be8565','#955d42','#653e30'],
  eye:['#342328','#563532','#744438','#633749','#2d1920'],
  cheek:['#dd947d','#d66d73','#f47a59','#ad606d','#d0445e'],
  lip:['#c57768','#c3435d','#e95336','#a54b60','#ac123c','#922358','#bc4537']
}

// These are studio looks, never manufacturer shade values.
export function look(skin, style, products, overrides, intensity, library) {
  const [light,a,b]=lab(skin)
  const warm=b>a
  const base=shades.base.reduce((best,c)=>Math.abs(lab(c)[0]-light)<Math.abs(lab(best)[0]-light)?c:best)
  const glossy=/글로|글래스|쥬시/.test(products.lip)
  const velvet=/벨벳|블러|퍼지|픽싱/.test(products.lip)
  const tint=style===1 ? (velvet?3:glossy?2:/쇼킹|타투/.test(products.lip)?4:1) : style
  const lip=blend(shades.lip[tint],warm?'#e85021':'#9b2167',light<50?.35:.2)
  const colors={base:blend(base,skin,.45),lip,cheek:shades.cheek[style],
    eye:shades.eye[/볼륨/.test(products.eye)?4:style]}
  const info={}
  for(const key of Object.keys(colors)){
    const target=key==='base'&&library?skin:key==='cheek'?blend(colors.cheek,lip,.32):colors[key]
    info[key]=resolveColor(products[key],target,overrides[key+':'+products[key]],lab,key,library)
    colors[key]=info[key].color
  }
  const power=intensity*(style===0?.6:1)
  const alpha={
    base:products.base?power*(/커버|매트/.test(products.base)?.54:.34):0,
    eye:products.eye?power:0, cheek:power*.42,
    lip:products.lip&&!info.lip.unavailable?power*(/립밤|밤|립 에센스|바세린/.test(products.lip)?.16:glossy?.56:velvet?.74:.67):0
  }
  for(const k in info)if(info[k].unavailable)alpha[k]=0
  const lashes=/볼륨|volume/i.test(products.eye)?'volume':/롱|long/i.test(products.eye)?'long':/컬|curl/i.test(products.eye)?'curl':'natural'
  return {colors,alpha,glossy,info,lashes,swatch:blend(skin,colors.lip,alpha.lip)}
}
