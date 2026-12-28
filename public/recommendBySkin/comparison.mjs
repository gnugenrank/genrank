import {lab} from './palette.mjs'

export function deltaE(a,b){
  const ref=lab(a)
  return Math.hypot(...lab(b).map((v,i)=>v-ref[i]))
}

// Count a repeated weekly pick once. Only compare shades with a known source.
export function closestPair(entries){
  const known=new Map()
  for(const entry of entries){
    if(entry.name&&(entry.info.method||entry.info.sampled))known.set(entry.name,entry)
  }
  const picks=[...known.values()]
  let best
  for(let i=0;i<picks.length;i++)for(const second of picks.slice(i+1)){
    const first=picks[i]
    const distance=deltaE(first.info.color,second.info.color)
    if(!best||distance<best.distance)best={first,second,distance}
  }
  return best
}

export class Comparison {
  constructor(left,right,makeup){
    this.left=left
    this.right=right
    this.makeup=makeup
  }
  selection(week){
    const value=this.left.value
    if(!value)return null
    if(value.startsWith('week:')){
      const index=Number(value.slice(5))
      return {ai:this.right.value,index}
    }
    return {ai:value,index:week}
  }
  render(week){
    const selected=this.selection(week)
    return selected?this.makeup(selected.index,selected.ai):null
  }
}
