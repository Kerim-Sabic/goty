import React,{useEffect,useRef,useState} from 'react'
import {View,type GestureResponderEvent} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {Locale} from '../packages/game-core/common'
import {beatCount,maxClockMs,maxInterval,minInterval,recallReview,recallRound,wrapKey,
  trainAttempts,trainBeat,trainRestartMs,turnStep,type Turn,type TurnPhase,
  type RecallKind,type RecallMove} from '../packages/game-core/recallTrial'
import {T,Tap,center,row,ink,useScreen} from './ui'

type Props={kind:RecallKind,seed:number,locale:Locale,move?:unknown,submit:(move:unknown)=>void,calm:boolean}
type Review=NonNullable<ReturnType<typeof recallReview>>
const gold='#ffd36c',mint='#74ffe4',ivory='#fff7e2',coral='#ff9988'
const en={
  start:'Start',again:'Again',stop:'Stop',lock:'Lock in',tap:'Tap',watch:'Watch',tempo:'Watch five beats',echo:'Tap the same beat',
  duration:'Stop after',memory:'Remember the lights',pick:'Light the same tiles',rotation:'Remember the key',turn:'Match the key',
  left:'Turn left',right:'Turn right',actual:'You',goal:'Target',error:'Off by',jitter:'Jitter',miss:'Misplaced',retry:'Try again'
}
const text:Record<Locale,typeof en>={
  en,
  bs:{start:'Počni',again:'Ponovi',stop:'Stani',lock:'Potvrdi',tap:'Kucni',watch:'Prati',tempo:'Prati pet otkucaja',echo:'Ponovi ritam',
    duration:'Stani nakon',memory:'Zapamti svjetla',pick:'Upali ista polja',rotation:'Zapamti položaj',turn:'Vrati ključ u položaj',
    left:'Okreni ulijevo',right:'Okreni udesno',actual:'Ti',goal:'Cilj',error:'Greška',jitter:'Kolebanje',miss:'Pogrešno',retry:'Pokušaj opet'},
  hr:{start:'Počni',again:'Ponovi',stop:'Stani',lock:'Potvrdi',tap:'Kucni',watch:'Prati',tempo:'Prati pet otkucaja',echo:'Ponovi ritam',
    duration:'Stani nakon',memory:'Zapamti svjetla',pick:'Upali ista polja',rotation:'Zapamti položaj',turn:'Vrati ključ u položaj',
    left:'Okreni ulijevo',right:'Okreni udesno',actual:'Ti',goal:'Cilj',error:'Pogreška',jitter:'Kolebanje',miss:'Pogrešno',retry:'Pokušaj opet'},
  sr:{start:'Почни',again:'Понови',stop:'Стани',lock:'Потврди',tap:'Куцни',watch:'Прати',tempo:'Прати пет откуцаја',echo:'Понови ритам',
    duration:'Стани након',memory:'Запамти светла',pick:'Упали иста поља',rotation:'Запамти положај',turn:'Врати кључ у положај',
    left:'Окрени улево',right:'Окрени удесно',actual:'Ти',goal:'Циљ',error:'Грешка',jitter:'Колебање',miss:'Погрешно',retry:'Покушај опет'}
}
function seconds(ms:number,locale:Locale){
  return (ms/1000).toFixed(ms%100===0?1:3).replace('.',locale==='en'?'.':',')+' s'
}
function Stats({result:r,locale}:{result:Review,locale:Locale}){
  const w=text[locale]
  const fmt=(v:number)=>r.kind==='duration'?seconds(v,locale):r.kind==='rotation'?v+'°':
    String(Math.round(v*100)/100).replace('.',locale==='en'?'.':',')+' ms'
  const rows=r.kind==='memory'?
    [w.actual+'  '+(r.target.length-r.error)+' / '+r.target.length,w.goal+'  '+r.target.length,w.miss+'  '+r.error]:
    [w.actual+'  '+fmt(r.actual),w.goal+'  '+fmt(r.target),w.error+'  '+fmt(r.error),
      ...(r.kind==='tempo'?[w.jitter+'  '+fmt(r.jitter)]:[])]
  return <View testID="recall-readout" accessibilityLiveRegion="polite" style={{gap:3}}>
    {rows.map((s,i)=><T verbatim key={i} size={15} color={[gold,mint,ivory,ivory][i]}>{s}</T>)}
  </View>
}

