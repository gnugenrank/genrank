import {CosmeticColorService} from '../_lip/service'
import snapshot from '../_lip/last-good.json'
import cosmetics from '../_lip/cosmetics.json'

export const runtime='nodejs'
const service=new CosmeticColorService()

export async function GET(request:Request){
  const name=new URL(request.url).searchParams.get('product')?.trim()
  if(!name||name.length>120)return Response.json({state:'invalid',shades:[]},{status:400})
  const data=await service.get(name)
  if(data.state==='offline'||data.state==='missing'){
    const saved=Object.values({...snapshot,...cosmetics}).find(item=>item.url===data.url)
    return Response.json(saved?{...saved,state:'stale'}:data,{headers:{'Cache-Control':'no-store'}})
  }
  const ttl=data.state==='ok'?86400:300
  return Response.json(data,{headers:{'Cache-Control':'public, max-age='+Math.min(ttl,3600)+', s-maxage='+ttl}})
}
