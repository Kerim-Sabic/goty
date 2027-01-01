import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {AppState,Linking,ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {deliverable,dominionParts,hasDominion,products,planStatus,restoreNotice,type Product} from '../packages/game-core/catalog'
import {seasonDates,seasonSku} from '../packages/game-core/seasons'
import {roles,type Save} from '../packages/game-core/progress'
import {monthlyOutfit} from '../packages/game-core/monthly'
import {hasPass} from '../packages/game-core/achievements'
import {cap,heroPic,type Hub} from './Lodge'
import {Back,navy} from './Chrome'
import {T,Pic,segmentPalette,center,spread,row,white,gold,useScreen} from './ui'
import {art} from './art'
import {track} from './analytics'
import {billingPortal,prices,checkout,canBuy,storeMessage,purchasePending,refreshRights} from './checkout'
import {cover,ShopButton,Stage} from './StorefrontStage'
import {words} from './StorefrontCopy'
import {localGifts} from './Gifts'
import {giftWords} from './GiftsCopy'

type Props=Hub&{focus?:string,verified:(owned:string[])=>void,accountId?:string,
 close?:()=>void,preview?:(id:string)=>void,connect?:(id:string)=>void}
const sections=['forYou','featured','heroes','kingdom','season','crew'] as const
type Section=typeof sections[number]|'saved'
const blue='#C4DEF4',day=86400000,week=7*day
const cycle=['divine-mage','capital-sun','divine-rogue','divine-barbarian','capital-moon','divine-knight']
const weeks=(now:number)=>Math.floor((now+3*day)/week)
const isPlan=(id:string)=>id==='plus-month'||id==='plus-year'
const cosmetic=(p:Product)=>p.id==='starter'||!!p.animation
const sectionFor=(p:Product):Section=>p.id==='dominion'?'featured':isPlan(p.id)?'crew':p.id==='season'?'season':p.hero?'heroes':p.id.startsWith('capital-')?'kingdom':'forYou'

// A catalog entry on its own is not a complete offer. Missing art or an
// unimplemented benefit must never become selectable via a deep link.
const complete=products.filter(p=>{
 if(!deliverable(p.id))return false
 if(p.id==='dominion')return dominionParts.every(id=>{
  const part=products.find(v=>v.id===id)
  return !!part?.animation&&!!art[part.art]&&!!art[part.animation]
 })
 if(p.id==='starter')return ['frame','flag','burst'].every(key=>art['first-flight/'+key])&&
  roles.every(r=>art[heroPic(r,17)]&&art[heroPic(r,17)+'-cheer'])
 if(p.id==='season')return !!art['regalia/35']
 if(isPlan(p.id))return Array.from({length:12},(_,i)=>monthlyOutfit(i).art).every(key=>art[key]&&art[key+'-cheer'])
 return cycle.includes(p.id)&&!!p.animation&&!!art[p.art]&&!!art[p.animation]
})
const catalog=new Map(complete.map(p=>[p.id,p]))
const unique=(ids:string[])=>[...new Set(ids)].flatMap(id=>catalog.get(id)??[])
function collection(section:Section,s:Save,now:number){
 const saved=Array.isArray(s.wishlist)?s.wishlist:[]
 if(section==='saved')return unique(saved)
 if(section==='featured')return unique([cycle[weeks(now)%cycle.length],'dominion'])
 if(section==='heroes')return complete.filter(p=>p.id==='starter'||p.hero)
 if(section!=='forYou')return complete.filter(p=>sectionFor(p)===section)
 const hero='divine-'+s.role,warm=s.skin===1||s.skin===17||(s.skin===4&&(s.role==='knight'||s.role==='barbarian'))
 const land='capital-'+(s.landmark==='sun'?'moon':s.landmark==='moon'||warm?'sun':'moon')
 const pair=s.skin===4||s.skin===17?[land,hero]:[hero,land]
 const start=s.rounds<5&&!s.owned.includes('starter')?['starter']:[]
 return unique([...start,...saved,...pair.filter(id=>!s.owned.includes(id)),'starter',...pair,'season','plus-month'])
}
function ownedBy(s:Save,id:string){
 if(id==='dominion')return hasDominion(s.owned)
 if(id==='season')return hasPass(s)&&s.owned.includes(seasonSku())
 return isPlan(id)?!!planStatus(s.owned,id):s.owned.includes(id)
}
function outfit(p:Product,save:Save):Partial<Save>|undefined{
 if(p.id==='starter')return {role:save.role,skin:17,chosen:true}
 if(p.hero)return {role:p.hero,skin:4,chosen:true}
 if(p.id.startsWith('capital-'))return {landmark:p.id.slice(8)}
}
function wearing(p:Product,s:Save){
 const look=outfit(p,s)
 return !!look&&ownedBy(s,p.id)&&(look.landmark?look.landmark===s.landmark:look.role===s.role&&look.skin===s.skin)
}
function useShopClock(){
 const [now,read]=useState(Date.now)
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>
  function sync(){
   clearTimeout(timer)
   const time=Date.now()
   read(time)
   timer=setTimeout(sync,day-time%day+20)
  }
  sync()
  const sub=AppState.addEventListener('change',s=>{if(s==='active')sync()})
  return ()=>{sub.remove();clearTimeout(timer)}
 },[])
 return now
}