// The bow and single offset tooth remove the 180-degree ambiguity of a plain hand.
function Key({size:d,degrees,color,ghost=false}:{size:number,degrees:number,color:string,ghost?:boolean}){
  const shaft=.045*d
  return <View style={{position:'absolute',width:d,height:d,...center,transform:[{rotate:degrees+'deg'}]}}>
    <View style={{position:'absolute',top:d*.28,height:d*.55,width:shaft,backgroundColor:color,borderRadius:shaft}}/>
    <View style={{position:'absolute',top:d*.72,left:d*.5,width:d*.115,height:d*.064,backgroundColor:color,borderRadius:3}}/>
    <View style={{position:'absolute',top:d*.115,width:d*.207,height:d*.207,borderWidth:shaft,
      borderColor:color,borderRadius:d,...center}}>
      {!ghost&&<View style={{width:d*.066,height:d*.066,backgroundColor:ivory,transform:[{rotate:'45deg'}]}}/>}
    </View>
  </View>
}
function Dial({size:d,degrees,target,onTurn}:{size:number,degrees?:number,target?:number,onTurn?:(n:number)=>void}){
  // Track the gesture from grant to release. The final pointer counts, and a
  // cancelled gesture returns the key to where it was before the touch began.
  const turn=useRef<Turn>({angle:degrees??0,start:null})
  const step=(phase:TurnPhase)=>(e:GestureResponderEvent)=>{
    const x=e.nativeEvent.locationX-d/2,y=e.nativeEvent.locationY-d/2
    const point=phase!=='terminate'&&Number.isFinite(x)&&Number.isFinite(y)&&Math.hypot(x,y)>d*.1?
      Math.atan2(x,-y)*180/Math.PI:null
    const base=phase==='grant'?{angle:degrees??0,start:null}:turn.current
    const next=turnStep(base,phase,point)
    turn.current=next
    if(onTurn&&(next.angle!==base.angle||phase==='terminate'))onTurn(next.angle)
  }
  return <View style={{width:d,height:d}} onStartShouldSetResponder={()=>!!onTurn}
    onResponderGrant={step('grant')} onResponderMove={step('move')}
    onResponderRelease={step('release')} onResponderTerminate={step('terminate')}>
    <View pointerEvents="none" style={{...center,width:d,height:d,borderRadius:d/2,backgroundColor:'#0d2443'}}>
      {Array.from({length:24},(_,i)=><View key={i} style={{position:'absolute',height:d*.95,
        transform:[{rotate:(i*15)+'deg'}]}}>
        <View style={{height:d*(i%3?.027:.054),width:i%3?2:4,backgroundColor:i%3?'#5685a3':ivory,borderRadius:2}}/>
      </View>)}
      {degrees!==undefined&&<Key size={d} degrees={degrees} color={gold}/>}
      {target!==undefined&&<Key size={d} degrees={target} color={mint} ghost/>}
      <View style={{backgroundColor:'#123658',borderColor:ivory,borderWidth:2,width:d*.123,height:d*.123,borderRadius:d}}/>
    </View>
  </View>
}

