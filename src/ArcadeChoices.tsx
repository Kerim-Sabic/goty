import React,{useState} from 'react'
import {ScrollView,View} from 'react-native'
import {ids,type GameId,type Difficulty} from '../packages/game-core/common'
import {instruments} from '../packages/game-core/instinct'
import {atlasRegions} from '../packages/game-core/atlasEdition'
import type {Hub} from './Lodge'
import type {Launch} from './ArcadeHub'
import {titles} from './Arcade'
import {Miniature} from './ArcadeDisplay'
import {translate} from './words'
import {T,Tap,center,gold,white,row,useScreen} from './ui'
import {Back} from './Chrome'

const blue='#143454',sea='#83F4D7',sky='#B2CDE8'
const labels={
 en:['Games','Easy','Medium','Hard','Favourites','Recent','World','Compare sizes','Choose a trial','Add favourite','Remove favourite','Try something new','Best','Practice'],
 bs:['Igre','Lako','Srednje','Teško','Omiljeno','Nedavno','Svijet','Uporedi veličine','Izaberi izazov','Dodaj u omiljene','Ukloni iz omiljenih','Isprobaj nešto novo','Najbolje','Vježba'],
 hr:['Igre','Lako','Srednje','Teško','Omiljeno','Nedavno','Svijet','Usporedi veličine','Odaberi izazov','Dodaj u omiljene','Ukloni iz omiljenih','Isprobaj nešto novo','Najbolje','Vježba'],
 sr:['Игре','Лако','Средње','Тешко','Омиљено','Недавно','Свет','Упореди величине','Изабери изазов','Додај у омиљене','Уклони из омиљених','Испробај нешто ново','Најбоље','Вежба']
}
const mixed={en:'Mixed difficulty',bs:'Mješovita težina',hr:'Mješovita težina',sr:'Мешовита тежина'}
const varies=(id:GameId)=>id!=='scale'&&id!=='perfect'
const regions={
 en:['Africa','Asia','Europe','North America','South America','Oceania'],
 bs:['Afrika','Azija','Evropa','Sjeverna Amerika','Južna Amerika','Okeanija'],
 hr:['Afrika','Azija','Europa','Sjeverna Amerika','Južna Amerika','Oceanija'],
 sr:['Африка','Азија','Европа','Северна Америка','Јужна Америка','Океанија']
}
type Props=Pick<Hub,'save'|'set'>&{game:GameId,launch:Launch,practice:(route:string)=>void,close:()=>void}
export function ArcadeChoices({game,save,set,launch,practice,close}:Props){
 const l=save.locale,s=labels[l],{w}=useScreen()
 const [difficulty,level]=useState<Difficulty>('easy')
 const [place,region]=useState<number>(0)
 const likes=new Set(ids.filter(id=>Array.isArray(save.favourites)&&save.favourites.includes(id)))
 const previous=new Set(save.history.filter(e=>e.mode==='endless').slice(0,16).map(e=>e.game))
 // Keep tap targets in place. Re-sort favourites on the next visit.
 const [ordered]=useState(()=>Array.from(new Set([game,...likes,...previous,...ids])).filter(id=>ids.includes(id)))
 const name=(id:GameId)=>id==='perfect'?'Instinct':translate(l,titles[id])
 const extra=[['Instinct',s[8]+' · '+instruments.length],['Cluefall','Cluefall'],['ScaleSequence',s[7]]]
 function start(id:GameId){
   launch(id,'endless',id==='touchdown'?atlasRegions[place-1]:undefined,varies(id)?difficulty:'easy')
 }
 return <View style={{backgroundColor:'#091D36',flex:1}} testID="arcade-options">
  <View style={{...row,paddingHorizontal:9,height:52}}>
    <Back onPress={close}/>
    <T verbatim title size={21} color={white} style={{flex:1}}>{s[0]} · {translate(l,'Endless')}</T>
  </View>
  <ScrollView contentContainerStyle={{paddingHorizontal:10,paddingBottom:28,gap:8}}>
   <View style={{...row,gap:5}}>
    {(['easy','medium','hard'] as const).map((d,i)=><Tap key={d} verbatim label={s[i+1]} testID={'difficulty-'+d} selected={d===difficulty}
      onPress={()=>level(d)} style={{...center,minHeight:46,flex:1,borderRadius:12,backgroundColor:d===difficulty?sea:blue}}>
       <T verbatim title size={15} color={d===difficulty?'#0C223C':white}>{s[i+1]}</T>
    </Tap>)}
   </View>
   {game==='touchdown'&&<View style={{...row,flexWrap:'wrap',gap:5}}>
     {[s[6],...regions[l]].map((text,i)=><Tap key={text} verbatim label={text} selected={place===i} testID={'region-'+(atlasRegions[i-1]??'world')}
       onPress={()=>region(i)} style={{...center,paddingHorizontal:10,minHeight:44,borderRadius:14,backgroundColor:i===place?'#235F70':blue}}>
        <T verbatim size={15} color={i===place?sea:white}>{text}</T>
     </Tap>)}
   </View>}
   <View style={{...row,gap:5}}>
    {extra.map(([route,title])=><Tap key={route} nativeID={'practice-'+route} label={title} verbatim testID={'extra-'+route} face="blue"
      style={{flex:1,minHeight:50}} onPress={()=>practice(route)}>
        <T title verbatim color={sea} size={w<365?13:15}>{title}</T>
    </Tap>)}
   </View>
   {ordered.map(id=>{
    const stat=save.stats[id],fav=likes.has(id)
    const note=[varies(id)?undefined:mixed[l],fav?s[4]:previous.has(id)?s[5]:!stat?s[11]:'',stat?s[12]+' '+stat.best:''].filter(Boolean).join(' · ')
    return <View key={id} style={{...row,gap:5,borderRadius:14,backgroundColor:game===id?'#1D4663':blue}}>
     <Tap label={name(id)+' · '+(varies(id)?s[(['easy','medium','hard'].indexOf(difficulty)+1)]:mixed[l])} verbatim testID={'start-'+id} feedback="launch" onPress={()=>start(id)} style={{flex:1,minHeight:61}}>
      <View style={{...row,paddingHorizontal:10,gap:10}}>
       <Miniature game={id} size={39}/>
       <View style={{flex:1,gap:2}}>
        <T verbatim title color={white} size={17} style={{textAlign:'left'}}>{name(id)}</T>
        <T verbatim color={sky} size={14} testID={'detail-'+id} style={{textAlign:'left'}}>{note}</T>
       </View>
      </View>
     </Tap>
     <Tap label={s[fav?10:9]+' · '+name(id)} verbatim selected={fav} testID={'fav-'+id}
      onPress={()=>{if(fav)likes.delete(id);else likes.add(id);set({favourites:[...likes]})}} style={{width:48,minHeight:54,...center}}>
      <T verbatim color={fav?gold:sky} size={24}>{fav?'★':'☆'}</T>
     </Tap>
    </View>
   })}
  </ScrollView>
 </View>
}