export function Store(props:Props){
 // Scope every quote, decision and in-flight callback to one user and route.
 return <Storefront key={JSON.stringify([props.accountId,props.focus])} {...props}/>
}
function Storefront({save,set,go,verified,accountId,focus,preview,connect,close}:Props){
 const {w,h,large,tap}=useScreen(),small=h<700,narrow=w<360
 const {say,tr,title,name,term,renews,date}=words(save.locale)
 const now=useShopClock(),month=new Date(now).getUTCMonth(),season=seasonSku(now),bounds=seasonDates(now)
 const start=catalog.get(focus==='crew'?'plus-month':focus??'')
 const [section,tab]=useState<Section>(focus==='featured'?'featured':start?sectionFor(start):'forYou')
 const [choice,pick]=useState(()=>start?.id??collection(section,save,now)[0].id)
 const beforeSaved=useRef<{section:Section,product?:Product}>({section:'forYou'})
 const [notice,sayStatus]=useState(''),[busy,pause]=useState(false),[compare,comparing]=useState(false)
 const [review,confirm]=useState<{id:string,price:string,season:string}>()
 const [quotes,quote]=useState<{owner:string,season:string,rates:Record<string,string>}>()
 const [failed,fail]=useState(false),[retry,reload]=useState(0)
 const scroll=useRef<React.ComponentRef<typeof ScrollView>>(null),alive=useRef(false),working=useRef(false)
 // The receipt can race a foreground entitlement refresh. The original
 // closure may still describe an unowned item after the mirror has changed.
 const latest=useRef(save)
 useLayoutEffect(()=>{latest.current=save},[save])
 const saved=Array.isArray(save.wishlist)?save.wishlist:[]
 const list=collection(section,save,now)
 const product=list.find(p=>p.id===choice)??list[0]
 const id=product?.id??''
 const owns=ownedBy(save,id),plan=isPlan(id)?planStatus(save.owned,id):undefined
 const active=!!product&&wearing(product,save),wished=saved.includes(id)
 const waiting=purchasePending(accountId,id)
 const bundle=id==='dominion',partial=bundle&&!owns&&dominionParts.some(part=>save.owned.includes(part))
 const starter=id==='starter',pass=id==='season',plus=isPlan(id)
 const quoteValid=!!quotes&&quotes.owner===accountId&&quotes.season===season
 const rate=(key:string)=>{
  const value=quoteValid?quotes.rates[key]:undefined
  return typeof value==='string'&&value.trim()?value:undefined
 }
 const price=owns||partial||waiting?undefined:rate(id)
 const openReview=!!review&&review.id===id&&review.price===price&&review.season===season
 // A rights change during review must also invalidate a price that might
 // become available again on a later refresh.
 useEffect(()=>{if(review&&!openReview)confirm(undefined)},[review,openReview])
 const signed=!!accountId,canPreview=!!preview&&!!product&&cosmetic(product)
 const style=product&&outfit(product,save)
 const status=notice||(partial?tr('You already have part of this set.'):waiting&&!owns?tr('Store verification pending'):plan?tr(plan):active?style?.landmark?say('onMap'):tr('Equipped'):
  owns?tr('In your collection'):!canBuy||failed?say('only'):!signed?'':!quoteValid?say('loading'):!price?say('only'):'')
 const firstId=useRef(id),lastViewed=useRef<string>('')
 useLayoutEffect(()=>{
  alive.current=true
  return ()=>{alive.current=false}
 },[])
 useEffect(()=>{
  if(firstId.current){track('shop_opened',{product:firstId.current});firstId.current=''}
 },[])
 useEffect(()=>{
  if(id&&id!==lastViewed.current)track('offer_viewed',{product:id})
  lastViewed.current=id
 },[id])
 useEffect(()=>{
  let current=true
  quote(undefined);fail(false);confirm(undefined)
  if(accountId&&canBuy)void prices(accountId).then(rates=>{
   if(current&&season===seasonSku())quote({owner:accountId,season,rates})
  }).catch(error=>{if(current){fail(true);sayStatus(tr(storeMessage(error)))}})
  return ()=>{current=false}
 },[accountId,season,retry])
 function top(){scroll.current?.scrollTo({y:0,animated:false})}
 function choose(group:Section,next?:Product){
  if(working.current)return
  tab(group);pick(next?.id??collection(group,save,Date.now())[0]?.id??'')
  comparing(false);confirm(undefined);sayStatus('');top()
 }
 function toggleSaved(){
  if(section==='saved'){
   const prior=beforeSaved.current
   choose(prior.section,prior.product)
  }else{
   beforeSaved.current={section,product}
   choose('saved')
  }
 }
 function wish(){
  if(working.current||!id)return
  set({wishlist:wished?saved.filter(v=>v!==id):[id,...saved]})
  if(section==='saved'&&wished){sayStatus('');pick(list.find(p=>p.id!==id)?.id??'');comparing(false);top()}
 }
 function wear(remove=false){
  if(!style)return
  set(remove?{landmark:undefined}:style)
  if(!remove)track('cosmetic_equipped',{product:id})
 }
 function useOwned(){
  if(!ownedBy(save,id)||working.current)return
  if(bundle){go('Dominion');return}
  if(plus){go('Plus');return}
  if(pass){go('Pass');return}
  if(!active||style?.landmark)wear(active)
  go(style?.landmark?'War':'Hero')
 }
 function invite(){
  if(connect)connect(id)
  else go('Connect')
 }
 function refresh(){
  fail(false);sayStatus('');quote(undefined);confirm(undefined);reload(n=>n+1)
 }
 async function act(intent:'buy'|'check'|'manage'|'restore'){
  if(working.current)return
  if(intent==='buy'&&(!openReview||!price||waiting||owns||season!==seasonSku())){
   refresh();sayStatus(tr('Store price changed. Reopen the shop to review it.'));return
  }
  if(!accountId||(!canBuy&&intent!=='check')){
   if(intent==='manage')sayStatus(tr('Manage billing in your original store.'))
   else if(canBuy)invite()
   else sayStatus(tr('Preview only · store connection unavailable'))
   return
  }
  working.current=true
  pause(true);sayStatus(tr('Store verification pending'))
  try{
   if(intent==='manage'){
    const link=await billingPortal(accountId)
    if(alive.current){await Linking.openURL(link);if(alive.current)sayStatus('')}
    return
   }
   const restoring=intent==='restore'
   if(intent==='buy')track('checkout_started',{product:id})
   const rights=intent==='check'?await refreshRights(accountId):
    await checkout(accountId,restoring?undefined:id,restoring?undefined:price,()=>alive.current)
   if(!alive.current)return
   const wasOwned=ownedBy(latest.current,id)
   const exact=rights.includes(pass?season:id)
   verified(rights)
   const confirmed=ownedBy({...latest.current,owned:rights},id)
   if(confirmed&&!restoring){
     if(style)wear()
     if(exact&&!wasOwned)tap('level-up')
   }
   sayStatus(!confirmed&&purchasePending(accountId,id)?'':restoring?tr(restoreNotice(rights)):
     confirmed?'':tr('Store verification pending. Restore to check again.'))
  }catch(error){
   if(!alive.current)return
   const message=storeMessage(error)
   if(intent==='buy'&&message==='Cancelled')track('checkout_cancelled',{product:id})
   sayStatus(intent==='manage'?tr('Manage billing in your original store.'):message==='Cancelled'?say('cancelled'):tr(message))
   if(intent==='buy'&&message!=='Cancelled'&&!purchasePending(accountId,id)){quote(undefined);fail(true)}
  }finally{
   working.current=false
   if(alive.current){pause(false);confirm(undefined)}
  }
 }
 const description=(p:Product)=>p.id==='dominion'?tr(p.about):p.id==='starter'?say('starterItems'):p.id==='season'?say('seasonItems'):
  isPlan(p.id)?say('plus'):p.hero?say('wings'):say('land')
 const summary=(p:Product)=>{
  if(p.id==='dominion')return say('all')+' · '+say('permanent')
  if(p.id==='season')return say('end')+' '+date(bounds.end)+' 00:00 UTC'
  if(isPlan(p.id))return term(p)
  if(p.id==='starter')return say('all')+' · '+say('once')
  return (p.hero?tr(cap(p.hero)):say('capital'))+' · '+say('permanent')
 }
 function shortcut(){
  if(bundle)go('Dominion')
  else if(pass)go('Pass')
  else if(plus)go('Monthly')
  else if(canPreview){track('cosmetic_previewed',{product:id});preview(id)}
 }
 const extraId=bundle?'shop-dominion':pass?'shop-tiers':plus?'shop-outfit':'shop-preview'
 const extra=bundle?tr('Explore the set'):pass?tr('All 40 tiers'):plus?tr('Monthly outfit'):canPreview?(narrow&&large?tr('Try it on'):say('try')):undefined
 const main=partial?undefined:owns?(bundle?tr('View'):plus?tr('View Plus'):pass?tr('All 40 tiers'):active?style?.landmark?say('remove'):tr('View'):tr('Equip')):
  waiting?say('check'):price?say('review')+' · '+price:!signed&&canBuy?say('connect'):undefined
 function primary(){
  if(partial)shortcut()
  else if(owns)useOwned()
  else if(waiting)void act('check')
  else if(price){confirm({id,price,season});comparing(false);sayStatus('');top()}
  else if(!signed&&canBuy)invite()
  else shortcut()
 }
 const labelSize=small||narrow?16:18
 const link=(key:string,label:string,press:()=>void)=><ShopButton feedback="review" id={key} label={label} onPress={press} disabled={busy} kind="link" style={{flex:1}}/>
 const body=(line:string,color=blue)=><T color={color} verbatim size={small?15:16}>{line}</T>
 const heading=(line:string)=><T title verbatim size={small?22:28} color={white}>{line}</T>
 const closeReview=()=>{confirm(undefined);sayStatus('');top()}
 const back=()=>openReview?closeReview():section==='saved'?toggleSaved():close?close():go('Hero')
 const monday=weeks(now)*week-3*day
 const dateLine=section==='featured'&&!bundle?say('weekly')+' '+date(monday):''
 const compact=small||narrow
 const header=<View style={{...spread,paddingHorizontal:10,paddingVertical:small?3:7,gap:5}}>
  <Back testID="shop-back" disabled={busy} onPress={back}/>
  <T title color={white} size={small?22:25} style={{flexShrink:1}}>{openReview?say('review'):section==='saved'?say('saved'):'Shop'}</T>
  {openReview?<View style={{width:44}}/>:<ShopButton feedback="toggle" id="shop-saved" disabled={busy} selected={section==='saved'}
   label={say('saved')+' · '+unique(saved).length} kind="link" onPress={toggleSaved}>
    <T verbatim color={section==='saved'?'#7DEBD4':'#DCEBFA'} title size={18}>★ {unique(saved).length}</T>
  </ShopButton>}
 </View>
 const receipt=(text:string)=><View accessibilityLiveRegion="polite" style={{paddingHorizontal:5,paddingBottom:4}}>
  <T testID="shop-status" verbatim size={15} color={gold} title>{text}</T>
 </View>
 const footer={paddingHorizontal:small?10:16,paddingVertical:small?6:10,backgroundColor:'#0B1C32',borderTopWidth:1,borderColor:'#294766'}
 if(openReview&&price){
  return <View style={{flex:1,backgroundColor:navy}} testID="shop-review">
   {header}
   <ScrollView contentContainerStyle={{paddingBottom:14}}>
    <Stage p={product} save={save} compare={false} month={month}/>
    <View style={{gap:9,paddingHorizontal:20}}>
     {heading(title(product))}
     {body(summary(product),gold)}
     {body(description(product),white)}
     {starter&&body(say('permanent'))}
     {plus&&body(say('currentMonth')+' · '+tr(monthlyOutfit(month).title)+' · '+tr(cap(monthlyOutfit(month).role)),gold)}
     {plus&&body(say('claim'))}
     {body(say('fair'))}
    </View>
   </ScrollView>
   <View style={footer}>
    {plus&&<View style={{marginBottom:6}}>{body(renews(product),gold)}</View>}
    {!!notice&&receipt(notice)}
    <ShopButton feedback="purchase" id="shop-confirm" kind="primary" label={tr('Buy')+' · '+price} disabled={busy} size={19} onPress={()=>void act('buy')}/>
    <ShopButton feedback="cancel" style={{marginTop:5}} id="shop-cancel" label={say('cancel')} kind="link" disabled={busy} onPress={closeReview}/>
   </View>
  </View>
 }
 return <View style={{flex:1,backgroundColor:navy}} testID="storefront">
  <LinearGradient colors={['#102441','#172E4C','#0F203B']} style={{borderBottomColor:'#9BC4F432',borderBottomWidth:1}}>
   {header}
   {section!=='saved'&&<View style={{paddingHorizontal:compact?6:11,paddingBottom:compact?5:9,gap:compact?3:5}}>
    {[sections.slice(0,3),sections.slice(3)].map(group=><View key={group[0]} style={{flexDirection:'row',backgroundColor:segmentPalette.track,borderRadius:15}}>
     {group.map(k=><ShopButton id={'section-'+k} key={k} label={say(k)} kind="tab" disabled={busy}
       style={{flex:k==='kingdom'?1.37:k==='featured'?1.15:1}} size={narrow||large?15:17} selected={k===section} onPress={()=>choose(k)}/>)}
    </View>)}
   </View>}
  </LinearGradient>
  {!product?<ScrollView contentContainerStyle={{...center,flexGrow:1,gap:20,padding:20}}>
    <Pic name="icons/medal" size={76}/>
    {body(say('empty'),white)}
    <ShopButton id="return-shop" label={say('back')} kind="primary" onPress={toggleSaved}/>
  </ScrollView>:<>
  <ScrollView ref={scroll} testID="offers" contentContainerStyle={{paddingBottom:14}}>
   <Stage key={id} p={product} save={save} compare={compare} month={month}/>
   <View style={{paddingHorizontal:small?12:18,gap:small?5:9}}>
    {dateLine!==''&&body(dateLine,gold)}
    {heading(title(product))}
    {body(compact&&starter?say('all'):summary(product),gold)}
    {body(description(product),white)}
    <View style={{...row,gap:8}}>
     <ShopButton feedback="toggle" id="shop-compare" style={{flex:1}} label={compare?say('close'):say('compare')} selected={compare} disabled={busy}
      onPress={()=>{comparing(!compare);if(!compare&&cosmetic(product))track('cosmetic_previewed',{product:id});top()}}/>
     <ShopButton feedback="toggle" id="shop-save" style={{flex:1}} label={wished?say('unstar'):say('wish')} selected={wished} disabled={busy} onPress={wish}>
      <T verbatim title size={16} color={wished?gold:white}>★ {wished?say('saved'):say('save')}</T>
     </ShopButton>
    </View>
    {compact&&starter&&<View style={{marginTop:small?13:0}}>{body(say('once')+' · '+say('permanent'))}</View>}
    {starter&&body((compact?'':say('permanent')+' · ')+roles.map(r=>tr(cap(r))).join(', '))}
    {plus&&body(say('currentMonth')+' · '+tr(monthlyOutfit(month).title)+' · '+tr(cap(monthlyOutfit(month).role)))}
    {section==='crew'&&localGifts&&<ShopButton id="shop-gifts" label={giftWords(save.locale)('title')} disabled={busy} onPress={()=>go('Gifts')}>
     <View style={{...row,gap:8}}>
      <Pic name="treasure/closed" size={53}/>
      <View style={{flex:1}}>
       <T title verbatim size={17} color={gold}>{giftWords(save.locale)('title')}</T>
       <T verbatim size={15} color={blue}>{giftWords(save.locale)('local')}</T>
      </View>
      <Pic name="icons/back" size={21} style={{transform:[{rotate:'180deg'}]}}/>
     </View>
    </ShopButton>}
    {plus&&body(renews(product))}
    {plus&&body(say('claim'))}
    {plus&&compare&&body(say('plusTerms'),white)}
    {main&&extra&&!((pass||bundle)&&owns)&&<ShopButton id={extraId} label={extra} disabled={busy} onPress={shortcut}/>}
    {plus&&<ShopButton id="shop-crew" label={say('crewVisit')} disabled={busy} onPress={()=>go('Crew')}/>}
    {plus&&body(say('rooms'))}
    {list.length>1&&<T title verbatim size={18} color={white} style={{textAlign:'left',marginTop:8}}>
     {section==='forYou'?say('tailored')+' · '+tr(cap(save.role)):say(section)}
    </T>}
    {list.length===1&&body(say('fair'))}
    {list.map(p=>{
     const selected=p.id===id,has=ownedBy(save,p.id)
     const sub=has?tr(wearing(p,save)?'Equipped':'In your collection'):purchasePending(accountId,p.id)?tr('Store verification pending'):
      isPlan(p.id)?renews(p):summary(p)
     const cost=!has&&(p.id!=='dominion'||!dominionParts.some(piece=>save.owned.includes(piece)))&&!purchasePending(accountId,p.id)?rate(p.id):undefined
     return <ShopButton feedback="shop" key={p.id} id={'product-'+p.id} label={name(p)} hint={cost?sub+' · '+cost:sub} selected={selected} disabled={busy}
       onPress={()=>choose(section,p)}>
      <View style={{...row,width:'100%',gap:8,paddingHorizontal:2}}>
       <Pic name={cover(p,save,month)} size={small?48:57}/>
       <View style={{flex:1,minWidth:0,gap:2}}>
        <T title verbatim size={17} color={selected?gold:white} style={{textAlign:'left'}}>{name(p)}</T>
        <T verbatim size={15} color={blue} style={{textAlign:'left'}}>{sub}</T>
        {!!cost&&<T verbatim size={16} title color={gold} style={{textAlign:'left'}}>{cost}</T>}
       </View>
       {saved.includes(p.id)&&<T verbatim color={gold}>★</T>}
       {selected?<T verbatim title size={19} color={gold}>✓</T>:<Pic name="icons/back" style={{transform:[{rotate:'180deg'}]}} size={20}/>}
      </View>
     </ShopButton>
    })}
    {list.length>1&&body(say('fair'))}
    {(failed||!!accountId&&canBuy&&quoteValid&&!price&&!owns&&!partial)&&!waiting&&<ShopButton id="shop-refresh" label={say('retry')} disabled={busy} onPress={refresh}/>}
    {(planStatus(save.owned,id)||plus)&&<ShopButton id="shop-manage" label={tr('Manage subscription')} disabled={busy} onPress={()=>void act('manage')}/>}
   </View>
  </ScrollView>
  <View style={footer}>
   {!!status&&receipt(status)}
   <View style={{...row,gap:narrow?4:8}}>
    {(main||extra)&&<ShopButton id={main?(!signed&&canBuy&&!owns&&!waiting?'shop-connect':'shop-action'):extraId}
      feedback={owns&&style&&!active?'equip':!owns&&(waiting||price)?'review':'shop'}
      label={main??extra!} size={labelSize} kind="primary" disabled={busy} onPress={primary} style={{flex:2.25}}/>}
    {link('restore',tr('Restore'),()=>void act('restore'))}
   </View>
  </View>
  </>}
 </View>
}