function Tiles({size,lit,answer,toggle}:{size:number,lit:number[],answer?:number[],toggle?:(i:number)=>void}){
  return <View style={{gap:4}}>
    {[0,1,2].map(y=><View key={y} style={{...row,gap:4}}>
      {[0,1,2,3].map(x=>{
        const i=4*y+x,chosen=lit.includes(i),hit=answer?.includes(i)
        const color=answer?hit?mint:chosen?coral:null:chosen?gold:null
        const glyph=answer&&hit&&!chosen?'○':answer&&chosen&&!hit?'×':'◆'
        const face=<View style={{...center,width:size,height:size,borderRadius:size*.21,borderWidth:2,
          backgroundColor:color??'#123153',borderColor:color?ivory:'#426389'}}>
          {color&&<T verbatim size={size*.49} color={ink}>{glyph}</T>}
        </View>
        return toggle?<Tap key={i} testID={'recall-cell-'+i} verbatim label={String.fromCharCode(65+y)+(x+1)}
          selected={chosen} style={{width:size,height:size}} onPress={()=>toggle(i)}>{face}</Tap>:
          <View key={i}>{face}</View>
      })}
    </View>)}
  </View>
}

// Align first taps, not the last. The spacing of every subsequent pair exposes
// alternating long and short intervals even when the average is perfect.
function Pulse({width,height,n,echo,still,result}:{
  width:number,height:number,n:number,echo:boolean,still:boolean,result?:Review
}){
  if(result?.kind==='tempo'){
    const times=[0]
    for(const value of result.intervals)times.push(times[times.length-1]+value)
    const expected=times.map((_,i)=>result.target*i)
    const span=Math.max(times[beatCount-1],expected[beatCount-1])
    const length=width*.79
    const radius=Math.min(11,height*.085)
    return <View style={{...center,gap:height*.165}}>
      {[times,expected].map((beats,i)=><View key={i} style={{width:length,height:radius*2,justifyContent:'center'}}>
        <View style={{height:3,backgroundColor:'#50799b'}}/>
        {beats.map((time,j)=><View key={j} style={{position:'absolute',left:length*time/span-radius,
          width:radius*2,height:radius*2,borderRadius:radius,borderColor:ink,borderWidth:2,backgroundColor:i?mint:gold}}/>)}
      </View>)}
    </View>
  }
  const d=Math.min(width/6.5,height*.42,86)
  return <View style={{...center,gap:10}}>
    <View style={{...row,gap:d*.18}}>
      {Array.from({length:beatCount},(_,i)=>{
        const lit=echo||still?i<n:i===n-1
        return <View key={i} style={{...center,width:d,height:d,borderRadius:d/2,
          borderColor:lit?ivory:'#50799b',borderWidth:2,backgroundColor:lit?echo?gold:mint:'#0d2343'}}>
          <View style={{height:d*.35,width:d*.35,borderRadius:3,backgroundColor:lit?ink:'#446184',
            transform:[{rotate:'45deg'}]}}/>
        </View>
      })}
    </View>
  </View>
}

