import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Image,Platform,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {Locale} from '../packages/game-core/common'
import {topValue} from '../packages/game-core/top'
import {startGap,nextGap,retryGap,reviewGap,type GapPrior,type GapChoice,type GapReview,type GapCard,type GapLeg} from '../packages/game-core/topGap'
import {T,Tap,fill,center,row,useScreen,white,ink} from './ui'
import {Back} from './Chrome'
import {useTimeline} from './Motion'
import {horizonSource} from './Realms'

const terms={
 en:{title:'Find the gap',card:'Card',slots:['Lower','Between','Higher'],dates:['Earlier','Between','Later'],
     again:'Retry',next:'Next',restart:'New set',yes:'Correct',choice:'Your pick',years:'yr',views:'Views',past:'Your last pair',gap:'Difference'},
 bs:{title:'Nađi mjesto',card:'Karta',slots:['Manje','Između','Više'],dates:['Ranije','Između','Kasnije'],
     again:'Ponovi',next:'Dalje',restart:'Novi set',yes:'Tačno',choice:'Tvoj izbor',years:'god.',views:'Pregledi',past:'Tvoj zadnji par',gap:'Razlika'},
 hr:{title:'Nađi mjesto',card:'Karta',slots:['Manje','Između','Više'],dates:['Ranije','Između','Kasnije'],
     again:'Ponovi',next:'Dalje',restart:'Novi set',yes:'Točno',choice:'Tvoj izbor',years:'god.',views:'Pregledi',past:'Tvoj zadnji par',gap:'Razlika'},
 sr:{title:'Нађи место',card:'Карта',slots:['Мање','Између','Више'],dates:['Раније','Између','Касније'],
     again:'Понови',next:'Даље',restart:'Нов сет',yes:'Тачно',choice:'Твој избор',years:'год.',views:'Прегледи',past:'Твој последњи пар',gap:'Разлика'},
}
const slots=[0,1,2] as const
const mint='#75F1DB',gold='#FFD46A',navy='#0A1930'
const label=(name:string)=>name.replace('Централноафричка','Централно\u00ADафричка')
const glyph={backgroundColor:'#6BD6CE70',height:1,flex:1,maxWidth:78}
const paper=['#FFFAE9','#FFE4A9'] as const
const limit=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x))

// Use a single coordinate system for the source card, three cutouts and
// the revealed order. Recalculate both endpoints on rotation.
function pageLayout(width:number,height:number,large:boolean){
 const split=width>=550&&height<530
 const w=split?width:Math.min(width,540), h=split?height:Math.min(height,960)
 const pad=split?6:w<360?9:16
 const rail=split?Math.round(w*.57):w-pad*2
 const x=w-pad-rail
 const left=split?x-16:rail
 const header=50
 const context=split?70:large?53:44
 const edge=split?6:w<360?8:16
 const compact=h<685
 const targetWidth=left-(split?2:12)
 const targetHeight=split?limit(h*.35,76,126):limit(h*.14,74,126)
 const ty=header+context+(split?Math.max(4,(h-header-context-targetHeight-18)/2):6)
 const tx=pad+(left-targetWidth)/2
 const footer=split?(h<295?46:56):compact?52:60
 const top=split?edge:Math.max(ty+targetHeight+12,h*.33)
 const solved=split?edge:header+context+(compact?58:86)
 const bottom=split?h-edge:h-edge-footer-10
 const inset=split?6:compact?8:11
 const playHeight=h-edge-top
 const cells=playHeight-2*inset
 const anchor=Math.min((cells-132)/2,cells*.19)
 const slot=(cells-anchor*2)/3
 const reviewHeight=bottom-solved
 const fact=(reviewHeight-2*inset)/3.96
 const gap=fact*.48
 return {split,w,h,pad,rail,left,header,context,edge,x,compact,tx,ty,targetWidth,targetHeight,
   footer,top,solved,bottom,inset,playHeight,anchor,slot,reviewHeight,fact,gap}
}
type Layout=ReturnType<typeof pageLayout>

