import React, {useEffect, useLayoutEffect, useMemo, useState} from 'react'
import {BackHandler, Platform, ScrollView, View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {Canvas, DashPathEffect, Path} from '@shopify/react-native-skia'
import type {Locale} from '../packages/game-core/common'
import type {HslColor, PerfectMove, PerfectMoves, Point} from '../packages/game-core/perfect'
import {
  generatePrecision, precisionEvaluation, precisionReview,
  type PrecisionTest, type PracticeEvaluation,
} from '../packages/game-core/precision'
import {Back, navy} from './Chrome'
import {PracticeBench, practiceFeedback, practiceHeading} from './Perfect'
import {precisionText} from './PrecisionCopy'
import {SkyWorld} from './Realms'
import {CTA, Pic, T, Tap, center, fill, gold, ink, row, spread, useScreen, white} from './ui'

function path(points: Point[], size: number) {
  return points.map(({x,y},i)=>(i?'L':'M')+(size*x).toFixed(2)+' '+(size*y).toFixed(2)).join(' ')
}

function swatch(c: HslColor) {
  return 'hsl('+c.h+','+c.s+'%,'+c.l+'%)'
}

// A single geometry list keeps web and native reviews in the same coordinates.
// The cards are static. WebKit can delay an entire row of new WebGL surfaces
// when returning from a retry, so the web review uses inline vector paths.
type Stroke={curve:string;color:string;width:number;dash?:boolean}
function Sample({t,m,d,mark}: {t: PrecisionTest; m: PerfectMove; d: number; mark: PracticeEvaluation}) {
  const accent = '#6AF6D1'
  const strokes:Stroke[]=[]
  const add=(curve:string,color:string,width:number,dash=false)=>strokes.push({curve,color,width,dash})
  const ring=(x:number,y:number,r:number,color:string,width:number,dash=false)=>{
    const arc=' A '+r+' '+r+' 0 1 0 '
    add('M '+(x-r)+' '+y+arc+(x+r)+' '+y+arc+(x-r)+' '+y+' Z',color,width,dash)
  }
  const hand=(deg:number,color:string,width:number)=>{
    const a=deg*Math.PI/180
    add(path([{x:.5,y:.5},{x:.5+.4*Math.cos(a),y:.5-.4*Math.sin(a)}],d),color,width)
  }
  if(t.kind==='circle' && m.kind==='circle'){
    ring(d*t.guideCenter.x,d*t.guideCenter.y,d*t.targetRadius,accent,2,true)
    add(path(m.points,d),white,1.8)
  }
  if(t.kind==='stopwatch' && m.kind==='stopwatch'){
    ring(d/2,d/2,d*.435,'#8498B4',1.5)
    hand(90-.006*t.targetMs,accent,4)
    hand(90-.006*m.stoppedMs,gold,2)
    ring(d/2,d/2,3,white,0)
  }
  if(t.kind==='slice' && m.kind==='slice' && mark.kind==='slice'){
    // The stroke and ideal cut have already been translated into polygon space.
    const outline=path(t.vertices,d)+' Z'
    add(outline,'#D28557',0)
    add(outline,'#FEC791',1.5)
    add(path([m.a,m.b],d),white,2)
    add(path([mark.idealLine.a,mark.idealLine.b],d),gold,2,true)
  }
  if(t.kind==='angle' && m.kind==='angle'){
    hand(t.playerBaseDeg,white,2)
    hand(t.playerBaseDeg+t.targetDeg,accent,4)
    hand(t.playerBaseDeg+m.angleDeg,gold,2)
    ring(d/2,d/2,3,white,0)
  }
  return <View testID={'precision-sample-'+t.kind} accessible={false} importantForAccessibility="no-hide-descendants"
    style={{width:d,height:d,backgroundColor:ink,borderRadius:12,overflow:'hidden'}}>
    {t.kind==='color' && m.kind==='color' ? <View style={{...row,flex:1}}>
      <View style={{flex:1,height:d,backgroundColor:swatch(t.target)}}/>
      <View style={{flex:1,height:d,backgroundColor:swatch(m.guess)}}/>
    </View> : Platform.OS==='web' ?
      <svg width={d} height={d} aria-hidden="true" focusable="false">
        {strokes.map(({curve,color,width,dash},i)=><path key={i} d={curve} fill={width?'none':color}
          stroke={width?color:'none'} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"
          strokeDasharray={dash?'2 3':undefined}/>)}
      </svg> :
      <Canvas style={{width:d,height:d}} pointerEvents="none">
        {strokes.map(({curve,color,width,dash},i)=><Path key={i} path={curve} color={color}
          style={width?'stroke':'fill'} strokeWidth={width} strokeCap="round" strokeJoin="round">
          {dash && <DashPathEffect intervals={[2,3]}/>}
        </Path>)}
      </Canvas>}
  </View>
}

type Props={locale: Locale; back: ()=>void; keyboard: React.RefObject<boolean>}

export function PrecisionPractice(props: Props) {
  return <View style={{flex:1,backgroundColor:navy}}>
    <SkyWorld world={2} flight={false}/>
    <LinearGradient pointerEvents="none" colors={['#0D203BCF','#0D203B11','#0D203B47']} style={fill}/>
    <Workshop {...props}/>
  </View>
}

function Workshop({locale,back,keyboard}: Props) {
  const {w,h,calm,large}=useScreen()
  const [seed,deal]=useState(()=>Date.now()>>>0)
  const board=useMemo(()=>generatePrecision(seed,calm),[seed,calm])
  const [moves,record]=useState<PerfectMoves>()
  const [retry,repeat]=useState<number>()
  const [last,report]=useState<PracticeEvaluation>()
  const review=useMemo(()=>moves && precisionReview(seed,calm,moves),[seed,calm,moves])
  const compact=w<360 || h<710 || (large && w<400)
  const word=(name:Parameters<typeof precisionText>[1])=>precisionText(locale,name)

  useEffect(()=>{
    if(Platform.OS!=='web')return
    const key=(e:KeyboardEvent)=>{if(e.key==='Enter'||e.key===' '||e.key==='Tab')keyboard.current=true}
    const touch=()=>{keyboard.current=false}
    window.addEventListener('keydown',key,true)
    window.addEventListener('pointerdown',touch,true)
    return ()=>{
      window.removeEventListener('keydown',key,true)
      window.removeEventListener('pointerdown',touch,true)
    }
  },[keyboard])
  useEffect(()=>{
    if(retry==null)return
    const sub=BackHandler.addEventListener('hardwareBackPress',()=>{repeat(undefined);return true})
    return ()=>sub.remove()
  },[retry])
  useLayoutEffect(()=>{
    if(Platform.OS!=='web' || !review || retry!=null)return
    const target=document.querySelector<HTMLElement>('[data-testid="precision-retry"]')
    if(last)target?.scrollIntoView({block:'nearest'})
    if(keyboard.current)target?.focus()
  },[review,retry,last,keyboard])

  if(!review || !moves || retry!=null) {
    const backToMarks=()=>repeat(undefined)
    return <View testID="precision-practice" style={{flex:1}}>
      <PracticeBench key={[seed,calm,retry??'all'].join('/')} locale={locale}
        exit={retry==null?back:backToMarks} finish={record} practice={{board,retry,keyboard,record:move=>{
          if(retry==null)return
          report(precisionEvaluation(board.tests[retry],move))
          backToMarks()
        }}}/>
    </View>
  }

  const weakest=review.marks.reduce((lo,m,i,a)=>m.score<a[lo].score?i:lo,0)
  const again=()=>{
    report(undefined)
    record(undefined)
    const fresh=Date.now()>>>0
    deal(previous=>fresh===previous?(previous+1)>>>0:fresh)
  }
  return <View testID="precision-review" style={{flex:1}}>
    <View style={{width:Math.min(520,w),flex:1,alignSelf:'center',padding:compact?8:15,gap:compact?6:12}}>
      <View style={{...spread,gap:6}}>
        <Back testID="precision-back" onPress={back}/>
        <T title verbatim color={white} size={compact?17:25}
          style={{flexShrink:1,textShadowColor:navy,textShadowOffset:{width:0,height:2},textShadowRadius:4}}>
          {word('title')}
        </T>
        <Pic name="games/stopwatch" size={44}/>
      </View>
      <View style={{...center,borderRadius:17,padding:compact?7:15,backgroundColor:navy}}>
        <View style={{...row,gap:9}}>
          <T verbatim title color={white} size={compact?17:22}>{word('first')}</T>
          <T verbatim title testID="precision-score" size={compact?24:33} color={gold}>{review.score}/100</T>
        </View>
        <T verbatim size={15} color={white}>{word('scored')}</T>
      </View>
      <ScrollView testID="precision-list" tabIndex={0} contentContainerStyle={{flexGrow:1,gap:compact?6:10,paddingBottom:6}}>
        {review.marks.map((mark,i)=>{
          const t=review.tests[i],selected=i===weakest
          const heading=practiceHeading(t,locale)
          return <View key={t.kind} testID={'precision-row-'+t.kind} style={{
            borderRadius:15,padding:compact?7:12,gap:6,backgroundColor:'#102B4A',
            borderColor:selected?gold:'#365475',borderWidth:2,
          }}>
            <View style={{...row,gap:compact?7:12}}>
              <Sample t={t} m={moves.tests[i]} mark={mark} d={compact?46:62}/>
              <View style={{flex:1,gap:3}}>
                <View style={{...spread,gap:4}}>
                  <T verbatim title style={{textAlign:'left',flexShrink:1}} size={compact?16:19} color={white}>{heading}</T>
                  <T verbatim title testID={'precision-mark-'+i} size={compact?17:21} color={gold}>{mark.score}</T>
                </View>
                <T verbatim style={{textAlign:'left'}} size={15} color="#D3E9F5">{practiceFeedback(mark,locale)}</T>
              </View>
            </View>
            {selected && <>
              {last && <View testID="precision-latest" accessibilityLiveRegion="polite" style={{padding:6,borderRadius:9,backgroundColor:ink}}>
                <T verbatim title color="#6AF6D1" size={16}>{word('last')} · {last.score}/100</T>
                <T verbatim color={white} size={15}>{practiceFeedback(last,locale)}</T>
              </View>}
              <View style={{...row,gap:8}}>
                <View accessibilityLabel={word('twice')} style={{width:compact?46:62,...center}}>
                  <T verbatim title size={20} color={gold}>×2</T>
                </View>
                <Tap face="blue" testID="precision-retry" verbatim label={word('retry')+' · '+heading}
                  style={{flex:1,minHeight:44,...center}} onPress={()=>repeat(i)}>
                  <T verbatim title color={white} size={16}>{word('retry')}</T>
                </Tap>
              </View>
            </>}
          </View>
        })}
      </ScrollView>
      <View style={{gap:4}}>
        <T size={15} verbatim color={white} style={{alignSelf:'center',backgroundColor:navy,borderRadius:9,paddingHorizontal:12,paddingVertical:2}}>{word('noReward')}</T>
        <CTA testID="precision-again" size={19} style={{minHeight:52}} onPress={again} label={word('again')}/>
      </View>
    </View>
  </View>
}
