// Mean sRGB from the existing landing artwork. Never sample the closed mascara tube.
export const artwork={
  lip:{label:'한 겹 립스틱 심',color:'#8a242c',region:[320,182,19,32],src:'/landing/product-lip.webp'},
  base:{label:'한 겹 파운데이션',color:'#dfb797',region:[288,566,19,32],src:'/landing/product-base.webp'}
}

// Manufacturer/retailer links verify shade names only. HEX values are
// editorial approximations, never colorimetric measurements.
const catalog={
  '토니모리 - 퍼펙트립스 쇼킹립':[
    'https://tonymoly.com/products/perfect-lips-shocking-lip.do?i_sProductcd=TM20240605000149112',
    ['N01 루비쇼킹','#b51437']],
  '에뛰드 픽싱 틴트':[
    'https://int.etude.com/product/product-line/fixing-tint/?orderby=price-desc',
    ['03 멜로우 피치','#dc7764'],['05 미드나잇 모브','#ad5965'],['06 소프트 월넛','#a54e42'],
    ['07 크랜베리 플럼','#962849'],['08 더스티 베이지','#bd7969']],
  '롬앤 블러 퍼지 틴트':[
    'https://global.oliveyoung.com/product/detail?prdtNo=GA211012024',
    ['01 포멜로코','#db7053'],['04 래드우드','#963d32'],['06 모비쉬','#a95168']],
  '헤라 리플렉션 스킨 글로우 쿠션':[
    'https://int.hera.com/products/reflection-skin-glow-cushion-foundation',
    ['17N1','#f1d5bf'],['21N1 바닐라','#ebc7ab'],['23N1','#dcb191'],['25N1','#ca997a']],
  '에뛰드 컬픽스 마스카라':[
    'https://int.etude.com/shop/category/eye/curl-fix-mascara-new-8g/',
    ['01 블랙','#1d1919'],['02 브라운','#4c3128']]
}

export function options(name){
  const entry=catalog[name]
  if(!entry)return []
  return entry.slice(1).map(([label,color])=>({label,color,url:entry[0]}))
}
export function resolveColor(name,target,override,lab,key,library){
  if(override)return override
  const ref=lab(target)
  const distance=item=>Math.hypot(...lab(item.color).map((v,i)=>v-ref[i]))
  if(library){
    const best=[...library.options(name)].sort((a,b)=>distance(a)-distance(b))[0]
    return best?{...best,delta:distance(best)}:
      {label:'발색 미적용',unavailable:true,color:target}
  }
  return options(name).sort((a,b)=>distance(a)-distance(b))[0]??
    (name&&!/밤|립 에센스|바세린|립케어|립버터|립 트리트먼트/.test(name)&&artwork[key]||
    {color:target,label:'공통 예시'})
}