function NameCard({target,width,height,small}:{target:GapLeg['target'],width:number,height:number,small:boolean}){
 const {large}=useScreen()
 const seal=small?38:width<320?44:54
 const size=small?large?15:17:width<310?18:21
 const scale=large?1.16:1
 return <View style={{width,height,borderRadius:17,backgroundColor:'#7A4421',paddingBottom:4}}>
   <LinearGradient colors={paper} style={{...row,flex:1,gap:small?5:10,borderRadius:16,paddingHorizontal:small?5:10,
     borderWidth:1,borderColor:'#FFF7DE',borderTopColor:'#FFFFFF',borderBottomColor:'#D49642'}}>
     <View style={{...center,width:seal,height:seal,borderRadius:seal,backgroundColor:'#DA933F',padding:2}}>
       <LinearGradient colors={['#406589','#0A203F']} style={{...center,borderRadius:seal,width:seal-5,height:seal-5}}>
        <T title verbatim size={15} color={white} lines={1}
          style={{fontSize:Math.min(large?18:16,(seal-10)/(Math.max(2,target.mark.length)*.86))}}>{target.mark}</T>
       </LinearGradient>
     </View>
     <T testID="gap-target" title verbatim size={size} color={ink}
       style={{flexShrink:1,textAlign:'left',lineHeight:Math.round(size*scale*1.16)}}>{label(target.name)}</T>
   </LinearGradient>
 </View>
}

function Fact({card,placed=false,size,id}:{card:GapCard,placed?:boolean,size:number,id:string}){
 const {large}=useScreen()
 const font=large?Math.max(15,Math.round(size*1.1)):size
 const color=placed?ink:white
 return <View testID={id} style={{...row,flex:1,paddingHorizontal:size>16?11:6,gap:6}}>
   <T verbatim size={size} color={color} style={{flex:1,textAlign:'left',fontSize:font,lineHeight:Math.ceil(font*1.11)}}>{label(card.name)}</T>
   <T title verbatim size={size+1} color={placed?ink:gold} style={{fontSize:font+1}}>{card.display}</T>
 </View>
}

function delta(review:GapReview,i:number,locale:Locale){
 const {kind}=review.leg
 const value=topValue(kind,review.gaps[i])
 return kind==='birth'?value+' '+terms[locale].years:kind==='mass'?value:'+'+value
}
function Frame({box,review=false}:{box:Layout,review?:boolean}){
 return <View pointerEvents="none" style={{position:'absolute',left:box.x,top:review?box.solved:box.top,width:box.rail,
    height:review?box.reviewHeight:box.playHeight,borderRadius:21,backgroundColor:'#071326',paddingBottom:3}}>
    <LinearGradient colors={['#253F5E','#142A45']} style={{flex:1,borderRadius:21,borderTopWidth:1,borderColor:'#C7E6FF54'}}/>
  </View>
}

