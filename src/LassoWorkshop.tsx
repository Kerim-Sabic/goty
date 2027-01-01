import React,{useMemo,useState} from 'react'
import {Platform,ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {lassoNear,lassoView,type LassoMoves,type LassoRound} from '../packages/game-core/lasso'
import {generateLassoWorkshop,workshopExplanation} from '../packages/game-core/lassoWorkshop'
import {Back,navy} from './Chrome'
import {T,Tap,center,gold,ink,row,segmentPalette,useScreen,white} from './ui'
import {Lasso} from './Lasso'

const latin={title:'Radionica',review:'Pregled',won:'Sve uhvaćeno!',retry:'Ponovi',next:'Dalje',miss:'Pokušaj',
  near:'Tri idu zajedno. Pokušaj zamijeniti jednu riječ.',split:'Promijeni barem dvije riječi za novu grupu.'}
const text={
  en:{title:'Workshop',review:'Review',won:'All caught!',retry:'Retry',next:'Next board',miss:'Your pull',
    near:'Three belong together. Try swapping just one word.',split:'Try changing at least two words to make a set.'},
  bs:latin,hr:latin,
  sr:{title:'Радионица',review:'Преглед',won:'Све ухваћено!',retry:'Понови',next:'Даље',miss:'Покушај',
    near:'Три иду заједно. Покушај да замениш једну реч.',split:'Промени бар две речи за нову групу.'}
}

function Review({round,pulls,exit,replay}:{round:LassoRound,pulls:number[][],exit:()=>void,replay:(next:boolean)=>void}){
  const {w,h}=useScreen(),side=w>=550&&h<530,c=text[round.locale]
  const view=lassoView(round,pulls)!
  const cards=view.bundled.map(i=>({title:round.groups[i].name,indices:round.groups[i].members,
    why:workshopExplanation(round,pulls,i)!}))
  if(!view.solved){
    // Earlier misses may contain words already caught. Revisit a still playable pull.
    const misses=pulls.filter(p=>p.every(i=>!view.taken[i])).reverse()
    const near=misses.find(p=>lassoNear(round,p)===3)
    cards.push({title:c.miss,indices:near??misses[0],why:near?c.near:c.split})
  }
  const [at,setAt]=useState(cards.length-1)
  const card=cards[at]
  const header=<View style={{...row,gap:6}}>
    <Back testID="workshop-exit" onPress={exit}/>
    <T verbatim title size={side?16:21} color={gold} style={{flexShrink:1}} testID="workshop-result">
      {view.solved?c.won:c.title+' · '+view.bundled.length+'/4'}
    </T>
  </View>
  const palette=segmentPalette
  const tabs=<View style={{...row,gap:2,backgroundColor:palette.track,borderRadius:15}}>
    {cards.map((page,i)=><Tap key={i} verbatim label={(i+1)+'. '+page.title}
      selected={i===at} quiet={i===at} feedback="review" testID={'workshop-page-'+i} onPress={()=>setAt(i)}
      style={{...center,width:48,height:44}}>
      <View style={{...center,margin:3,borderRadius:11,width:42,height:38,
        backgroundColor:i===at?palette.seat:'transparent',borderWidth:1,borderColor:i===at?palette.edge:'transparent'}}>
        <T title verbatim color={i===at?palette.accent:palette.text}>{!view.solved&&i===cards.length-1?'?':i+1}</T>
        {i===at&&<View style={{position:'absolute',bottom:0,width:18,height:3,borderRadius:2,backgroundColor:palette.accent}}/>}
      </View>
    </Tap>)}
  </View>
  const controls=<View style={{...row,gap:8,width:'100%',flexDirection:side?'column':'row'}}>
    {([false,true] as const).map(next=>{
      const label=next?c.next:c.retry
      return <Tap key={label} verbatim testID={next?'workshop-next':'workshop-retry'} label={label}
        raised={next} face={next?'gold':'blue'} onPress={()=>replay(next)}
        style={{minHeight:side?48:58,...(side?{width:'100%'}:{flex:next?1.35:1})}}>
        <T verbatim title color={next?ink:white} size={side?17:19}>{label}</T>
      </Tap>
    })}
  </View>
  return <LinearGradient testID="workshop-book" colors={['#294665',navy,ink]} style={{flex:1,...center,
    flexDirection:side?'row':'column',padding:side?6:12,gap:side?8:12}}>
    <View style={{flex:1,width:'100%',maxWidth:550,gap:12}}>
      {!side&&header}
      <ScrollView key={at} contentContainerStyle={{flexGrow:1,justifyContent:'center'}} style={{flex:1}}>
        <View aria-live="polite" style={{...center,gap:side?6:14,padding:side?8:14,
          backgroundColor:'#FFE7B3',borderRadius:20,borderWidth:2,borderColor:'#FFF3D4'}}>
          <T testID="workshop-name" verbatim title size={side?20:26}>{card.title}</T>
          <View style={{width:'100%',gap:5}}>
            {[0,2].map(offset=><View key={offset} style={{...row,gap:5}}>
              {card.indices.slice(offset,offset+2).map(i=><View key={i} style={{flex:1,...center,
                backgroundColor:'#FFF7DF',borderRadius:10,minHeight:side?30:44}}>
                <T verbatim title size={side?16:18} testID={'workshop-word-'+i}>{round.words[i]}</T>
              </View>)}
            </View>)}
          </View>
          <T verbatim size={side?15:17} testID="workshop-reason">{card.why}</T>
        </View>
      </ScrollView>
    </View>
    <View style={{...center,width:side?220:'100%',maxWidth:500,gap:side?6:14}}>
      {side&&header}
      {tabs}
      {controls}
    </View>
  </LinearGradient>
}

export function LassoWorkshop({seed,draw,onExit}:{seed:number,draw:(locale:LassoRound['locale'])=>number,onExit:()=>void}){
  const {locale,navigationLocale}=useScreen(),l=locale??navigationLocale??'en'
  const [deal,setDeal]=useState(seed)
  const [result,setResult]=useState<LassoMoves|null>(null)
  // Reading a catch is part of play. Never start a speed clock in this route.
  const round=useMemo(()=>generateLassoWorkshop(deal,l,true),[deal,l])
  const replay=(next:boolean)=>{
    if(next)setDeal(draw(l))
    setResult(null)
  }
  return <View testID="workshop" {...(Platform.OS==='web'?{dataSet:{workshopSeed:String(deal)}}:{})}
    style={{flex:1,backgroundColor:navy}}>
    {result?<Review round={round} pulls={result.pulls} exit={onExit} replay={replay}/>:
      <Lasso round={round} seed={deal} mode="endless" difficulty={round.difficulty} locale={l}
        exit={onExit} finish={setResult} workshop={{...text[l],why:(pulls,g)=>workshopExplanation(round,pulls,g)}}/>}
  </View>
}
