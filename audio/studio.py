"""Edit the four authorized, previously downloaded ElevenLabs takes. Never calls a service."""
import math
from pathlib import Path
from ffmpeg_ops import SR, read_pcm_f32, write_wav_f32

# Durations are hard editorial limits, separate from generation duration.
cuts = {'button':.145, 'back':.37, 'score-tick':.105, 'miss':.29,
        'dial-turn':.119, 'dial-rattles':.29, 'dial-locks':.30, 'hand-raised':.17,
        'stretching':.13, 'good-hit':.48, 'territory-ripple':.37, 'camera-dive':.54,
        'camera-out':.64, 'pin-lands':.31, 'object-lands':.62, 'shield':.46}
# Extra layers are recordings from the very same source batch. Each secondary layer is blended under its hit.
layers = {
    'great-hit': ('territory-ripple', .077,.44), 'hex-flips':('score-lands',.04,.48),
    'wall-hit': ('shield',.016,.68), 'dial-locks': ('shield',.012,1.18),
    'object-lands':('score-lands',.018,.31),
    'level-up': ('great-hit',.005,.33), 'pin-lands':('hand-raised',.040,.22),
    'rope-tightens':('rope-breaks',.331,.49), 'shield':('back',.011,.16),
}

def take(path, key, index):
    for ext in ['wav','mp3']:
        f=Path(path)/f'{key}-{index+1}.{ext}'
        if f.is_file():
            audio=read_pcm_f32(str(f))
            return audio,f.suffix.lstrip('.')
    raise FileNotFoundError(f'{key}-{index+1} is missing')

def extract(raw,key,duration):
    peak=max(map(abs,raw))
    threshold=peak*(.07 if key in cuts else .023)
    start=next((i for i,s in enumerate(raw) if abs(s)>threshold),0)
    if key=='nobody':start=max(0,start-round(SR*.12))
    if key=='stretching':
        start=max(0,max(range(len(raw)),key=lambda i:abs(raw[i]))-round(.027*SR))
    start=max(start-134,0)
    cut=raw[start:start+int(duration*SR)]
    if not cut or peak<.0001: raise ValueError('Silent recording: '+key)
    peak=max(map(abs,cut))
    return [s/peak for s in cut]

def studio_take(folder, key, spec, index, out):
    raw,ext=take(folder,key,index)
    reject='clipped master' if any(abs(s)>=.99996 for s in raw) else None
    if spec.get('loop'):
        audio=raw
        # Preserve duration, rotate to a low-energy crossing, smooth the
        # join in-place. The source was generated with looping enabled.
        n=len(audio)
        ideal=round(float(spec['seconds'])*SR)
        if abs(n-ideal)>SR*.12:raise ValueError('Wrong loop length: '+key)
        audio=(audio+audio[:max(0,ideal-n)])[:ideal]
        n=len(audio)
        def seam(k):
            window=960
            before=sum(v*v for v in audio[k-window:k])
            after=sum(v*v for v in audio[k:k+window])
            return abs(math.log((before+1e-6)/(after+1e-6)))+5*abs(audio[k]-audio[k-1])+(after+before)*.001
        k=min(range(1200,n-1200,max(137,n//140)),key=seam)
        for i in range(124):
            gain=math.sin(i/124*math.pi*.5)
            audio[i]*=gain;audio[n-i-1]*=gain
        audio=audio[k:]+audio[:k]
        for i in range(42):
            audio[i]*=i/42;audio[n-i-1]*=i/42
        if key=='land-scale' and index==0:
            # This pair of chirps masks the stretch sound. Locate it on
            # the rotated studio take and leave the rest of the bed alone.
            start,stop,ramp=round(17.98*SR),round(18.19*SR),round(.065*SR)
            if start<=max(range(n),key=lambda i:abs(audio[i]))<stop:
                for i in range(start-ramp,stop+ramp):
                    depth=min(1,(i-start+ramp)/ramp,(stop+ramp-i)/ramp)
                    audio[i]*=10**(-9*math.sin(depth*math.pi*.5)**2/20)
    else:
        length=cuts.get(key,float(spec['seconds']))
        audio=extract(raw,key,length)
        if key=='cloud-clears':
            # Only the second recording is wind. The fourth rattles like
            # a ratchet. Set the two bell attacks behind the gust instead
            # of matching their full-scale transients to a soft breeze.
            if index == 3:
                reject = 'mechanical rattle'
            else:
                wind,_=take(folder,key,1)
                air,_=take(folder,'camera-out',index)
                bell=take(folder,'good-hit',index)[0] if index==1 else raw
                audio=extract(wind,key,length)
                for track,at,level in [(air,[.025,.13,.07][index],.23),
                                       (bell,[.58,.645,.63][index],[.18,.17,.085][index])]:
                    offset=round(at*SR)
                    extra=extract(track,key,length-at)
                    for i,v in enumerate(extra[:len(audio)-offset]):
                        fade=min(1,(len(audio)-offset-i)/(.32*SR)) if track is bell else 1
                        audio[i+offset]+=level*v*fade
        elif key in layers:
            secondary,at,amplitude=layers[key]
            add,_=take(folder,secondary,index)
            if max(map(abs,add))<.99996:
                extra=extract(add,secondary,length-at)
                offset=int(SR*at)
                if offset+len(extra)>len(audio):audio.extend([0.]*(len(extra)+offset-len(audio)))
                for i,v in enumerate(extra):audio[i+offset]+=amplitude*v
        # Tame impulsive peaks before matching, with no dynamic tail pumping.
        drive=2.20 if key in cuts else 1.7
        audio=[.83*math.tanh(s*drive) for s in audio]
        if key=='cloud-clears':
            # Roll off subsonic wind rumble before the level match.
            low=0.
            alpha=1-math.exp(-2*math.pi*30/SR)
            for i,v in enumerate(audio):
                low+=alpha*(v-low)
                audio[i]=v-low
        n=len(audio)
        release=min(n//3,round(SR*min(.105,length*.25)))
        for i in range(release):audio[n-i-1]*=math.sin(i/release*math.pi*.5)**2
    write_wav_f32(out,audio,sr=SR)
    return ext,reject
