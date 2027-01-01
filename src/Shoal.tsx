import React,{memo,useLayoutEffect,useRef,useState} from 'react'
import {AppState,Platform,View} from 'react-native'
import {Skia,SkiaPictureView,type SkPath,type SkPicture} from '@shopify/react-native-skia'

type Props={width:number,height:number,depth:number,still:boolean}
type Part=(path:string,color:string,alpha?:number,x?:number,y?:number,sx?:number,sy?:number,sweep?:number)=>void
type Body=(part:Part,phase:number)=>void
type Swim=(body:Body,x:number,y:number,size:number,dir:number,pitch:number,phase:number,opacity:number)=>void
type Ink=(path:string,color:string,alpha:number,a:number,b:number,c:number,d:number,x:number,y:number)=>void

// Local coordinates face right. Attach the fork at the end of the spine,
// shortening its projection as the tail swings towards or away from us.
const fork='M4 -3 Q-7 -4 -24 -17 Q-23 -6 -15 0 Q-23 7 -24 16 Q-6 5 4 3Z'
function tail(part:Part,color:string,phase:number,x:number){
  const beat=Math.sin(phase)
  part(fork,color,1,x,0,1-.34*beat*beat,1,.24*beat)
}

// Threadfin butterflyfish. A long pennant and a false eye near the tail
// distinguish the reef school even in silhouette.
function reef(p:Part,phase:number){
  tail(p,'#F8A349',phase,-26)
  p('M-26 -4 Q-24 -19 -38 -35 Q-27 -25 -16 -24 C5 -34 26 -16 32 -4 L44 1 31 7 Q6 31 -18 24 Q-26 22 -26 4Z','#EA793E')
  p('M-25 -4 Q-21 -16 -30 -26 Q-18 -18 -7 -24 Q17 -24 32 -4 L43 1 29 6 Q1 26 -22 13 L-25 4Z','#FFCD69')
  p('M-9 -22 Q1 -9 -9 17 Q5 19 18 11 Q26 -4 13 -19 Q2 -25 -9 -22Z','#FFF1C6')
  p('M12 -19 Q24 -14 28 -8 Q31 1 23 9 L13 14 Q22 -2 12 -19Z M-20 -11 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0','#123954')
  p('M-19 -20 Q3 -32 24 -9 Q3 -25 -19 -20Z M24 -4 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0','#FFFBDF')
  p('M0 0 Q-8 -2 -20 7 Q-5 12 0 0Z','#C36937',.82,11,2,1,.78+.3*Math.cos(phase),.16*Math.sin(phase))
}

function fry(p:Part,phase:number){
  tail(p,'#073552',phase,-24)
  p('M-25 -3 Q-9 -6 -12 -16 L3 -11 Q27 -16 44 0 Q20 14 1 10 L-11 14 -6 8 -25 3Z','#063451')
  p('M-16 -3 Q15 -18 37 -3 Q14 -9 -16 -3Z','#8ADFE6',.72)
}

// Bank on the downstroke. The near wing cups a little later than the far
// wing, and the tip of the whip follows the body's roll.
function ray(p:Part,phase:number){
  const lift=Math.sin(phase),cup=Math.sin(phase-.52)
  p('M3 -3 C-17 -6 -32 8 -58 -3 Q-39 9 -16 3 L3 2Z','#103355',1,-18,0,1,1,.14*Math.sin(phase-1.15))
  p('M-25 -2 C-9 -9 -22 -34 -35 -43 Q3 -39 24 -7 L34 0Z','#144367',1,0,0,1,.7+.28*lift)
  p('M-26 0 Q-3 -22 27 -10 Q36 -9 46 -16 Q45 -9 39 -6 L46 1 Q36 12 15 12 Q-11 11 -26 0Z','#0D2B4A')
  p('M-18 0 Q4 4 24 -3 L41 -2 Q34 7 20 7 Q-4 10 -18 0Z','#8ED8D9')
  p('M-24 1 Q1 -16 32 -6 C21 7 -3 35 -37 39 Q-11 11 -24 1Z','#1B5378',1,0,0,1,.72-.32*cup)
  p('M-36 39 Q-12 34 21 4 Q-7 35 -36 39Z M-8 3 l4 -2 3 2 -4 2Z M1 11 l4 -2 3 2 -4 2Z M-15 17 l4 -2 3 2 -4 2Z M-19 25 l3 -2 3 2 -3 2Z',
    '#93DBE7',.85,0,0,1,.72-.32*cup)
  p('M-14 -6 Q7 -18 31 -9 Q4 -12 -14 -6Z M30 -6 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0','#B8F6EA')
}

