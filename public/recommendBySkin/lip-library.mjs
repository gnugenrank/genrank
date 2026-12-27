// Cache by product, never by face, skin sample, AI or week.
export class CosmeticLibrary {
  endpoint='/recommendBySkin/colors'
  #entries=new Map()
  #saved=new Map()
  #supported
  #busy=0
  #queue=[]
  #closed=false
  #abort=new AbortController()
  constructor(notify,request=globalThis.fetch.bind(globalThis)){
    this.notify=notify
    this.request=request
  }
  seed(saved={},supported){
    if(supported)this.#supported=new Set([...supported,...Object.keys(saved)])
    for(const [name,item] of Object.entries(saved)){
      this.#saved.set(name,{...item,state:'saved',shades:item.shades.map(s=>({...s,url:item.url}))})
    }
  }
  entry(name){
    if(this.#supported&&!this.#supported.has(name))return {state:'unsupported',shades:[]}
    const result=this.#entries.get(name)
    if(result?.shades?.length||!this.#saved.has(name))return result
    const saved=this.#saved.get(name)
    return result?.state==='requestFailed'?{...saved,state:'stale'}:saved
  }
  options(name){return this.entry(name)?.shades??[]}
  watch(names){
    if(this.#closed)return
    const unique=[...new Set(names.filter(Boolean))]
    this.#queue=unique.filter(name=>(!this.#supported||this.#supported.has(name))&&!this.#entries.has(name))
    this.#drain()
  }
  retry(name){
    if(!name||this.entry(name)?.state==='loading')return
    this.#entries.delete(name)
    this.#queue.unshift(name)
    this.#drain()
    this.notify()
  }
  close(){
    this.#closed=true
    this.#abort.abort()
    this.#queue=[]
  }
  #drain(){
    while(this.#busy<2&&this.#queue.length){
      const name=this.#queue.shift()
      if(this.#entries.has(name))continue
      this.#entries.set(name,{state:'loading'})
      this.#busy++
      this.#read(name).finally(()=>{
        this.#busy--
        if(this.#closed)return
        this.#drain()
        this.notify()
      })
    }
  }
  async #read(name){
    try{
      const res=await this.request(this.endpoint+'?product='+encodeURIComponent(name),{signal:this.#abort.signal})
      if(!res.ok)throw Error('HTTP '+res.status)
      const data=await res.json()
      const shades=data.shades.filter(s=>/^#[0-9a-f]{6}$/i.test(s.color)).map(s=>({...s,url:data.url}))
      this.#entries.set(name,{...data,shades})
    }catch(error){
      if(this.#closed)return
      console.warn('제품 색상 조회 요청 실패',name,error)
      this.#entries.set(name,{state:'requestFailed',shades:[]})
    }
  }
}
export class LipLibrary extends CosmeticLibrary {
  endpoint='/recommendBySkin/lip'
}
