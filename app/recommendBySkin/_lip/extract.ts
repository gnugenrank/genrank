import sharp from 'sharp'
import {ProductResolver,type Product} from './sources'

// Next bundles this parser. Keep the dependency isolated behind this small interface.
type Element = {
  text: string
  parentNode?: Element
  getAttribute(name:string):string|undefined
  querySelectorAll(selector:string):Element[]
}
const {parse}: {parse(html:string):Element}=require('next/dist/compiled/node-html-parser')

export type Shade={label:string;color:string;method:'option'|'image';image?:string}
type Candidate={label:string;image:string}

const accept={
  lip:(r:number,g:number,b:number)=>r>=60 && r-g>=22 && r-b>=4 && Math.max(g,b)<224,
  base:(r:number,g:number,b:number)=>r>65&&r-g>=6&&r-g<88&&g>=b&&g-b<70&&b>22,
  cheek:(r:number,g:number,b:number)=>r>90&&r-g>12&&r>b&&Math.abs(g-b)<90,
  eye:(r:number,g:number,b:number)=>Math.max(r,g,b)<135&&Math.max(r,g,b)-Math.min(r,g,b)<76
}
function colorValue(raw:string,category:Product['category']='lip'){
  const value=raw.trim()
  const hex=/^#?([0-9a-f]{6})$/i.exec(value)
  const rgb=/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(value)
  const channels=hex?hex[1].match(/../g)!.map(v=>parseInt(v,16)):rgb?.slice(1).map(Number)
  if(!channels||channels.some(c=>c>255)||!accept[category](channels[0],channels[1],channels[2]))return
  return '#'+channels.map(c=>c.toString(16).padStart(2,'0')).join('')
}

export class SwatchParser {
  constructor(private resolver:ProductResolver){}
  read(html:string,product:Product){
    const doc=parse(html)
    const titles=doc.querySelectorAll('title,h1,meta[property="og:title"]').map(el=>el.getAttribute('content')||el.text)
    if(!titles.some(t=>product.title.test(t.replace(/\s+/g,' '))))throw Error('product mismatch')
    const shades=new Map<string,Shade>()
    const images=new Map<string,Candidate>()
    const selector='[data-swatch],[data-color],[data-hex],[data-color-code],.swatch,.swatch-element,.variable-item,.ec-product-button li,.wd-swatch,.color-swatch,[class*="swatch"],[class*="color-option"],[data-value],option'
    const domain=new URL(product.url).hostname
    if(domain==='int.hera.com'){
      for(const chip of doc.querySelectorAll('li[data-color-code]')){
        const label=[chip.getAttribute('data-color-code'),chip.getAttribute('data-kor-name')].filter(Boolean).join(' ')
        const style=chip.querySelectorAll('.chipcell')[0]?.getAttribute('style')??''
        const color=colorValue(style.split('background-color:')[1]?.split(';')[0]??'',product.category)
        if(label&&color)shades.set(label,{label,color,method:'option'})
      }
    }
    if(domain==='www.esteelauder.com'){
      for(const el of doc.querySelectorAll('[data-model-swatch-image]')){
        const label=el.querySelectorAll('img')[0]?.getAttribute('alt')?.replace(/ Texture$/i,'')
        const image=this.resolver.imageURL(product,el.getAttribute('data-model-swatch-image')??'')
        if(image&&label&&/^\d[NCW]\d/i.test(label)&&image.includes('/textures/'))images.set(label,{label,image})
      }
    }
    const scope=domain.endsWith('.etude.com')?'form.variations_form':
      domain==='tonymoly.us'?'fieldset.product__variant-options':
      '.xans-product-option'
    const root=doc.querySelectorAll(scope)[0]
    for(const el of root?.querySelectorAll(selector).slice(0,400)??[]){
      const nodes=[el,...el.querySelectorAll('[style],[data-color],[data-hex],img,label').slice(0,5)]
      const attr=(key:string)=>nodes.map(n=>n.getAttribute(key)).find(Boolean)
      const label=(attr('data-shade')||attr('data-title')||attr('data-tooltip')||attr('aria-label')||
        attr('title')||attr('data-option-name')||attr('alt')||el.text.trim()||attr('data-value')||'').replace(/\s+/g,' ').trim()
      if(!label||label.length>65||!/[a-z가-힣]/i.test(label)||/^(?:색상|color|shade|default title|선택)$/i.test(label))continue
      if(product.variant&&!product.variant.test(label))continue
      if(product.title.test(label)&&!/\d/.test(label))continue
      const style=nodes.map(n=>n.getAttribute('style')).join(';')
      const inline=/(?:^|;)\s*(?:background(?:-color)?|--(?:swatch|color-swatch)(?:-background|-color)?)\s*:\s*([^;!]+)/i.exec(style)?.[1]
      const color=[attr('data-hex'),attr('data-color-code'),attr('data-color'),attr('data-swatch'),inline]
        .map(v=>v&&colorValue(v,product.category)).find(Boolean)
      if(color){
        shades.set(label,{label,color,method:'option'})
        continue
      }
      const src=attr('data-swatch-image')||/url\(['"]?([^'")]+)['"]?\)/i.exec(style)?.[1]||attr('data-src')||attr('src')
      const laneige=domain==='www.laneige.com'&&/^\d+[CNW] /.test(label)&&src?.includes('NEO CUSHION THE GLOW/prod-img')
      if(!src||(!laneige&&!/swatch|color-chip|색상칩/i.test([el.getAttribute('class'),src,attr('data-swatch-image')?'swatch':''].join(' '))))continue
      const image=this.resolver.imageURL(product,src.replaceAll('&amp;','&'))
      if(image)images.set(label,{label,image})
    }
    // This storefront names its shade thumbnails even when alt text is generic.
    // Subject these to the same solid-patch check; never average a packshot.
    if(domain==='tonymoly.us'){
      for(const [label,entry] of images){
        if(!/shocking/i.test(label)||!entry.image.includes('_Shocking.png'))images.delete(label)
      }
    }
    // Discard ambiguous reused images (e.g. one chart shared by every option).
    const candidates=[...images.values()].filter(i=>!shades.has(i.label)&&
      [...images.values()].filter(other=>other.image===i.image).length===1)
    const picks=candidates.length<=10?candidates:Array.from({length:10},(_,i)=>candidates[Math.round(i*(candidates.length-1)/9)])
    return {shades:[...shades.values()].slice(0,40),images:picks}
  }
}

