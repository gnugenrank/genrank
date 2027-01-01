import {view} from './view.mjs'
import {CosmeticLibrary} from './lip-library.mjs'
import {Comparison,closestPair,closestShadePair,deltaE} from './comparison.mjs'
import {geometry,toneModel} from './models.mjs'
import {tracedFace, sample, detect, detector, canvas, paint} from './face.mjs'
import {artwork} from './swatches.mjs'
import {styles,look,rgb,lab,groups,blend,closestWeek} from './palette.mjs'

const names={lip:'립',base:'베이스',eye:'아이',cheek:'볼'}
const keys=Object.keys(names)
function button(text,action){
  const b=document.createElement('button')
  b.textContent=text
  b.onclick=action
  return b
}
function init(root) {
  const {runs,weeks,saved,supported}=JSON.parse(root.dataset.history)
  root.innerHTML=view
  const find=q=>root.querySelector(q)
  const input=name=>find('[name="'+name+'"]')
  const row=name=>find('[data-'+name+']')
  const say=(name,text)=>find('[data-text="'+name+'"]').textContent=text
  const on=(name,fn)=>find('[data-action="'+name+'"]').onclick=fn
  const status=text=>find('[role=status]').textContent=text
  const screen=find('canvas')
  const model=input('model'), skin=input('skin'), power=input('power')
  const product=input('product')
  product.onchange=()=>{stop();week=Number(product.value);update()}
  if(!runs.length||!weeks.length){status('아직 추천 기록이 없어요.');return}
  let source,face,result,week=weeks.length-1,style=1,active='lip',timer,version=0,points=null,picking=false
  let overrides={},sampleImage,modelName='female',usingModel=false,personalTone
  const samples={}
  const enabled={base:true,lip:true,eye:true,cheek:true}
  const slugs={}
  const controls={}
  for(const ai of new Set(runs.map(r=>r.ai))) model.add(new Option(ai))
  if([...model.options].some(o=>o.value==='GPT-6 Luna')) model.value='GPT-6 Luna'
  const left=input('left'),right=input('right'),cheek=input('cheek')
  for(const option of model.options){
    left.add(new Option(option.value,option.value))
    right.add(new Option(option.value,option.value))
  }
  weeks.forEach((date,i)=>left.add(new Option(date.slice(5)+' 주 · 같은 AI','week:'+i)))
  right.value=model.value
  const run=(k,ai=model.value)=>runs.find(r=>r.slug===slugs[k]&&r.ai===ai)
  const productsAt=(i,ai=model.value)=>Object.fromEntries(keys.map(k=>[k,k==='cheek'?cheek.value:run(k,ai)?.first[i]?.[0]||'']))
  const library=new CosmeticLibrary(update)
  library.seed(saved,supported)
  on('retryLip',()=>library.retry(productsAt(week)[active]))
  const palette=(i,ai=model.value)=>look(skin.value,style,productsAt(i,ai),overrides,+power.value/100,library)
  const render=(i,ai)=>paint(source,face,palette(i,ai),enabled)
  const comparison=new Comparison(left,right,render)
  let other=null
  const photo=find('[data-box]')
  const badges=photo.querySelectorAll('span')
  function lipSwatch(side,name,shade){
    const item=document.createElement('div')
    const color=document.createElement('span')
    const text=document.createElement('div')
    const title=document.createElement('strong')
    const detail=document.createElement('small')
    color.setAttribute('aria-hidden','true')
    color.style.backgroundColor=shade?.color??'transparent'
    title.textContent=name||'립 추천 없음'
    detail.textContent=side+' · '+(shade?.label??'미적용')
    text.append(title,detail)
    item.append(color,text)
    return item
  }
  function compareMode(){
    stop()
    if(left.value===model.value)left.value=''
    input('split').value=50
    update()
  }
  left.onchange=compareMode
  right.onchange=()=>{model.value=right.value;compareMode()}
  cheek.onchange=()=>{active='cheek';update()}
  on('versus',()=>{
    const others=Array.from(model.options).map(o=>o.value).filter(ai=>ai!==model.value)
    const coverage=ai=>keys.filter(k=>!palette(week,ai).info[k].unavailable&&
      productsAt(week,ai)[k]!==productsAt(week)[k]).length
    left.value=left.value?'':others.sort((a,b)=>coverage(b)-coverage(a))[0]??''
    compareMode()
  })
  function describeComparison(selection,products,info){
    const lipComparison=row('lip-comparison')
    lipComparison.hidden=!selection||!enabled.lip
    lipComparison.replaceChildren()
    const box=row('versus')
    box.hidden=!selection
    box.replaceChildren()
    badges[0].textContent=selection?(selection.ai===model.value?weeks[selection.index].slice(5):selection.ai):'원본'
    badges[1].textContent=selection&&selection.ai===model.value?weeks[week].slice(5):model.value
    find('[data-action=versus]').textContent=selection?'원본 보기':'AI 대결'
    if(!selection)return
    const a=productsAt(selection.index,selection.ai),b=palette(selection.index,selection.ai).info
    if(enabled.lip)lipComparison.append(
      lipSwatch('왼쪽',a.lip,b.lip.unavailable?null:b.lip),
      lipSwatch('오른쪽',products.lip,info.lip.unavailable?null:info.lip)
    )
    const unavailable=keys.filter(k=>enabled[k]&&(info[k].unavailable||b[k].unavailable))
    if(unavailable.length){
      const note=document.createElement('small')
      note.textContent=unavailable.map(k=>names[k]).join(' · ')+' 중 자료가 없는 쪽은 해당 부위에 색을 입히지 않았어요.'
      box.append(note)
    }
    for(const k of keys){
      const item=document.createElement('div')
      const title=document.createElement('strong')
      title.textContent=names[k]
      const side=(p,s,ai)=>{
        const el=document.createElement('a')
        const url=s.url||run(k,ai)?.url
        if(url){el.href=url;el.target='_blank';el.rel='noreferrer'}
        const dot=document.createElement('i')
        dot.style.background=enabled[k]&&!s.unavailable?s.color:'var(--line)'
        el.append(dot,p||'기록 없음',document.createElement('br'),!enabled[k]?'꺼짐':s.label)
        return el
      }
      item.append(side(a[k],b[k],selection.ai),title,side(products[k],info[k],model.value))
      box.append(item)
    }
  }
  const lipCaption=i=>{
    const name=productsAt(i).lip
    return name?name+' · '+(enabled.lip?palette(i).info.lip.label:'꺼짐'):'립 기록 없음'
  }
  function stop(){
    clearInterval(timer)
    timer=null
    find('[data-action=play]').textContent='▶ 재생'
  }
  function draw(){
    if(!source)return
    const {width:w,height:h}=source
    const ctx=screen.getContext('2d')
    const split=Number(input('split').value)
    const x=w*split/100
    photo.style.setProperty('--split',split+'%')
    photo.toggleAttribute('data-splitting',Boolean(result&&!points&&!picking&&split>5&&split<95))
    ctx.drawImage(!points&&!picking&&other&&result?other:source,0,0)
    if(points||picking){
      ctx.fillStyle='#b3324f'
      ctx.strokeStyle='white'
      ctx.lineWidth=3
      for(const [u,v] of points??[]){
        ctx.beginPath()
        ctx.arc(u*w,v*h,w*.012,0,Math.PI*2)
        ctx.fill()
        ctx.stroke()
      }
    }else if(result){
      ctx.save()
      ctx.beginPath()
      ctx.rect(x,0,w-x,h)
      ctx.clip()
      ctx.drawImage(result,0,0)
      ctx.restore()
      ctx.fillStyle='white'
      ctx.fillRect(x,0,w*.003,h)
    }
  }
  function update(){
    if(!source||!face)return
    const selection=comparison.selection(week)
    library.watch([...Object.values(productsAt(week)),...(selection?Object.values(productsAt(selection.index,selection.ai)):[]),
      ...weeks.flatMap((_,i)=>Object.values(productsAt(i)))])
    const products=productsAt(week), {colors,alpha,info}=palette(week)
    const record=library.entry(products[active])
    const states={saved:'저장한 색상으로 미리보기',loading:'색상을 찾고 있어요.',offline:'판매처에 연결하지 못했어요.',
      requestFailed:'조회 서버에 연결할 수 없어요.',
      missing:'제품 페이지에서 호수별 발색을 구분하지 못했어요.',unsupported:'연결된 발색 자료가 없는 제품이에요.',
      stale:'저장 발색 · '+new Date(record?.checked).toLocaleDateString('ko-KR'),ok:'제품 페이지에서 읽은 '+(record?.shades?.length??0)+'색'}
    const note=info[active].unavailable?' · 미적용':info[active].sampled?' · 직접 추출':
      info[active].method?' · '+info[active].label+' (예상 발색)':' · 예시 색'
    say('lipState',names[active]+' · '+(products[active]?(states[record?.state]??states.loading)+note:'이번 주 추천이 없어요.'))
    find('[data-action=retryLip]').hidden=!['offline','requestFailed','stale'].includes(record?.state)
    result=render(week)
    other=comparison.render(week)
    describeComparison(selection,products,info)
    draw()
    const base=info.base
    say('baseMatch',base.unavailable?'베이스 호수를 확인할 수 없어 피부에 적용하지 않았어요.':
      '베이스 '+base.label+
      (overrides['base:'+products.base]?' · 직접 선택':' · 확인한 호수 중 가장 가까운 색'))
    const similar=find('[data-action=similar]')
    const pair=active==='cheek'||!enabled[active]?null:closestPair(weeks.map((_,i)=>({i,name:productsAt(i)[active],info:palette(i).info[active]})))
    similar.hidden=!pair
    say('duplicate','')
    const numbers=[skin.value.toUpperCase()+', RGB '+rgb(skin.value).join(' / ')]
    if(!base.unavailable)numbers.push('피부와 베이스의 색 차이 ΔE76 '+deltaE(skin.value,base.color).toFixed(1))
    if(pair){
      const {first,second,distance}=pair
      similar.textContent='색이 가장 비슷한 '+names[active]+' 두 제품 좌우 비교'
      numbers.push('두 '+names[active]+'의 색 차이 ΔE76 '+distance.toFixed(1))
      say('duplicate',first.name+' / '+second.name+' · '+(distance<6?'선택된 색이 비슷해요. 구매 전 비교해 보세요.':'두 색은 눈에 띄게 달라요.')+' 화면 색상 기준으로 제형과 지속력은 비교하지 않아요.')
      similar.onclick=()=>{week=second.i;left.value='week:'+first.i;compareMode()}
    }
    const [l,a,b]=lab(skin.value)
    say('numbers',numbers.join(' · ')+'. ΔE76은 숫자가 작을수록 비슷한 색이고, 6보다 작으면 비슷하다고 봐요.')
    say('rgb',(l<45?'어두운':l>70?'밝은':'중간')+' 밝기 · '+(b>a?'노란빛':'붉은빛'))
    find('output').textContent=power.value+'%'
    say('week',weeks[week].slice(5).replace('-','.')+' 주의 추천')
    for(const [key,index] of [['styles',style],['weeks',week]]) {
      Array.from(row(key).children).forEach((el,i)=>el.setAttribute('aria-pressed',String(index===i)))
    }
    const lipWeeks=weeks.map((_,i)=>i).filter(i=>productsAt(i).lip)
    const canMatch=i=>{
      const item=palette(i).info.lip
      return productsAt(i).lip&&(item.sampled||item.method)
    }
    const count=new Set(lipWeeks.map(i=>productsAt(i).lip)).size
    const match=find('[data-action=match]')
    const {index,ideal}=closestWeek(skin.value,style,weeks.map((_,i)=>canMatch(i)?palette(i).swatch:null))
    match.disabled=index<0||!+power.value
    match.textContent=match.disabled?'립 발색표에서 색을 찍거나 농도를 확인하세요':weeks[index].slice(5)+' 주 · '+productsAt(index).lip+' 입어 보기'
    say('match',match.disabled?'':'내 피부와 스타일로 정한 목표색 '+ideal+'에 예상 색이 가장 가까운 립이에요. 같은 거리면 최근 주를 골라요.')
    match.onclick=()=>{stop();week=index;active='lip';enabled.lip=controls.lip.check.checked=true;update()}
    say('summary',count?'립 추천 '+lipWeeks.length+'주 · 제품 '+count+'개 · 비교 가능 '+lipWeeks.filter(canMatch).length+'주 · 예상 색 '+groups(lipWeeks.filter(canMatch).map(i=>palette(i).swatch))+'가지':'이 AI의 립 추천 기록이 없어요.')
    for(const k of keys){
      const {btn,link,check}=controls[k]
      btn.lastChild.textContent=products[k]?products[k]+' · '+(enabled[k]?info[k].label:'꺼짐'):'이번 주 기록 없음'
      btn.setAttribute('aria-pressed',String(k===active))
      btn.style.setProperty('--shade',products[k]&&!info[k].unavailable?colors[k]:'transparent')
      check.disabled=!products[k]
      if(link){
        link.textContent='GenRank ↗  '+(run(k)?.first[week]?.join(' · ')||'추천 기록 없음')
        link.href=runs.find(r=>r.slug===slugs[k]).url
      }
    }
    const id=active+':'+products[active]
    product.hidden=active==='cheek'
    const choices=new Map()
    weeks.forEach((date,i)=>{
      const name=productsAt(i)[active]
      if(name)choices.set(name,i)
    })
    product.replaceChildren(new Option(names[active]+' 제품 선택 · 추천 주로 이동',''))
    product.options[0].disabled=true
    for(const [name,i] of choices)product.add(new Option(name+' · '+weeks[i].slice(5),String(i)))
    const available=library.options(products[active])
    row('chips').hidden=!available.length
    row('chips').replaceChildren(...available.map(item=>{
      const {color,label}=item
      const chip=button('',()=>{overrides[id]=item;update()})
      chip.title=label
      chip.style.setProperty('--shade',color)
      chip.setAttribute('aria-label',names[active]+' '+label+' '+color)
      chip.setAttribute('aria-pressed',String(colors[active]===color))
      chip.disabled=!products[active]
      return chip
    }),button('자동',()=>{delete overrides[id];update()}))
    const current=info[active]
    const asset=find('[data-action=asset]')
    asset.hidden=!artwork[active]||!products[active]
    asset.onclick=()=>{overrides[id]=artwork[active];update()}
    find('[data-action=swatch]').disabled=!products[active]
    say('detail',current.unavailable?'발색표에서 직접 색을 찍을 수 있어요.':products[active]?names[active]+' · '+current.label+' · '+current.color.toUpperCase()+
      (current.method==='image'?' · 호수별 이미지에서 추출':current.method==='option'?' · 상품 옵션 색상':current.url?' · 호수별 참고색 (실측 아님)':current.sampled?' · 발색 사진에서 추출':current.src?' · 공통 이미지 추출색 (개별 제품 발색 아님)':' · 제품 색상 자료 없음'):'기록이 없어 이 부위는 적용하지 않아요.')
    const chipSource=row('chip-source')
    chipSource.hidden=!current.image
    if(current.image)chipSource.href=current.image
    const sourceLink=row('source')
    const url=current.url||current.src||record?.url
    sourceLink.hidden=!url
    if(url){
      sourceLink.href=url
      sourceLink.textContent=current.src?'색을 추출한 원본 보기 ↗':'제품 호수 확인하기 ↗'
    }
    row('tones').parentElement.hidden=info.lip.unavailable||!enabled.lip
    row('tones').replaceChildren(...['#edc8b1',skin.value,'#88533d'].map((tone,i)=>{
      const el=document.createElement('span')
      el.style.background=tone
      el.style.setProperty('--shade',blend(tone,colors.lip,alpha.lip))
      const [r,g,b]=rgb(tone)
      el.style.color=r*0.299+g*0.587+b*0.114>130?'#161616':'#ffffff'
      el.textContent=['밝은 피부','내 피부','어두운 피부'][i]
      return el
    }))
  }
  styles.forEach((label,i)=>row('styles').append(button(label,()=>{style=i;update()})))
  weeks.forEach((date,i)=>{
    const b=button(String(i+1),()=>{stop();week=i;update()})
    b.title=date
    b.setAttribute('aria-label',date+' 주')
    row('weeks').append(b)
  })
  for(const k of keys){
    const check=document.createElement('input')
    check.type='checkbox'
    check.checked=true
    check.setAttribute('aria-label',names[k]+' 적용')
    check.onchange=()=>{enabled[k]=check.checked;update()}
    const btn=button('',()=>{active=k;update()})
    const img=new Image()
    img.src='/landing/product-'+(k==='cheek'?'base':k)+'.webp'
    img.alt=''
    const title=document.createElement('strong')
    title.textContent=names[k]
    btn.append(img,title,document.createElement('span'))
    const item=document.createElement('div')
    item.append(check,btn)
    row('products').append(item)
    controls[k]={btn,check}
    if(k==='cheek')continue
    const select=document.createElement('select')
    select.setAttribute('aria-label',names[k]+' 추천 질문')
    const options=new Map(runs.filter(r=>r.slug.startsWith('beauty-'+k+'-')).map(r=>[r.slug,r.question]))
    for(const [slug,q] of options)select.add(new Option(q,slug))
    if(k==='lip'&&options.has('beauty-lip-best-general'))select.value='beauty-lip-best-general'
    slugs[k]=select.value
    select.onchange=()=>{slugs[k]=select.value;active=k;update()}
    const link=document.createElement('a')
    link.target='_blank'
    link.rel='noreferrer'
    controls[k].link=link
    controls[k].select=select
    row('evidence').append(select,link)
  }
  model.onchange=()=>{right.value=model.value;compareMode()}
  power.oninput=update
  skin.onchange=()=>{
    personalTone=skin.value
    if(usingModel)source=toneModel(sampleImage,face,personalTone)
    update()
  }
  input('split').oninput=draw
  on('play',()=>{
    if(timer)return stop()
    week=0
    update()
    find('[data-action=play]').textContent='Ⅱ 정지'
    timer=setInterval(()=>{week++;update();if(week>=weeks.length-1)stop()},1500)
    if(weeks.length===1)stop()
  })

  function install(photo,geometry,message){
    usingModel=false
    source=photo
    face=geometry
    points=null
    picking=false
    result=null
    screen.width=source.width
    screen.height=source.height
    if(face) {
      const tone=sample(source,face.spots)
      if(tone)skin.value=tone
      if(!tone||lab(skin.value)[0]<20)message='조명을 확인하거나 피부색을 직접 찍어 주세요.'
      update()
    } else draw()
    status(message)
  }
  const prompts=['왼쪽 눈의 왼쪽 끝','왼쪽 윗속눈썹 중앙','왼쪽 눈의 오른쪽 끝',
    '오른쪽 눈의 왼쪽 끝','오른쪽 윗속눈썹 중앙','오른쪽 눈의 오른쪽 끝','왼쪽 입꼬리','오른쪽 입꼬리']
  function mark(){
    closeCamera()
    if(!source)return
    stop()
    points=[]
    picking=false
    status('정면 사진에서 '+prompts[0]+'를 눌러 주세요.')
    draw()
  }
  on('manual',mark)
  on('pick',()=>{
    closeCamera()
    if(!source)return
    stop()
    points=null
    picking=true
    status('피부를 눌러 주세요. 얼굴 위치가 없으면 샘플에 색을 적용해요.')
    draw()
  })
  screen.onclick=e=>{
    const r=screen.getBoundingClientRect(), p=[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]
    if(picking){
      const tone=sample(source,[p])
      if(!tone)return status('반사광이 없는 곳을 다시 찍어 주세요.')
      picking=false
      if(!face&&sampleImage)return showModel(tone)
      skin.value=tone
      personalTone=tone
      if(usingModel)source=toneModel(sampleImage,face,tone)
      status('선택한 피부색으로 팔레트를 조정했어요.')
      update()
    }else if(points){
      points.push(p)
      if(points.length===prompts.length){
        if([1,2,3,4,5,7].some(i=>points[i][0]<=points[i-1][0]))return mark()
        install(source,tracedFace(points,source.width/source.height),'직접 지정한 위치에 맞췄어요.')
      }else {status((points.length+1)+'/8 · 화면 '+prompts[points.length]+'을 눌러 주세요.');draw()}
    }
  }
  let stream,task,liveFrame,live=false
  const liveButton=find('[data-action=live]')
  function closeCamera(){
    if(!live)return
    live=false
    version++
    cancelAnimationFrame(liveFrame)
    stream?.getTracks().forEach(track=>track.stop())
    task?.close()
    task=stream=null
    liveButton.textContent='실시간'
    status('카메라를 껐어요.')
  }
  async function startCamera(){
    if(live)return closeCamera()
    const id=++version
    live=true
    liveButton.textContent='중지'
    status('카메라와 얼굴 분석 도구를 준비하고 있어요.')
    const timeout=setTimeout(()=>{
      if(id===version){
        closeCamera()
        status('연결이 지연돼요. 사진 촬영이나 업로드를 이용해 주세요.')
      }
    },20000)
    try{
      const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false})
      if(id!==version)return camera.getTracks().forEach(track=>track.stop())
      stream=camera
      const video=document.createElement('video')
      video.muted=true
      video.playsInline=true
      video.srcObject=camera
      await video.play()
      const model=await detector()
      if(id!==version)return model.close()
      task=model
      const photo=canvas(480,Math.round(480*video.videoHeight/video.videoWidth))
      let first=true,last=-Infinity
      async function tick(t){
        if(id!==version)return
        try{
          if(t-last>90){
            last=t
            photo.getContext('2d').drawImage(video,0,0,photo.width,photo.height)
            const geometry=await detect(photo,model)
            if(id!==version)return
            if(!geometry||geometry==='multiple'){
              status('정면으로 한 사람만 비춰 주세요.')
              first=true
              result=null
              face=null
              screen.width=screen.width
            }else if(first){
              install(photo,geometry,'실시간 미리보기 중이에요.')
              first=false
            }else{
              face=geometry
              result=render(week)
              other=comparison.render(week)
              draw()
            }
          }
          liveFrame=requestAnimationFrame(tick)
        }catch{closeCamera();status('실시간 분석이 중단됐어요. 사진으로 다시 시도해 주세요.')}
      }
      liveFrame=requestAnimationFrame(tick)
    }catch(e){
      if(version!==id)return
      closeCamera()
      status(e.name==='NotAllowedError'?'카메라 권한이 필요해요. 사진으로도 체험할 수 있어요.':'실시간 분석을 열지 못했어요. 사진으로 체험해 주세요.')
    }finally{clearTimeout(timeout)}
  }
  on('live',startCamera)
  const hide=()=>{if(document.hidden)closeCamera()}
  document.addEventListener('visibilitychange',hide)
  // 첫 화면의 거울에서 고른 AI, 질문, 립, 색을 이어받습니다. 모르는 값은 건너뜁니다.
  const from=new URLSearchParams(location.hash.slice(1))
  if([...model.options].some(o=>o.value===from.get('ai')))right.value=model.value=from.get('ai')
  for(const k of ['base','eye','lip'])if([...controls[k].select.options].some(o=>o.value===from.get('q'))){
    controls[k].select.value=slugs[k]=from.get('q')
    active=k
  }
  const lip=from.get('lip'),picked=weeks.map((_,i)=>i).filter(i=>lip&&productsAt(i).lip===lip).at(-1)
  if(picked!==undefined){
    week=picked
    active='lip'
    const shade=library.options(lip).find(s=>s.label===from.get('shade'))
    if(shade)overrides['lip:'+lip]=shade
  }
  const findingRuns=runs.filter(r=>r.slug==='beauty-lip-best-general')
  const finding=findingRuns.map(r=>{
    const names=new Set(r.first.map(p=>p[0]).filter(Boolean))
    const entries=r.first.flatMap(([name],i)=>{
      const record=saved?.[name]
      if(!record?.shades.length)return []
      return [{name,i,shades:record.shades.map(shade=>({...shade,url:record.url}))}]
    })
    return {run:r,total:names.size,covered:new Set(entries.map(e=>e.name)).size,pair:closestShadePair(entries)}
  }).filter(item=>item.pair).sort((a,b)=>b.covered-a.covered||a.pair.distance-b.pair.distance)[0]

  function applyPair(ai,slug,first,second,link){
    const select=controls.lip.select
    select.value=slugs.lip=slug
    model.value=right.value=ai
    overrides['lip:'+first.name]=first.info
    overrides['lip:'+second.name]=second.info
    active='lip'
    enabled.lip=controls.lip.check.checked=true
    week=second.i
    left.value='week:'+first.i
    input('pairLink').value=link.href
    row('share-pair').hidden=false
    compareMode()
  }

  if(finding){
    const {run,total,covered,pair:{first,second,distance}}=finding
    const link=new URL(location.pathname,location.origin)
    const params=new URLSearchParams({ai:run.ai,q:run.slug})
    for(const [side,item] of [['a',first],['b',second]]){
      params.set(side,weeks[item.i])
      params.set(side+'Name',item.name)
      params.set(side+'Shade',item.info.label)
      params.set(side+'RGB',item.info.color)
    }
    link.hash=params.toString()
    row('finding').hidden=false
    say('finding',run.ai+'가 꼽은 립 '+total+'개 중 '+covered+'개의 색을 견줬어요. 가장 가까운 두 색은 화면에서 '+(distance<6?'비슷해 보여요.':'눈에 띄게 달라요.'))
    row('finding-swatches').append(
      lipSwatch(weeks[first.i].slice(5)+' 주',first.name,first.info),
      lipSwatch(weeks[second.i].slice(5)+' 주',second.name,second.info)
    )
    const sources=row('finding-sources')
    sources.append('두 색의 차이 ΔE '+distance.toFixed(1)+' ')
    for(const [label,url] of [
      [weeks[first.i]+' · '+first.info.label,first.info.image||first.info.url],
      [weeks[second.i]+' · '+second.info.label,second.info.image||second.info.url],
      ['GenRank 추천 질문',run.url]
    ]){
      const a=document.createElement('a')
      a.textContent=label
      a.href=url
      a.target='_blank'
      a.rel='noreferrer'
      sources.append(a)
    }
    on('tryFinding',()=>{
      history.replaceState(null,'',link)
      applyPair(run.ai,run.slug,first,second,link)
      screen.scrollIntoView({block:'center'})
    })
  }
  if(from.has('a')&&from.has('b')){
    const selected=findingRuns.find(r=>r.ai===from.get('ai')&&r.slug===from.get('q'))
    const readSide=side=>{
      const i=weeks.indexOf(from.get(side))
      const name=from.get(side+'Name')
      if(i<0||selected?.first[i]?.[0]!==name)return null
      const record=saved?.[name]
      const shade=record?.shades.find(s=>s.label===from.get(side+'Shade')&&s.color===from.get(side+'RGB'))
      return shade?{name,i,info:{...shade,url:record.url}}:null
    }
    const first=readSide('a'),second=readSide('b')
    if(selected&&first&&second)applyPair(selected.ai,selected.slug,first,second,new URL(location.href))
    else row('finding').prepend(document.createTextNode('공유 링크의 측정 주 또는 색상 자료가 갱신됐어요. 아래 비교를 열어 보세요.'))
  }
  on('copyPair',async()=>{
    try{
      await navigator.clipboard.writeText(input('pairLink').value)
      find('[data-action=copyPair]').textContent='복사했어요'
    }catch{input('pairLink').select()}
  })
  function showModel(tone){
    const landmarks=geometry(modelName)
    personalTone=tone
    const photo=tone?toneModel(sampleImage,landmarks,tone):sampleImage
    install(photo,landmarks,tone?'선택한 피부색을 기본 모델에 입혔어요.':'기본 모델의 피부색이에요.')
    usingModel=true
    if(tone){skin.value=tone;update()}
    for(const name of ['female','male'])find('[data-action='+name+']').setAttribute('aria-pressed',String(name===modelName))
  }
  async function load(file){
    closeCamera()
    const request=++version
    stop()
    status(file?'얼굴을 찾고 있어요. 처음에는 조금 걸릴 수 있어요.':'샘플을 준비하고 있어요.')
    try{
      if(!file&&samples[modelName]){sampleImage=samples[modelName];return showModel(personalTone)}
      const image=file?await createImageBitmap(file):new Image()
      if(!file){image.src='/recommendBySkin/'+(modelName==='male'?'male':'sample')+'.png';await image.decode()}
      const scale=Math.min(1,1200/Math.max(image.width,image.height))
      const photo=canvas(Math.round(image.width*scale),Math.round(image.height*scale))
      photo.getContext('2d').drawImage(image,0,0,photo.width,photo.height)
      image.close?.()
      if(version!==request)return
      if(!file){samples[modelName]=sampleImage=photo;return showModel(personalTone)}
      const geometry=await Promise.race([detect(photo).catch(()=>null),new Promise(resolve=>setTimeout(()=>resolve(null),12000))])
      if(version!==request)return
      if(geometry==='multiple')return status('한 사람만 나온 사진을 골라 주세요.')
      install(photo,geometry,'사진에서 피부색을 추출했어요.')
      if(geometry)personalTone=skin.value
      if(!geometry){mark();status('자동 인식이 어려워요. 화면 왼쪽 눈의 왼쪽 끝부터 눌러 주세요. 피부 사진이라면 피부색 찍기를 선택하세요.')}
    }catch{if(request===version)status('이미지를 열 수 없어요. JPG 또는 PNG로 다시 시도해 주세요.')}
  }
  for(const [action,name] of [['upload','file'],['camera','camera']]){
    on(action,()=>input(name).click())
    input(name).onchange=e=>{if(e.target.files[0])load(e.target.files[0]);e.target.value=''}
  }
  root.ondragover=e=>e.preventDefault()
  root.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files[0])load(e.dataTransfer.files[0])}
  for(const name of ['male','female'])on(name,()=>{modelName=name;personalTone=null;load()})
  on('reset',()=>{personalTone=null;load()})
  const picker=row('picker'), grid=picker.querySelector('canvas')
  function dismiss(){
    picker.hidden=true
    grid.width=0
    grid.onclick=null
  }
  on('cancel',dismiss)
  on('clear',()=>{delete overrides[active+':'+productsAt(week)[active]];update()})
  for(const kind of ['tone','swatch']){
    const file=input(kind+'File')
    on(kind,()=>{stop();closeCamera();file.click()})
    file.onchange=async()=>{
      const img=file.files[0]
      if(!img)return
      file.value=''
      const isSkin=kind==='tone'
      const key=active, name=productsAt(week)[key]
      try{
        const bitmap=await createImageBitmap(img)
        const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height))
        grid.width=Math.round(bitmap.width*scale)
        grid.height=Math.round(bitmap.height*scale)
        grid.getContext('2d').drawImage(bitmap,0,0,grid.width,grid.height)
        bitmap.close()
        picker.querySelector('small').textContent=isSkin?'사진에서 그림자 없는 볼이나 이마를 눌러 주세요.':name+' · 발색표나 내용물의 색을 눌러 주세요.'
        picker.hidden=false
        picker.scrollIntoView({block:'center'})
        grid.onclick=e=>{
          const r=grid.getBoundingClientRect()
          const tone=sample(grid,[[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]],isSkin?.025:.008,!isSkin)
          if(!tone)return status('다른 위치를 선택해 주세요.')
          dismiss()
          if(isSkin){
            personalTone=tone
            load()
          }else{
            overrides[key+':'+name]={label:'직접 추출',color:tone,sampled:true}
            active=key
            update()
          }
          screen.scrollIntoView({block:'center'})
        }
      }catch{status('사진을 열 수 없어요. 다른 파일을 골라 주세요.')}
    }
  }
  load()

  async function save(share){
    if(!result||points||picking)return status('먼저 얼굴 위치와 피부색을 정해 주세요.')
    stop()
    const format=input('format').selectedIndex
    const sheet=canvas(1200,format===2?1120:format?1020:500)
    const ctx=sheet.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,sheet.width,sheet.height)
    ctx.fillStyle='#962e47'
    ctx.font='bold 38px sans-serif'
    const versus=format===1&&comparison.selection(week)
    ctx.fillText('한 겹   /   '+(versus?'좌우 비교':model.value)+'   ·   '+(format===2?'주차별 기록':weeks[week])+'   ·   '+styles[style],40,64,1120)
    ctx.font='26px sans-serif'
    const tile=(img,x,y,size)=>{
      const ratio=Math.min(size/img.width,size/img.height)
      ctx.drawImage(img,x+(size-img.width*ratio)/2,y,img.width*ratio,img.height*ratio)
    }
    if(format===2){
      weeks.forEach((date,i)=>{
        const x=24+i%4*292,y=110+Math.floor(i/4)*430
        tile(render(i),x,y,275)
        ctx.fillText(date,x,y+310)
        ctx.fillText(lipCaption(i),x,y+355,274)
      })
    }else{
      if(format){
        tile(other||source,40,90,540);tile(result,620,90,540)
        ctx.fillText(versus?versus.ai+' · '+weeks[versus.index]:'원본',40,650,530)
        ctx.fillText(model.value+' · '+weeks[week],620,650,530)
      }
      keys.forEach((k,i)=>{
        const y=(format?670:110)+i*74
        const label=(index,ai,x,width)=>{
          const info=palette(index,ai).info[k]
          ctx.fillStyle=info.unavailable||!enabled[k]?'#eee':info.color
          ctx.fillRect(x,y,48,48)
          ctx.fillStyle='#222'
          ctx.font='22px sans-serif'
          ctx.fillText(names[k]+' · '+(productsAt(index,ai)[k]||'기록 없음'),x+62,y+20,width-62)
          ctx.fillText(enabled[k]?info.label:'꺼짐',x+62,y+48,width-62)
        }
        if(versus)label(versus.index,versus.ai,40,540)
        label(week,model.value,versus?620:40,versus?540:1120)
      })
    }
    ctx.fillText('GenRank 추천 기록 · 화면에 표현한 색은 실제 발색과 다를 수 있어요.',40,sheet.height-28)
    const blob=await new Promise(resolve=>sheet.toBlob(resolve))
    if(!blob)return status('이미지를 만들지 못했어요. 다시 시도해 주세요.')
    const files=[new File([blob],'hangyeob.png',{type:'image/png'})]
    if(share&&navigator.canShare?.({files})){
      try{await navigator.share({files})}catch(e){if(e.name!=='AbortError')status('공유가 어려워요. 이미지 저장을 이용해 주세요.')}
    }else{
      const a=document.createElement('a')
      a.download=files[0].name
      a.href=URL.createObjectURL(blob)
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),5000)
      if(share)status('이 기기에서는 공유 대신 이미지로 저장했어요.')
    }
  }
  on('save',()=>save(false))
  on('share',()=>save(true))
  const movie=find('[data-action=movie]')
  movie.hidden=!window.MediaRecorder||!screen.captureStream
  let recorder
  movie.onclick=async()=>{
    if(!result||points||picking)return status('먼저 얼굴 위치와 피부색을 정해 주세요.')
    closeCamera()
    stop()
    movie.disabled=true
    const id=version
    const frame=canvas(640,760),ctx=frame.getContext('2d')
    const track=frame.captureStream(12)
    try{
      const chunks=[]
      recorder=new MediaRecorder(track)
      recorder.ondataavailable=e=>chunks.push(e.data)
      const type=recorder.mimeType
      recorder.onstop=()=>{
        if(id!==version)return
        const link=document.createElement('a')
        link.href=URL.createObjectURL(new Blob(chunks,{type}))
        link.download='hangyeob.'+(type.includes('mp4')?'mp4':'webm')
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),5000)
      }
      const frames=weeks.map((date,i)=>({date,img:render(i),name:lipCaption(i)}))
      recorder.start()
      for(const {date,img,name} of frames){
        if(id!==version)break
        status(date+' 주 영상을 만들고 있어요.')
        ctx.fillStyle='white'
        ctx.fillRect(0,0,640,760)
        const scale=640/Math.max(img.width,img.height)
        ctx.drawImage(img,(640-img.width*scale)/2,0,img.width*scale,img.height*scale)
        ctx.fillStyle='#932844'
        ctx.font='24px sans-serif'
        ctx.fillText('한 겹 · '+date+' · 시뮬레이션',24,684)
        ctx.fillText(name||'립 기록 없음',24,726,592)
        await new Promise(resolve=>setTimeout(resolve,1000))
      }
      if(recorder.state==='recording')recorder.stop()
      if(version===id)status('영상 저장을 요청했어요.')
    }catch{status('영상 저장을 지원하지 않아요. 주차별 이미지로 저장해 주세요.')}
    finally{track.getTracks().forEach(t=>t.stop());movie.disabled=false}
  }
  return ()=>{
    library.close()
    document.removeEventListener('visibilitychange',hide)
    closeCamera()
    version++
    if(recorder?.state==='recording')recorder.stop()
    stop()
    source=face=result=sampleImage=other=null
    screen.width=0
  }
}
if(!customElements.get('skin-studio'))customElements.define('skin-studio',class extends HTMLElement {
  connectedCallback(){this.dispose=init(this)}
  disconnectedCallback(){this.dispose?.()}
})
