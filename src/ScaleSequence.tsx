import React,{useEffect,useMemo,useRef,useState} from 'react'
import {View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {Locale} from '../packages/game-core/common'
import {chain} from '../packages/game-core/scale'
import {
  scaleModes,scaleSequence,sequenceLength,sequenceScore,solveSequence,specimenCm,
  freshSequence,sequenceAverage,sequenceStep,type ScaleMode,type SequenceQuestion,type SequenceState,
} from '../packages/game-core/scaleSequence'
import {ArrowFace,Segment,T,Tap,center,fill,gold,ink,row,spread,useScreen,white} from './ui'
import {translate} from './words'
import {ScaleImage} from './ScaleArt'

const text={
  en:{pair:'Pair',order:'Order',gap:'Gap',tall:'Which is taller?',long:'Which is longer?',
    height:'Tap from shortest to tallest',length:'Tap from shortest to longest',measure:'How wide is the gold gap?',
    cue:'Models · images not to scale',rank:'Your rank → actual',difference:'Difference',error:'Off by',
    check:'Check',next:'Next',again:'Play again',total:'Set',back:'Back',retry:'Retry',loading:'Preparing…',correct:'Exact',undo:'Undo'},
  bs:{pair:'Par',order:'Poredak',gap:'Razmak',tall:'Šta je više?',long:'Šta je duže?',
    height:'Redom od najnižeg',length:'Redom od najkraćeg',measure:'Koliki je zlatni razmak?',
    cue:'Slike nisu u mjerilu',rank:'Tvoj red → tačan',difference:'Razlika',error:'Greška',
    check:'Provjeri',next:'Dalje',again:'Igraj opet',total:'Serija',back:'Nazad',retry:'Ponovi',loading:'Priprema…',correct:'Tačno',undo:'Poništi'},
  hr:{pair:'Par',order:'Poredak',gap:'Razmak',tall:'Što je više?',long:'Što je dulje?',
    height:'Redom od najnižeg',length:'Redom od najkraćeg',measure:'Koliki je zlatni razmak?',
    cue:'Slike nisu u mjerilu',rank:'Tvoj red → točan',difference:'Razlika',error:'Pogreška',
    check:'Provjeri',next:'Dalje',again:'Igraj opet',total:'Serija',back:'Natrag',retry:'Pokušaj',loading:'Priprema…',correct:'Točno',undo:'Poništi'},
  sr:{pair:'Пар',order:'Поређај',gap:'Размак',tall:'Шта је више?',long:'Шта је дуже?',
    height:'Редом од најнижег',length:'Редом од најкраћег',measure:'Колики је златни размак?',
    cue:'Слике нису у размери',rank:'Твој ред → тачан',difference:'Разлика',error:'Грешка',
    check:'Провери',next:'Даље',again:'Играј опет',total:'Серија',back:'Назад',retry:'Понови',loading:'Припрема…',correct:'Тачно',undo:'Поништи'},
}
const aqua='#80F3D8',ivory='#FFF7DD',navy='#0B2342',slate='#C6DFFA'
type Props={seed:number;locale:Locale;onExit:()=>void}

export function ScaleSequence(props:Props){
  return <Studio key={props.seed} {...props}/>
}

function Studio({seed,locale,onExit}:Props){
  const {w,h}=useScreen()
  const [size,resize]=useState({width:w,height:h})
  const [mode,select]=useState<ScaleMode>('pair')
  const [games,save]=useState({pair:freshSequence(),order:freshSequence(),gap:freshSequence()})
  const game=games[mode]
  const deck=useMemo(()=>scaleSequence(seed,mode,game.run),[seed,mode,game.run])
  const c=text[locale]
  const width=Math.min(size.width,900),height=Math.min(size.height,932)
  const side=width>=540 && height<515
  const rail=side?Math.min(316,Math.floor(width*.44)):width
  const short=height<300
  const won=game.scores.length>game.index
  const score=sequenceAverage(game)
  const hud=<View style={{width:rail,paddingHorizontal:6}}>
    <View style={{...spread,height:short?44:50}}>
      <Tap testID="scale-exit" verbatim label={c.back} onPress={onExit} style={{...center,width:44,height:44}}><ArrowFace/></Tap>
      <T verbatim title size={side?16:20} color={white}>{translate(locale,'To Scale')}</T>
      <View style={{...center,minWidth:54,gap:3}}>
        <T verbatim title size={16} color={aqua} testID="scale-turn" style={side?{fontSize:15}:undefined}>
          {won&&game.index===sequenceLength-1?c.total+' '+score:game.index+1+' / '+sequenceLength}
        </T>
        <View style={{...row,gap:3}}>
          {deck.map((_,i)=><View key={i} style={{width:8,height:5,borderRadius:2,backgroundColor:
            i<game.scores.length?(game.scores[i]===100?aqua:game.scores[i]===0?'#FFAB95':ivory):i===game.index?gold:'#557391'}}/>)}
        </View>
      </View>
    </View>
    <View style={{...row,borderRadius:14,backgroundColor:'#071930'}}>
      {scaleModes.map(key=><Segment key={key} verbatim testID={'scale-mode-'+key} active={mode===key}
        label={c[key]} onPress={()=>select(key)} style={{flex:1}}/>)}
    </View>
  </View>
  return <View testID="scale-sequence" onLayout={e=>resize(e.nativeEvent.layout)} style={{flex:1,...center,backgroundColor:navy}}>
    <LinearGradient colors={['#123966','#091B33','#07162B']} style={fill}/>
    <View style={{width,height,...(side?{flexDirection:'row' as const}:{})}}>
      <Turn key={[mode,game.run,game.index].join('/')} {...{hud,side,short,height,rail,locale,game,won}}
        width={side?width-rail:width} q={deck[game.index]}
        update={next=>save(old=>old[mode]===game?{...old,[mode]:next}:old)}/>
    </View>
  </View>
}

type TurnProps={q:SequenceQuestion;locale:Locale;game:SequenceState;won:boolean
  update:(next:SequenceState)=>void;hud:React.ReactNode;side:boolean;short:boolean;width:number;height:number;rail:number}

function Turn({q,locale,game,won,update,hud,side,short,width,height,rail}:TurnProps){
  const {tap,large}=useScreen()
  const c=text[locale],unit=locale==='sr'?' см':' cm'
  const [loaded,mark]=useState(0),[failed,fail]=useState(false),[retry,change]=useState(0)
  const generation=useRef(0)
  const [space,layout]=useState({width,height:side?height:height-258})
  const ready=loaded===(1<<q.pieces.length)-1
  useEffect(()=>{
    if(ready||failed)return
    const timeout=setTimeout(()=>{if(retry===generation.current)fail(true)},8000)
    return ()=>clearTimeout(timeout)
  },[ready,failed,retry])
  const answer=solveSequence(q)
  const last=game.index===sequenceLength-1
  const {move}=game
  const result=sequenceScore(q,move)
  const ask=q.mode==='gap'?c.measure:q.mode==='order'?c[q.axis]:q.axis==='height'?c.tall:c.long
  const diff=q.mode==='gap'?Math.abs(q.span-q.options[move[0]]):Math.abs(specimenCm(q.pieces[0])-specimenCm(q.pieces[1]))
  const note=q.mode==='order'?c.rank:q.mode==='gap'?(diff?c.error+' '+diff+unit:c.correct):c.difference+' '+diff+unit
  function pick(i:number){
    if(won||!ready||failed)return
    update(sequenceStep(game,q,i))
  }
  function advance(){
    if(won){
      update(sequenceStep(game,q,'next'))
    }else if(result!==null && ready && !failed){
      tap(result===100?'great-hit':'pin-lands')
      update(sequenceStep(game,q,'check'))
    }
  }
  const action=failed?c.retry:!ready?c.loading:!won?c.check:last?c.again:c.next
  const main=<View style={{width:rail,paddingHorizontal:8,paddingVertical:short?3:8,gap:6}}>
    <View accessibilityLiveRegion="polite" style={{...center,minHeight:short?36:42}}>
      <T verbatim title size={15} color={won?gold:slate} testID="scale-feedback" lines={2}
        style={short?{fontSize:15,lineHeight:18}:undefined}>
        {failed?({en:'Image unavailable',bs:'Slika nije dostupna',hr:'Slika nije dostupna',sr:'Слика није доступна'})[locale]:won?note+'  '+result+'/100':
          q.mode==='gap'?(move.length?q.options[move[0]]+unit:'? '+unit):q.mode==='pair'||!move.length?c.cue:move.length+' / '+q.pieces.length}
      </T>
    </View>
    <View style={{...row,gap:8}}>
      {!won&&q.mode==='order'&&<Tap verbatim label={c.undo} face="slate" disabled={!move.length} testID="scale-undo"
        onPress={()=>update(sequenceStep(game,q,'undo'))} style={{width:92,height:short?44:52}}>
        <T verbatim title color={white} size={15}>{c.undo}</T>
      </Tap>}
      <Tap raised verbatim label={action} quiet={!won&&!failed} testID={failed?'scale-retry':!won?'scale-check':last?'scale-again':'scale-next'}
        disabled={!failed&&(!ready||(!won&&result===null))} style={{flex:1,height:short?44:52}}
        onPress={failed?()=>{generation.current=retry+1;mark(0);fail(false);change(retry+1)}:advance}>
        <T verbatim title color={ink} size={short?17:19}>{action}</T>
      </Tap>
    </View>
  </View>
  const prompt=<View style={{...center,width:rail,paddingHorizontal:6,minHeight:short?40:52}}>
    <T verbatim title testID="scale-question" size={side?17:20} color={white} lines={2}>{ask}</T>
  </View>
  function image(i:number,size:number){
    return <ScaleImage key={retry+'-'+i} name={'scale/'+chain[q.pieces[i]].id} size={size}
      loaded={()=>{if(generation.current===retry)mark(bits=>bits|(1<<i))}}
      problem={()=>{if(generation.current===retry)fail(true)}}/>
  }
  const gap=8,columns=2
  const cardW=Math.max(100,(space.width-24)/columns)
  const cardH=Math.max(76,Math.min(q.mode==='pair'?410:290,(space.height-16-(q.mode==='order'?gap:0))/(q.mode==='order'?2:1)))
  const small=cardH<150
  const compact=cardH<120
  const max=Math.max(...q.pieces.map(specimenCm))
  const bench=<View testID="scale-bench" onLayout={e=>layout(e.nativeEvent.layout)} style={{flex:1,...center}}>
    {q.mode==='gap'?<Gap {...{q,won,move,unit,image,locale,pick,answer,space}} disabled={won||!ready||failed}/>:
      <View style={{...row,flexWrap:'wrap',width:space.width,gap}}>
        {q.pieces.map((id,i)=>{
          const name=translate(locale,chain[id].name)
          const selected=move.includes(i),rank=move.indexOf(i)+1,correct=answer.indexOf(i)+1
          const right=q.mode==='pair'?correct>0:rank===correct
          const label=won?(q.mode==='pair'?(right?'✓ ':selected?'× ':''):rank+' → '+correct+'  ')+specimenCm(id)+unit:
            q.mode==='order'&&selected?String(rank):selected?'✓':''
          const edge=won?(right?aqua:selected?'#FFAD96':'#81A9D1'):selected?gold:'#5480AB'
          const artSize=Math.floor(Math.min(cardW-12,cardH-(compact?60:small?68:88),230))
          return <Tap key={id} testID={'scale-choice-'+i} verbatim inlaid label={name+' '+label} selected={selected}
            onPress={()=>pick(i)} disabled={won||!ready||failed}
            style={{...center,width:cardW,height:cardH,borderRadius:18,borderWidth:2,borderColor:edge,opacity:1,
              backgroundColor:'#102A49',boxShadow:'0 3px 0 #041228'}}>
            <LinearGradient colors={selected&&!won?['#66452B','#261E27']:['#204A70','#112744']}
              style={{...center,width:cardW-4,height:cardH-4,borderRadius:16}}>
              {q.mode==='pair'&&cardH>180&&<View style={{position:'absolute',top:8,right:8,...center,
                width:32,height:28,borderRadius:9,backgroundColor:'#07193299'}}>
                <T verbatim title size={18} color={ivory}>{q.axis==='height'?'↕':'↔'}</T>
              </View>}
              <View style={{...center,width:artSize,height:artSize}}>
                <View style={{position:'absolute',bottom:artSize*.05,width:artSize*.78,height:artSize*.14,
                  borderRadius:80,backgroundColor:'#07162980',borderColor:'#92C5E344',borderWidth:1}}/>
                {image(i,artSize)}
              </View>
              <T title verbatim color={ivory} size={small?15:17} lines={2}
                style={{maxWidth:cardW-10,...(small?{fontSize:large?16:15,lineHeight:17}:{})}}>{name}</T>
              {won&&<>
                <T title verbatim color={edge} testID={'scale-measure-'+i} size={15} style={{fontSize:small?15:17,lineHeight:small?17:22}}>{label}</T>
                <View style={{width:cardW-24,height:4,borderRadius:2,backgroundColor:'#071528'}}>
                  <View style={{width:(cardW-24)*specimenCm(id)/max,height:4,borderRadius:2,backgroundColor:edge}}/>
                </View>
              </>}
              {!won&&selected&&<View style={{...center,position:'absolute',left:5,top:5,width:28,height:28,borderRadius:14,backgroundColor:gold}}>
                <T verbatim title color={ink} size={16}>{label}</T>
              </View>}
            </LinearGradient>
          </Tap>
        })}
      </View>}
  </View>
  return side?<>{bench}<View style={{width:rail,justifyContent:'space-evenly'}}>{hud}{prompt}{main}</View></>:<>{hud}{prompt}{bench}{main}</>
}

type GapProps={
  q:Extract<SequenceQuestion,{mode:'gap'}>;move:number[];won:boolean;unit:string;locale:Locale
  pick:(i:number)=>void;image:(i:number,size:number)=>React.ReactNode;answer:number[]
  disabled:boolean;space:{width:number;height:number}
}

function Gap({q,move,won,unit,locale,pick,image,answer,disabled,space}:GapProps){
  const id=q.pieces[0],ref=specimenCm(id),name=translate(locale,chain[id].name)
  const tight=space.height<336
  const width=Math.max(230,Math.min(540,space.width-16))
  const artSize=Math.round(Math.min(142,Math.max(42,space.height-(tight?156:218))))
  const pixels=(width-28)/(ref*2.6)
  const band=(n:number,color:string,unknown:boolean)=>
    <View style={{width:width-28,height:tight?30:44,justifyContent:'center'}}>
      <View testID={unknown?'scale-span':'scale-reference'} style={{...row,justifyContent:'space-between',height:tight?24:32,width:n*pixels}}>
        <View style={{position:'absolute',left:0,right:0,height:6,backgroundColor:color,borderRadius:3}}/>
        {[0,1].map(k=><View key={k} style={{height:'100%',width:4,borderRadius:2,backgroundColor:color}}/>)}
        {won&&unknown&&Array.from({length:Math.floor(n/ref)},(_,i)=>
          <View key={i} style={{position:'absolute',left:(i+1)*pixels*ref-1,width:2,height:14,backgroundColor:ivory}}/>)}
      </View>
      {unknown&&won&&<View style={{position:'absolute',left:q.options[move[0]]*pixels-2,height:24,width:4,
        borderRadius:2,backgroundColor:move[0]===answer[0]?aqua:'#FF927F'}}/>}
    </View>
  return <View style={{...center,width,gap:tight?6:14}}>
    <View style={{...center,width,borderRadius:18,backgroundColor:'#153555',borderWidth:1,borderColor:'#5384AC',paddingVertical:tight?4:12}}>
      <View style={{...row,gap:10}}>
        {image(0,artSize)}
        <View style={{maxWidth:width-artSize-28}}>
          <T verbatim title color={white} size={16} lines={2}>{name}</T>
          <T verbatim title color={aqua} size={18}>{ref+unit}</T>
        </View>
      </View>
      {band(ref,aqua,false)}
      {band(q.span,gold,true)}
      <T verbatim testID="scale-span-value" title size={16} color={gold}>{won?q.span+unit:'? '+unit}</T>
    </View>
    <View style={{...row,gap:5,width}}>
      {q.options.map((v,i)=>{
        const chosen=move[0]===i,right=won&&answer[0]===i
        return <Tap key={i} testID={'scale-choice-'+i} verbatim label={(right?'✓ ':chosen&&won?'× ':'')+v+unit}
          selected={chosen} disabled={disabled} onPress={()=>pick(i)} face={right?'gold':chosen&&won?'danger':chosen?'blue':'slate'}
          style={{...center,flex:1,height:tight?46:58,opacity:1,borderRadius:14,
            borderWidth:chosen||right?2:0,borderColor:right?aqua:chosen&&won?'#FFAB95':gold}}>
          <T verbatim title color={right?aqua:chosen&&won?'#FFD2C2':white} size={15} style={{fontSize:15}}>{v+unit}</T>
          {won&&(chosen||right)&&<T verbatim title size={15} color={right?aqua:'#FFD2C2'} style={{lineHeight:16}}>{right?'✓':'×'}</T>}
        </Tap>
      })}
    </View>
  </View>
}