export class PigmentSampler {
  async extract(bytes:Buffer,flanks=false,category:Product['category']='lip'){
    const img=sharp(bytes,{limitInputPixels:4_000_000})
    const {width,height,format}=await img.metadata()
    if(!['png','jpeg','webp'].includes(format)||!width||!height||width/height<.65||width/height>1.6)return
    const pixels=await img.resize(40,40,{fit:'fill'}).toColourspace('srgb').ensureAlpha().raw().toBuffer()
    const sample:number[][]=[]
    // TonyMoly places the container down the middle of a pigment stroke.
    // For ordinary shade chips retain the center, excluding edges and alpha.
    let area=0
    for(let y=5;y<35;y++)for(let x=5;x<35;x++){
      if(flanks&&(x>=15&&x<25||y<12||y>=28))continue
      area++
      const i=4*(y*40+x)
      const [r,g,b,a]=pixels.subarray(i,i+4)
      if(a>220&&accept[category](r,g,b))sample.push([r,g,b])
    }
    if(sample.length<area*.48)return
    // Densest neighborhood, then median of just that mode. At most 45 seeds.
    let cluster:number[][]=[]
    for(let i=0;i<sample.length;i+=Math.ceil(sample.length/45)){
      const neighbors=sample.filter(p=>p.every((v,j)=>Math.abs(v-sample[i][j])<=24))
      if(neighbors.length>cluster.length)cluster=neighbors
    }
    if(cluster.length<area*.21||cluster.length<sample.length*.32)return
    const median=[0,1,2].map(j=>cluster.map(p=>p[j]).sort((a,b)=>a-b)[Math.floor(cluster.length/2)])
    return colorValue(median.map(c=>c.toString(16).padStart(2,'0')).join(''),category)
  }
}
