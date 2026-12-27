export type Product = {
  category?: 'eye'|'base'|'cheek'|'lip'
  name: string
  url: string
  title: RegExp
  hosts?: string[]
  variant?: RegExp
}

// A source identifies a product, never a shade. Ambiguous ranges (e.g. LAKA
// 905/906 without a line name) deliberately have no automatic match.
const products: Product[] = [
  {category:'base',name:'헤라 리플렉션 스킨 글로우 쿠션',url:'https://int.hera.com/products/reflection-skin-glow-cushion-foundation',title:/reflection skin glow cushion/i},
  {category:'base',name:'헤라 블랙 쿠션',url:'https://int.hera.com/products/black-cushion-foundation',title:/black cushion/i},
  {category:'base',name:'라네즈 네오 쿠션 더 글로우',url:'https://www.laneige.com/product/detail.html?product_no=40',title:/네오 쿠션 더 글로우/},
  {category:'base',name:'에스티 로더 – 더블웨어 스테이 인 플레이스 메이크업',url:'https://www.esteelauder.com/product/643/141225/product-catalog/makeup/face/foundation/double-wear/stay-in-place-longwear-matte-foundation',title:/double wear/i},
  {category:'eye',name:'에뛰드 컬픽스 마스카라',url:'https://int.etude.com/shop/category/eye/curl-fix-mascara-new-8g/',title:/curl fix mascara/i},
  {category:'eye',name:'헤라 리치 컬링 마스카라',url:'https://int.hera.com/products/rich-curling-mascara',title:/rich curling mascara/i},
  {category:'cheek',name:'에뛰드 러블리 쿠키 블러셔',url:'https://www.etude.com/shop/category/face/러블리-쿠키-블러셔-4g/',title:/러블리 쿠키 블러셔/},
  {category:'cheek',name:'헤라 블러쉬',url:'https://int.hera.com/products/hera-blush',title:/hera blush/i},
  {name:'토니모리 - 퍼펙트립스 쇼킹립',url:'https://tonymoly.us/products/perfect-lip-shocking-lips',
    title:/perfect lips shocking lip/i,hosts:['cdn.shopify.com']},
  {name:'에뛰드 픽싱 틴트',url:'https://www.etude.com/shop/category/lip/픽싱-틴트-4g/',
    title:/픽싱\s*틴트\s*4g/i,hosts:['191981945491ece1.kinxzone.com']},
  {name:'롬앤 블러 퍼지 틴트',url:'https://romand.co.kr/product/롬앤-블러-퍼지-틴트-오리지널/692/',
    title:/블러\s*퍼지\s*틴트/},
  {name:'에뛰드 디어달링 필오프 립스테인 틴트',url:'https://int.etude.com/shop/category/lip/dear-darling-peel-off-lip-stain-5g/',
    title:/dear darling peel off lip stain/i},
  {name:'오아드 립티크',url:'https://oiad.kr/product/detail.html?product_no=11',title:/립티크/},
  {name:'포렌코즈 타투 글래스 틴트',url:'https://forencos.com/product/타투-글래스-틴트/33/',title:/타투\s*글래스\s*틴트/},
  {name:'패션캣 트위스트 벨벳틴트',url:'https://passioncat.co.kr/product/패션캣-트위스트-벨벳틴트/34/',title:/트위스트\s*벨벳틴트/},
  {name:'브레이 씬 글로우 틴트 투엑스',url:'https://braye.co.kr/product/씬-글로우-틴트-10종/63',
    title:/씬.*틴트/,variant:/2x|투엑스/i},
]

export class ProductResolver {
  private normalize(name:string) {
    return name.normalize('NFKC').toLowerCase().replace(/[\s–—-]/g,'')
  }
  find(name:string) {
    return products.find(p=>this.normalize(p.name)===this.normalize(name))
  }
  imageURL(product:Product,path:string) {
    try {
      const page=new URL(product.url)
      const url=new URL(path,page)
      if(url.protocol!=='https:'||url.username||url.password||url.port)return
      if(![page.hostname,...(product.hosts??[])].includes(url.hostname))return
      if(!/\.(?:jpg|jpeg|webp|png)$/i.test(url.pathname))return
      return url.href
    } catch { return }
  }
}