type Phase='idle'|'show'|'input'|'expired'
export function RecallTrial(props:Props){
  return <Round {...props} key={props.kind+'-'+props.seed}/>
}
function Round({kind,seed,locale,move,submit,calm}:Props){
  const w=text[locale]
  const screen=useScreen()
  const still=screen.reduced||calm||screen.calm
  const cue=useRef(screen.tap)
  cue.current=screen.tap
  const board=React.useMemo(()=>recallRound(kind,seed),[kind,seed])
  const [area,setArea]=useState({width:0,height:0})
  const [phase,setPhase]=useState<Phase>('idle')
  const [run,setRun]=useState(0)
  const [n,setN]=useState(0)
  const [cells,setCells]=useState<number[]>([])
  const [angle,setAngle]=useState(0)
  const elapsed=useRef<number[]>([])
  const sent=useRef(false)
  const done=move!==undefined
  const result=done?recallReview(kind,seed,move):null
  const idle=phase==='idle'||phase==='expired'
  const input=phase==='input'&&!done
  const showing=phase==='show'&&!done
  const begin=()=>{
    if(done||sent.current)return
    elapsed.current=kind==='duration'?[performance.now()]:[]
    setN(0)
    setCells([])
    setAngle(0)
    setPhase(kind==='duration'?'input':'show')
    setRun(x=>x+1)
  }
  // Deadlines are anchored to the first shown beat, so JS timer error does not
  // accumulate. A beat shown off its slot (a dropped frame, a busy thread, a
  // background tab) distorts the rhythm to copy: the train is discarded and
  // replayed from the first beat after a pause, never caught up, and after
  // trainAttempts distorted trains the round asks for a manual retry.
  useEffect(()=>{
    if(done||!run||phase!=='show')return
    if(board.kind==='duration')return
    if(board.kind!=='tempo'){
      const delay=board.kind==='memory'?1400+board.cells.length*150:1750
      const id=setTimeout(()=>setPhase('input'),delay+(still?850:0))
      return ()=>clearTimeout(id)
    }
    const period=board.period
    let id:ReturnType<typeof setTimeout>
    let shown:number[]=[]
    let attempts=1
    const play=()=>{
      const i=shown.length,now=performance.now()
      const remaining=i?shown[0]+i*period-now:0
      if(remaining>0){id=setTimeout(play,Math.ceil(remaining));return}
      if(trainBeat(period,shown,now)==='restart'){
        shown=[]
        setN(0)
        if(++attempts>trainAttempts){setPhase('expired');return}
        id=setTimeout(play,trainRestartMs)
        return
      }
      shown.push(now)
      if(!still)cue.current('score-tick',1)
      setN(i+1)
      if(i+1===beatCount){
        id=setTimeout(()=>{setN(0);setPhase('input')},180)
      }else play()
    }
    id=setTimeout(play,250)
    return ()=>clearTimeout(id)
  },[board,done,phase,run,still])

  useEffect(()=>{
    if(!input||kind!=='duration')return
    const id=setTimeout(()=>setPhase('expired'),maxClockMs+1)
    return ()=>clearTimeout(id)
  },[input,kind,run])

  const finish=(m:RecallMove)=>{
    if(!input||sent.current)return
    sent.current=true
    submit(m)
  }
  const act=()=>{
    if(!input||sent.current)return
    if(board.kind==='memory'){
      if(cells.length===board.cells.length)finish({cells})
    }else if(board.kind==='rotation')finish({degrees:angle})
    else if(board.kind==='duration'){
      const ms=Math.floor(performance.now()-elapsed.current[0])
      if(ms>maxClockMs)setPhase('expired')
      else if(ms>=1)finish({ms})
    }else{
      const now=performance.now(),t=elapsed.current
      if(t.length&&now-t[t.length-1]<minInterval)return
      if(t.length&&now-t[t.length-1]>maxInterval)t.length=0
      t.push(now)
      if(!still)cue.current('score-tick',1)
      setN(t.length)
      if(t.length===beatCount){
        const times=t.map(x=>Math.floor(x-t[0]))
        finish({intervals:times.slice(1).map((x,i)=>x-times[i])})
      }
    }
  }

  const side=area.width>=480&&area.height<380
  const panel=side?Math.min(300,area.width*.412):Math.min(420,area.width-16)
  const width=Math.floor(Math.min(620,side?area.width-panel-24:area.width-16))
  const height=Math.floor(Math.min(width,side?area.height-8:area.height-(done?156:kind==='rotation'?196:150)))
  const dial=Math.min(width,height)-8
  const tile=Math.floor(Math.min((width-20)/4,(height-16)/3))
  const active=board.kind==='memory'&&cells.length===board.cells.length
  const message=phase==='expired'?w.retry:input?
    board.kind==='tempo'?w.echo:board.kind==='rotation'?w.turn:board.kind==='memory'?
      w.pick+'  '+cells.length+'/'+board.cells.length:w.duration+' '+seconds(board.ms,locale):
    board.kind==='duration'?w.duration+' '+seconds(board.ms,locale):w[kind]
  const action=idle?w.start:showing?w.watch:kind==='tempo'?w.tap:kind==='duration'?w.stop:w.lock
  const ready=input&&(kind!=='memory'||active)
  const toggle=(i:number)=>{
    if(board.kind==='memory')setCells(current=>current.includes(i)?current.filter(v=>v!==i):
      current.length>=board.cells.length?current:[...current,i].sort((a,b)=>a-b))
  }
  const turn=(id:string,d:number)=><Tap testID={'recall-'+id} face="blue" verbatim
    label={(d<0?w.left:w.right)+' '+Math.abs(d)+'°'} style={{flex:1,height:44}}
    onPress={()=>setAngle(a=>wrapKey(a+d))}>
    <T verbatim title size={16} color={ivory}>{(d<0?'−':'+')+Math.abs(d)+'°'}</T>
  </Tap>

  return <View style={{flex:1,...center,flexDirection:side?'row':'column',gap:side?8:14}}
    onLayout={({nativeEvent:{layout:{width,height}}})=>setArea({width,height})}>
    {height>0&&width>0&&<>
      <View testID="instinct-board" style={{width,height,borderRadius:18,overflow:'hidden'}}>
        <LinearGradient colors={['#184864','#143455','#101f3e']} style={{flex:1,...center}}>
          {board.kind==='memory'&&<Tiles size={tile}
            lit={result?.kind==='memory'?result.actual:showing?board.cells:cells}
            answer={result?.kind==='memory'?result.target:undefined} toggle={input?toggle:undefined}/>}
          {board.kind==='rotation'&&<Dial size={dial}
            degrees={result?.kind==='rotation'?result.actual:showing?board.degrees:input?angle:undefined}
            target={result?.kind==='rotation'?result.target:undefined} onTurn={input?setAngle:undefined}/>}
          {board.kind==='tempo'&&<Pulse width={width} height={height} n={done?beatCount:n}
            echo={input||done} still={still} result={result??undefined}/>}
          {board.kind==='duration'&&
            <View style={{...center,borderRadius:dial/2,width:dial,height:dial,borderWidth:3,
              borderColor:done?mint:input?gold:'#608aa3',backgroundColor:'#0b203a'}}>
              <View style={{...center,borderRadius:dial/2,width:dial*.87,height:dial*.87,borderWidth:1,borderColor:'#38738b'}}>
                <T verbatim title size={Math.min(52,dial*.213)} color={done?mint:ivory}>{input?'?':seconds(board.ms,locale)}</T>
              </View>
            </View>}
        </LinearGradient>
      </View>
      <View style={{width:panel,gap:side?6:12}}>
        {result?<Stats result={result} locale={locale}/>:!done&&<>
          <View accessibilityLiveRegion="polite" testID="recall-readout">
            <T verbatim title size={side?16:19} color={ivory}>{message}</T>
          </View>
          {kind==='rotation'&&input&&<View style={{...row,gap:5}}>
            {turn('back',-30)}{turn('left',-1)}{turn('right',1)}{turn('forward',30)}
          </View>}
          <View style={{...row,gap:6}}>
            {!idle&&kind!=='duration'&&<Tap face="blue" verbatim testID="recall-replay" label={w.again}
              disabled={showing} onPress={begin} style={{flex:1,height:side?48:56}}>
              <T verbatim title size={16} color={ivory}>{w.again}</T>
            </Tap>}
            <Tap raised quiet={kind==='tempo'||kind==='duration'} verbatim label={action}
              testID={idle?'recall-start':'instinct-submit'} disabled={!idle&&!ready}
              style={{flex:1.15,height:side?48:56}} onPress={idle?begin:act}>
              <T verbatim title size={17} color={ink}>{action}</T>
            </Tap>
          </View>
        </>}
      </View>
    </>}
  </View>
}