function lantern(p:Part,phase:number){
  tail(p,'#4179A3',phase,-26)
  p('M-27 -3 L-9 -10 -14 -17 5 -13 Q34 -22 44 0 L32 1 43 4 Q33 21 6 14 L-7 19 -3 12 -27 3Z','#081939')
  p('M-23 -3 Q17 -25 39 -6 Q21 -16 -23 -3Z M-4 11 Q21 16 39 5 Q24 22 -4 11Z','#4DAACB')
  p('M0 0 Q-6 2 -16 15 Q0 12 0 0Z','#335C8E',1,16,2,1,.9+.2*Math.sin(phase))
  p('M20 -4 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0 M-18 2 L14 5 27 4 21 10 -10 8Z','#56FFF1',.17)
  p('M22 -4 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 M-16 4 h3 v3 h-3Z M-6 6 h3 v3 h-3Z M5 7 h3 v3 h-3Z M16 6 h3 v3 h-3Z',
    '#8FFFF1',.84+.14*Math.sin(phase*.42))
  p('M26 -4 a2.8 2.8 0 1 0 5.6 0 a2.8 2.8 0 1 0 -5.6 0','#102548')
}

function ease(x:number){
  const u=Math.max(0,Math.min(1,x))
  return u*u*(3-2*u)
}

// Only the two open-water lanes need a drawing surface. Coordinates below
// are relative to the full view so changing aspect never stretches a fish.
const top=.10,band=.70
function school(w:number,h:number,z:number,time:number,swim:Swim){
  const unit=Math.min(w,.98*h,560),margin=.22*unit,span=w+2*margin
  const middle=ease((z-95)/90),deep=ease((z-295)/90)
  function pass(body:Body,dir:number,speed:number,lane:number,opacity:number,beat:number){
    return (start:number,offset:number,size:number,delay:number)=>{
      if(opacity<=0)return
      const swell=time*.84-delay,phase=time*beat-delay*2.3+.42*Math.sin(swell)
      const travel=start*w+dir*unit*(speed*time+.009*Math.sin(swell))+margin
      const x=(travel%span+span)%span-margin
      const length=size*unit
      if(x<-.8*length||x>w+.8*length)return
      const y=(lane-top)*h+unit*(offset+.011*Math.sin(swell)+.003*Math.sin(phase))
      // Keep movement behind the live question quiet in the wide composition.
      const underText=w>=510&&h<535?ease((x/w-.34)/.20):ease((.38-Math.abs(.5-x/w))/.22)*ease((.35-y/h-top)/.08)
      swim(body,x,y,length,dir,.095*Math.cos(swell)+.029*Math.cos(phase),phase,opacity*(1-.78*underText))
    }
  }

  // The distant school slips the other way. As the view descends, each
  // of the nearer groups rises and gives way to the one below it.
  const far=pass(fry,-1,.033,.73-z*.000032,.41-.22*deep,8.2)
  far(.14,0,.061,0);far(.216,-.023,.051,.8);far(.246,.015,.059,1.5)
  far(.79,-.036,.044,2.1);far(.852,.004,.046,2.6)

  const shallows=pass(reef,1,.059,.323-z*.00051,.86*(1-middle),6.1)
  shallows(.47,.007,.083,2.4);shallows(.59,-.047,.095,1.45)
  shallows(.617,.043,.088,.73);shallows(.76,0,.129,0)

  const drift=pass(ray,-1,.065,.31-(z-95)*.00019,.81*middle*(1-deep),2.35)
  drift(.846,-.063,.152,1.7);drift(.592,0,.253,0)

  const lights=pass(lantern,1,.041,.34-(z-295)*.00035,.93*deep,4.6)
  lights(.48,-.037,.094,1.87);lights(.58,.032,.115,.92);lights(.744,0,.154,0)
}

function stamp(ink:Ink):Swim{
  return (body,x,y,size,dir,pitch,phase,opacity)=>{
    const s=size/100,cos=Math.cos(pitch)*s,sin=Math.sin(pitch)*s
    body((path,color,alpha=1,u=0,v=0,sx=1,sy=1,sweep=0)=>{
      ink(path,color,opacity*alpha,dir*(cos*sx-sin*sweep),sin*sx+cos*sweep,-dir*sin*sy,cos*sy,
        x+dir*(cos*u-sin*v),y+sin*u+cos*v)
    },phase)
  }
}

type Surface={paint:(depth:number,time:number)=>void,close:()=>void}