function Answer({box,review,locale,verdict,children}:{box:Layout,review:GapReview,locale:Locale,verdict:string,children:React.ReactNode}){
 const {calm,reduced}=useScreen()
 const quiet=calm||reduced
 const t=useTimeline(350,!quiet)
 const ms=quiet?350:t*350
 const f=limit(ms/245,0,1)
 const ease=f*f*(3-2*f)
 const {header,context,split,pad,left,h,edge,footer,compact}=box
 const hit=review.choice===review.correct
 const text=terms[locale]
 const {solved,x,inset,rail,anchor,slot,fact,gap,tx,ty,targetWidth,targetHeight}=box
 const announcement=[verdict,...review.ordered.map((card,i)=>[card.name,card.display,
    i<2?text.gap+' '+delta(review,i,locale):''].filter(Boolean).join(', '))].join('. ')
 const reveal=limit((ms-235)/100,0,1)
 return <>
 <View style={{...fill,zIndex:2}} pointerEvents="none" testID="gap-review" accessible accessibilityLiveRegion="polite"
    accessibilityLabel={announcement}>
   <Frame box={box} review/>
   <View style={{...center,position:'absolute',left:pad,width:left,top:header+context,opacity:reveal,
     height:(split?h-edge-footer:box.solved)-header-context}}>
     <View style={{...center,maxWidth:'100%',paddingHorizontal:7,paddingVertical:5,borderRadius:14,backgroundColor:'#0A1D33EE'}}>
       <T testID="gap-verdict" title verbatim size={compact?15:18} color={hit?mint:white}>{verdict}</T>
     </View>
   </View>
   {slots.map(i=>{
     const hit=i===review.correct
     const prior=i>review.correct?i-1:i
     const first=hit?ty:box.top+inset+slot+(anchor+slot)*prior
     const to=solved+inset+(fact+gap)*i
     const bounce=hit?Math.sin(Math.PI*limit((ms-245)/100,0,1))*2:0
     const height=hit?targetHeight:anchor
     const width=rail-2*inset
     // Leave the caption clear on the way to a higher shelf in landscape.
     // Draw the paper over the action bar until it clears the short column.
     const rise=hit&&split&&to<first
     const dx=hit?tx-x-inset:0
     const horizontal=rise?1-(1-f)**3:ease
     const vertical=rise?f**3:ease
     return <React.Fragment key={i}>
       <View style={{position:'absolute',top:to+(first-to)*(1-vertical)+bounce,left:x+inset+dx*(1-horizontal),
          width:width+(hit?(targetWidth-width)*(1-horizontal):0),height:fact+(height-fact)*(1-vertical),
          zIndex:hit?2:1,opacity:hit?1:Math.max(.32,1-.7*Math.sin(Math.PI*ease))}}>
         {hit&&<View style={{...fill,borderRadius:14,backgroundColor:'#925322'}}>
           <LinearGradient colors={paper} style={{...fill,bottom:3,borderRadius:14}}/>
         </View>}
         <View style={{flex:1,opacity:hit?limit((ms-155)/90,0,1):1}}>
           <Fact id={'gap-placed-'+i} card={review.ordered[i]} size={rail<360?15:18} placed={hit}/>
         </View>
         {hit&&ms<205&&<View style={{...fill,...center,opacity:limit((205-ms)/70,0,1)}}>
           <T title verbatim color={ink} size={16}>{label(review.ordered[i].name)}</T>
         </View>}
       </View>
       {i<2&&<View style={{...row,position:'absolute',top:to+fact,left:x+16,width:rail-32,height:gap,
         opacity:limit((ms-235)/115,0,1),gap:9}}>
         <View style={glyph}/>
         <T title verbatim testID={'gap-distance-'+i} color={mint} size={box.compact?15:18}>{delta(review,i,locale)}</T>
         <View style={glyph}/>
       </View>}
     </React.Fragment>
   })}
 </View>
 <View pointerEvents="box-none" style={{...fill,opacity:split?reveal:1}}>{children}</View>
 </>
}

