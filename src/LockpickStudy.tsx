import React,{useMemo,useState} from 'react'
import {ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {Back,navy} from './Chrome'
import {Sky,T,Tap,center,fill,gold,row,useScreen,white} from './ui'
import {Lockpick,OpeningDials} from './Lockpick'
import {lockpick,lockpickGlyph,type LockpickMoves} from '../packages/game-core/lockpick'
import {lockpickOpenings,openingReview} from '../packages/game-core/lockpickStudy'
import type {Locale} from '../packages/game-core/common'
import type {LockVisit} from './wordPractice'

const latin={
  title:'Prvi potez',pick:'Odaberi prvi pokušaj. Nijedna riječ nije rješenje.',
  catch:'Pogodi mjesta',split:'Suzi izbor',gold:'U prosjeku više zlatnih slova',less:'U prosjeku manje mogućih riječi',
  compare:'Usporedi',own:'Tvoj izbor',other:'Drugi izbor',remain:'Mogućih riječi',next:'Nova brava',
  unique:'Oba poteza ostavljaju samo jednu riječ.',trade:'Više zlatnih slova, ali i više mogućih riječi.',
  tighter:'Tvoj je potez više suzio izbor.',wider:'Drugi bi potez više suzio izbor.',same:'Ostao bi isti broj mogućih riječi.'
}
const copy={
  en:{title:'First move',pick:'Choose your first try. Neither word is the answer.',
    catch:'Pin letters',split:'Narrow it down',gold:'More gold dials on average',less:'Fewer possible words on average',
    compare:'Compare',own:'Your pick',other:'Other opening',remain:'Possible words',next:'New lock',
    unique:'Either opening leaves just one word.',trade:'More gold still left more possible words.',
    tighter:'Your pick ruled out more words.',wider:'The other pick would rule out more words.',same:'Both leave the same number of words.'},
  bs:{...latin,compare:'Uporedi'},hr:latin,
  sr:{title:'Први потез',pick:'Изабери први покушај. Ниједна реч није решење.',
    catch:'Погоди места',split:'Сузи избор',gold:'У просеку више златних слова',less:'У просеку мање могућих речи',
    compare:'Упореди',own:'Твој избор',other:'Други избор',remain:'Могућих речи',next:'Нова брава',
    unique:'Оба потеза остављају само једну реч.',trade:'Више златних слова, али и више могућих речи.',
    tighter:'Твој потез је више сузио избор.',wider:'Други потез би више сузио избор.',same:'Остао би исти број могућих речи.'}
}
const mint='#7DEBD4'
type Props={first:LockVisit,draw:(locale:Locale)=>LockVisit,onExit:()=>void}

export function LockpickStudy({first,draw,onExit}:Props){
  const difficulty='medium'
  const {w,h,locale,navigationLocale}=useScreen(),l=locale??navigationLocale??'en',c=copy[l]
  const [{seed,session,index},setVisit]=useState(first)
  const [pick,setPick]=useState<number|null>(null)
  const [result,setResult]=useState<LockpickMoves|null>(null)
  const choices=useMemo(()=>lockpickOpenings(l,difficulty,session,index),[l,difficulty,session,index])
  const round=useMemo(()=>lockpick.generate(seed,difficulty,l,'endless'),[seed,difficulty,l])
  const review=useMemo(()=>result?openingReview(round,result,choices):null,[round,result,choices])
  const side=w>=550&&h<530,tiny=side&&h<280,short=h<680
  const size=side?(tiny?38:44):Math.min(short?46:58,Math.floor((w-62)/5))
  const next=()=>{
    setVisit(draw(l))
    setPick(null)
    setResult(null)
  }
  const hint=review?c[review.lesson]:c.pick
  const advance=<Tap raised verbatim label={c.next} onPress={next} testID="opening-next"
    style={{minHeight:side?48:58,width:side?136:'100%'}}>
    <T title verbatim size={side?16:20}>{c.next}</T>
  </Tap>
  return <View testID="lockpick-study" style={{flex:1,backgroundColor:navy}}>
    {pick!==null&&!review?
      <Lockpick round={round} seed={round.seed} difficulty={difficulty} locale={l} mode="endless"
        exit={onExit} finish={setResult} practice={{opening:choices[pick].letters,compare:c.compare}}/>:
      <>
        <View style={[fill,{overflow:'hidden'}]} pointerEvents="none">
          <Sky phase="night"/>
          <LinearGradient colors={['#07182D88','#07182D18']} style={fill}/>
        </View>
        <ScrollView contentContainerStyle={{flexGrow:1,...center,paddingHorizontal:side?8:12,paddingVertical:tiny?3:10}}>
          <View style={{width:'100%',maxWidth:side?780:420,gap:tiny?5:short?12:22}}>
            <View style={{...row,gap:6}}>
              <Back testID="opening-exit" onPress={onExit}/>
              <View aria-live="polite" style={{flex:1,gap:tiny?1:5}}>
                <T verbatim title color={gold} size={tiny?18:short?24:30} testID="opening-title">
                  {review?review.solution.map(lockpickGlyph).join(''):c.title}
                </T>
                <T verbatim color={white} size={tiny?15:16} testID="opening-lesson">{hint}</T>
              </View>
              {review&&side?advance:<View style={{width:44}}/>}
            </View>
            <View style={{flexDirection:side?'row':'column',gap:short?10:16}}>
              {choices.map((choice,i)=>{
                const own=review?.picked===i,probe=review?.rows[i]
                const title=review?(own?c.own:c.other):c[choice.style]
                const detail=probe?c.remain+' · '+probe.remaining:choice.style==='catch'?c.gold:c.less
                const face=<LinearGradient colors={['#284968','#122843']} style={{...center,borderRadius:18,borderWidth:1.5,
                  borderColor:review&&!own?'#7895AF':mint,paddingHorizontal:6,paddingVertical:tiny?6:short?12:20,gap:tiny?3:7}}>
                  <T title verbatim color={review&&!own?white:mint} size={tiny?17:21} testID={'opening-label-'+i}>{title}</T>
                  <OpeningDials letters={choice.letters} width={size} locale={l} marks={probe?.marks} id={'opening-dial-'+i}/>
                  <T verbatim size={15} color={white} testID={'opening-detail-'+i}>{detail}</T>
                </LinearGradient>
                const style=side?{flex:1}:undefined
                return review?<View key={i} style={style} testID={'opening-result-'+i}>{face}</View>:
                  <Tap key={i} verbatim testID={'opening-pick-'+i} feedback="confirm" style={style}
                    label={[title,choice.letters.map(lockpickGlyph).join(' '),detail].join('. ')} onPress={()=>setPick(i)}>
                    {face}
                  </Tap>
              })}
            </View>
            {review&&!side&&advance}
          </View>
        </ScrollView>
      </>}
  </View>
}
