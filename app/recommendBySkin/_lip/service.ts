import {ProductResolver,type Product} from './sources'
import {SwatchParser,PigmentSampler,type Shade} from './extract'

export class StoreReader {
  async bytes(url:string,kind:'page'|'image',hops=0):Promise<Buffer>{
    const limit=kind==='page'?4_000_000:800_000
    const response=await fetch(url,{signal:AbortSignal.timeout(4500),redirect:'manual',cache:'no-store',
      headers:{Accept:kind==='page'?'text/html':'image/webp,image/png,image/jpeg'}})
    const location=response.headers.get('location')
    if(response.status>=300&&response.status<400&&location&&hops<2){
      await response.body?.cancel()
      const next=new URL(location,url)
      if(next.origin!==new URL(url).origin||next.username||next.password)throw Error('unexpected redirect')
      return this.bytes(next.href,kind,hops+1)
    }
    const mime=response.headers.get('content-type')??''
    if(!response.ok||!response.body||!(kind==='page'?mime.includes('text/html'):/^image\/(png|webp|jpeg)/i.test(mime))
      ||Number(response.headers.get('content-length'))>limit){
      await response.body?.cancel()
      throw Error('unavailable')
    }
    const reader=response.body.getReader()
    const chunks:Uint8Array[]=[]
    let size=0
    try{
      while(true){
        const {value,done}=await reader.read()
        if(done)break
        size+=value.byteLength
        if(size>limit)throw Error('too large')
        chunks.push(value)
      }
    }finally{await reader.cancel()}
    return Buffer.concat(chunks)
  }
}

type Result={state:'ok'|'missing'|'unsupported'|'offline'|'stale',url?:string,shades:Shade[],checked?:number}
type Entry={result:Result,expires:number}

export class CosmeticColorService {
  private resolver=new ProductResolver()
  private parser=new SwatchParser(this.resolver)
  private sampler=new PigmentSampler()
  private pending=new Map<string,Promise<Result>>()
  private cache=new Map<string,Entry>()
  constructor(private reader=new StoreReader(),private now=Date.now){}
  async get(name:string):Promise<Result>{
    const product=this.resolver.find(name)
    if(!product)return {state:'unsupported',shades:[]}
    const key=product.url
    const saved=this.cache.get(key)
    if(saved&&saved.expires>this.now())return saved.result
    const current=this.pending.get(key)
    if(current)return current
    const request=this.refresh(product).catch(():Result=>{
      const last=saved?.result
      if(last?.checked&&last.shades.length&&this.now()-last.checked<7*86400000)
        return {...last,state:'stale'}
      return {state:'offline',url:key,shades:[]}
    }).then(result=>{
      const seconds=result.state==='ok'?86400:result.state==='missing'?3600:result.state==='offline'?0:300
      this.cache.set(key,{result,expires:this.now()+seconds*1000})
      return result
    }).finally(()=>this.pending.delete(key))
    this.pending.set(key,request)
    return request
  }
  private async refresh(product:Product):Promise<Result>{
    const page=await this.reader.bytes(product.url,'page')
    const {shades,images}=this.parser.read(page.toString('utf8'),product)
    let failures=0
    if(!shades.length){
      const flanks=new URL(product.url).hostname==='tonymoly.us'
      for(let i=0;i<images.length;i+=3){
        const jobs=images.slice(i,i+3).map(async item=>{
          try{
          const color=await this.sampler.extract(await this.reader.bytes(item.image,'image'),flanks,product.category)
            return color?{...item,color,method:'image' as const}:null
          }catch{failures++;return null}
        })
        for(const shade of await Promise.all(jobs))if(shade)shades.push(shade)
      }
      if(failures&&!shades.length)throw Error('image unavailable')
    }
    return {state:shades.length?'ok':'missing',url:product.url,shades,checked:this.now()}
  }
}
export {CosmeticColorService as LipService}