function webSurface(canvas:HTMLCanvasElement,w:number,h:number):Surface|undefined{
  const ctx=canvas.getContext('2d')
  if(!ctx||typeof Path2D==='undefined')return
  const ratio=Math.min(2,window.devicePixelRatio||1,Math.sqrt(1_000_000/(w*h*band)),4096/w,4096/(h*band))
  canvas.width=Math.max(1,Math.round(w*ratio))
  canvas.height=Math.max(1,Math.round(h*band*ratio))
  const rx=canvas.width/w,ry=canvas.height/(h*band)
  const paths=new Map<string,Path2D>()
  const draw=stamp((d,color,alpha,a,b,c,e,x,y)=>{
    let shape=paths.get(d)
    if(!shape){shape=new Path2D(d);paths.set(d,shape)}
    ctx.setTransform(rx*a,ry*b,rx*c,ry*e,rx*x,ry*y)
    ctx.globalAlpha=alpha
    ctx.fillStyle=color
    ctx.fill(shape)
  })
  // Clear all previous footprints before painting any new ones. This also
  // retires a departing school without wiping a full phone-sized buffer.
  const dirty:number[]=[]
  const mark:Swim=(body,x,y,size,dir,pitch,phase,opacity)=>{
    const pad=.84*size+2
    dirty.push(x-pad,y-pad,2*pad)
    draw(body,x,y,size,dir,pitch,phase,opacity)
  }
  return {
    paint(z,t){
      ctx.setTransform(rx,0,0,ry,0,0)
      for(let i=0;i<dirty.length;i+=3)ctx.clearRect(dirty[i],dirty[i+1],dirty[i+2],dirty[i+2])
      dirty.length=0
      school(w,h,z,t,mark)
    },
    close(){paths.clear()},
  }
}

function nativeSurface(publish:(p:SkPicture)=>void,w:number,h:number):Surface{
  const recorder=Skia.PictureRecorder(),paint=Skia.Paint()
  const paths=new Map<string,SkPath>(),colors=new Map<string,ReturnType<typeof Skia.Color>>()
  paint.setAntiAlias(true)
  return {
    paint(z,t){
      const ctx=recorder.beginRecording()
      school(w,h,z,t,stamp((d,color,alpha,a,b,c,e,x,y)=>{
        let shape=paths.get(d)
        if(!shape){
          const made=Skia.Path.MakeFromSVGString(d)
          if(!made)return
          paths.set(d,shape=made)
        }
        let tint=colors.get(color)
        if(!tint){tint=Skia.Color(color);colors.set(color,tint)}
        paint.setColor(tint)
        paint.setAlphaf(alpha)
        ctx.save()
        ctx.concat([a,c,x,b,e,y,0,0,1])
        ctx.drawPath(shape,paint)
        ctx.restore()
      }))
      publish(recorder.finishRecordingAsPicture())
    },
    close(){
      for(const path of paths.values())path.dispose()
      paint.dispose()
      recorder.dispose()
    },
  }
}

const web=Platform.OS==='web'
type Dive={from:number,to:number,start:number}
function metres({from,to,start}:Dive,now:number){
  return from+(to-from)*ease((now-start)/1500)
}

export const Shoal=memo(function Shoal({width,height,depth,still}:Props){
  const canvas=useRef<HTMLCanvasElement>(null)
  const [picture,publish]=useState<SkPicture>()
  const z=Number.isFinite(depth)?Math.max(0,Math.min(500,depth)):0
  const dive=useRef<Dive>({from:z,to:z,start:0})
  const seconds=useRef(0)
  const visible=width>0&&height>0&&Number.isFinite(width+height)
  useLayoutEffect(()=>{
    const now=performance.now(),old=dive.current
    if(still||z<old.to)dive.current={from:z,to:z,start:now}
    else if(z!==old.to)dive.current={from:metres(old,now),to:z,start:now}
  },[z,still])
  useLayoutEffect(()=>{
    if(!visible)return
    const surface=web?canvas.current&&webSurface(canvas.current,width,height):nativeSurface(publish,width,height)
    if(!surface)return
    let frame=0,last=performance.now(),next=last,active=false
    const tick=(now:number)=>{
      if(!active)return
      if(now>=next){
        seconds.current+=Math.max(0,now-last)/1000
        surface.paint(metres(dive.current,now),seconds.current)
        last=now
        next=Math.max(next+1000/30,now+1)
      }
      frame=requestAnimationFrame(tick)
    }
    function run(play:boolean){
      if(active===play)return
      active=play
      if(active){
        last=next=performance.now()
        frame=requestAnimationFrame(tick)
      }else cancelAnimationFrame(frame)
    }
    surface.paint(metres(dive.current,last),seconds.current)
    if(!still)run(AppState.currentState!=='background'&&AppState.currentState!=='inactive')
    const subscription=still?undefined:AppState.addEventListener('change',state=>run(state==='active'))
    return ()=>{run(false);subscription?.remove();surface.close()}
  },[width,height,visible,still,still?z:null])
  React.useEffect(()=>()=>picture?.dispose(),[picture])
  if(!visible)return null
  return <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{position:'absolute',left:0,top:height*top,width,height:height*band,overflow:'hidden'}}>
    {web?<canvas aria-hidden ref={canvas} style={{display:'block',width:'100%',height:'100%',pointerEvents:'none'}}/>:
      <SkiaPictureView pointerEvents="none" style={{flex:1}} picture={picture}/>}
  </View>
})