type Props={seed:number,locale:Locale,prior?:GapPrior,onExit:()=>void}
export function TopGap({seed,locale,prior,onExit}:Props){
 const {w:width,h:height,large,tap}=useScreen()
 const box=pageLayout(width,height,large)
 const {w,h,split,pad,left,x,rail,header,context,compact,tx,ty,targetWidth,targetHeight,top,inset,slot,anchor,footer,edge}=box
 const c=terms[locale]
 const current=useRef(seed)
 const [leg,deal]=useState(()=>startGap(seed,locale,prior))
 const [review,show]=useState<GapReview|null>(null)
 const locked=useRef(false),guard=useRef(0),focus=useRef('')
 const keyboard=()=>Platform.OS==='web'&&!!document.activeElement?.matches(':focus-visible')
 const dates=leg.kind==='birth'
 const words=dates?c.dates:c.slots
 const hit=review&&review.choice===review.correct
 const verdict=review?(hit?c.yes:c.choice+' · '+words[review.choice]+' → '+words[review.correct]):''
 function choose(i:GapChoice,key=keyboard()){
   if(locked.current||performance.now()<guard.current)return
   locked.current=true
   const answer=reviewGap(leg,i)
   guard.current=performance.now()+350
   if(key)focus.current='gap-next'
   tap(answer.correct===i?'good-hit':'key-card')
   show(answer)
 }
 function advance(retry:boolean){
   if(!review||!locked.current||performance.now()<guard.current)return
   locked.current=false
   guard.current=performance.now()+210
   if(keyboard())focus.current='gap-slot-0'
   const next=retry?retryGap(review):nextGap(review)
   tap(retry?'key-review':'key-primary')
   deal(next??startGap(++current.current,locale))
   show(null)
 }
 useLayoutEffect(()=>{
   if(Platform.OS!=='web'||!focus.current)return
   document.querySelector<HTMLElement>('[data-testid="'+focus.current+'"]')?.focus({preventScroll:true})
   focus.current=''
 },[review])
 useEffect(()=>{
   if(Platform.OS!=='web')return
   const key=(e:KeyboardEvent)=>{
     if(e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented||e.isComposing)return
     if(e.key==='Escape'){e.preventDefault();if(!e.repeat){tap('key-dismiss');onExit()};return}
     if(!review&&/^[123]$/.test(e.key)){
       e.preventDefault()
       if(!e.repeat)choose(slots[Number(e.key)-1],true)
     }
   }
   window.addEventListener('keydown',key)
   return ()=>window.removeEventListener('keydown',key)
 })
 const stepline=<T testID="gap-step" size={15} color="#CBE1F3" verbatim>{c.card+' '+leg.leg}</T>
 const title=<T title size={split||left<315?18:23} color={white} verbatim>{c.title}</T>
 const controls=review&&<View style={{position:'absolute',left:pad,bottom:edge,width:left,height:footer,...row,gap:7}}>
   <Tap quiet verbatim testID="gap-retry" label={c.again} onPress={()=>advance(true)}
     face="slate" style={{flex:1,height:footer,...center}}>
     <T title size={split?15:17} color={white} verbatim>{c.again}</T>
   </Tap>
   <Tap quiet verbatim raised testID="gap-next" label={review.hasNext?c.next:c.restart} onPress={()=>advance(false)}
     style={{flex:1.16,height:footer,...center}}>
     <T title size={split?15:17} color={ink} verbatim>{review.hasNext?c.next:c.restart}</T>
   </Tap>
 </View>
 return <View testID="top-gap" style={{flex:1,...center,backgroundColor:navy}}>
   <Image accessible={false} fadeDuration={0} source={horizonSource(2,'noon')} style={{...fill,width:width,height:height}}/>
   <LinearGradient colors={['#091932EA','#13233C50','#0A1C34FA','#0F203C']}
     locations={[0,.21,.56,.9]} style={fill}/>
   <View style={{width:w,height:h}}>
    <View style={{position:'absolute',left:pad,width:left,top:0,height:header,...row,justifyContent:'space-between'}}>
      <Back testID="gap-back" onPress={onExit}/>
      {split?<View style={{flex:1,...center}}>{title}{stepline}</View>:<>{title}{stepline}</>}
    </View>
    <View style={{position:'absolute',left:pad,width:left,top:header,height:context,...center}}>
      <View style={{maxWidth:'100%',backgroundColor:'#07162CDE',paddingVertical:3,paddingHorizontal:6,borderRadius:12}}>
        <T size={15} color={white} verbatim style={{lineHeight:large?20:18}}>
          {leg.kind==='views'?c.views+' · ':''}<T size={15} verbatim testID="gap-scope" color={white}>{leg.scope}</T>
        </T>
      </View>
    </View>
    {review?<Answer box={box} review={review} locale={locale} verdict={verdict}>
      {controls}
    </Answer>:<>
      <View style={{position:'absolute',left:tx,top:ty}}>
        <NameCard target={leg.target} width={targetWidth} height={targetHeight} small={split}/>
      </View>
      <Frame box={box}/>
      <View style={{position:'absolute',left:x+inset,top:top+inset,width:rail-inset*2}}>
        {slots.map(i=>{
          const [a,b]=leg.anchors
          const bounds=i===0?a.display:i===2?b.display:a.display+' – '+b.display
          const fact=i===2?undefined:leg.anchors[i]
          return <React.Fragment key={i}>
           <Tap label={words[i]+' · '+bounds} hint={leg.origin==='last'?c.past:undefined} verbatim quiet testID={'gap-slot-'+i}
             onPress={()=>choose(i)} style={{...center,height:slot,borderRadius:14,overflow:'hidden'}}>
             <View style={{...center,alignSelf:'stretch',height:slot}}>
              <LinearGradient colors={['#030D1D','#0D2038','#0D2038']} locations={[0,.22,1]}
               style={{...fill,borderRadius:14,borderBottomWidth:1,borderColor:'#7B9EB6B8'}}/>
             <View style={{...row,gap:9,width:'74%'}}>
               <View style={glyph}/>
               <T size={slot<55?16:20} title color={mint} verbatim>{'+  '+words[i]}</T>
               <View style={glyph}/>
             </View>
             </View>
           </Tap>
           {fact&&<View style={{height:anchor}}>
             <Fact card={fact} id={'gap-anchor-'+i} size={rail<360?15:18}/>
           </View>}
          </React.Fragment>
        })}
      </View>
    </>}
   </View>
 </View>
}
