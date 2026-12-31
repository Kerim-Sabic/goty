"""Layer CC0 physical transients. No generated voices or third-party music."""
import functools
import math
import pathlib
import subprocess
import array
from ffmpeg_ops import SR

# (source, speed, gain, delay in ms, decay time in ms)
wood = 'impactWood_light'
body = 'impactWood_medium'
plank = 'impactPlank_medium'
felt = 'footstep_carpet'
floor = 'footstep_wood'
grass = 'footstep_grass'
stone = 'impactMining'
soft = 'impactSoft_medium'
heavy = 'impactSoft_heavy'
metal = 'impactMetal_light'
plate = 'impactPlate_light'
glass = 'impactGlass_light'
tin = 'impactTin_medium'
thump = 'impactPunch_heavy'
oak = 'impactWood_heavy'
# A cue always has one exposed leading edge. Additional layers are tucked under
# it. Slower trigger times are for the second movement of mechanical locks.
RECIPES = {
 'button': [(wood,1.02,.85,0,42),(floor,1.3,.34,6,54),(felt,1.6,.17,14,46)],
 'back': [(felt,1.1,.48,0,74),(body,.83,.69,44,52),(plank,1.2,.15,41,39)],
 'stretching': [(felt,1.46,.25,0,38),(wood,1.6,.58,0,30),(grass,1.28,.14,4,42)],
 'object-lands': [(grass,.93,.66,0,80),(soft,1.18,.68,5,66),(floor,.94,.56,16,60),(grass,1.3,.32,69,70),(wood,.9,.16,73,45)],
 'score-tick': [(wood,1.78,.84,1,30),(plate,1.35,.15,0,23),(felt,1.23,.15,0,35)],
 'score-lands': [(plank,.78,.56,0,98),(oak,1.17,.56,0,93),(soft,.95,.46,13,96),(wood,1.2,.17,46,46)],
 'hex-flips': [(plank,.85,.29,0,79),(thump,.81,.4,6,110),(oak,.9,.73,0,124),(floor,1.2,.42,11,65),(stone,.57,.083,32,90),(grass,.91,.2,91,100),(wood,1.32,.17,143,61)],
 'pin-lands': [(grass,1,.71,0,110),(felt,.96,.47,20,99),(floor,.84,.17,33,58)],
 'miss': [(body,.86,.76,0,100),(felt,1.35,.36,22,55),(wood,.59,.37,105,74)],
 'shield': [(plank,1.05,.74,0,92),(oak,.86,.53,4,90),(metal,.58,.16,8,66),(thump,.8,.38,1,110)],
 'wall-hit': [(thump,.96,.57,0,150),(plank,.73,.64,0,103),(oak,1.1,.71,48,100),(stone,.46,.16,78,102),(grass,.62,.32,101,130),(wood,.89,.22,158,110),(plank,1.15,.12,231,92)],
 'dial-turn': [(tin,.78,.31,0,31),(floor,1.32,.7,0,40),(metal,.62,.12,15,26),(plate,1.5,.14,17,24)],
 'dial-locks': [(plate,1.21,.23,0,40),(plank,.95,.65,37,71),(stone,.52,.15,40,104),(oak,1.1,.53,34,94)],
 'dial-rattles': [(plate,.89,.43,0,30),(tin,1.18,.56,36,32),(plate,1.2,.3,89,32),(plank,1.46,.3,137,55)],
 'hand-raised': [(felt,1.47,.78,0,62),(grass,1.78,.25,2,57)],
 'rope-tightens': [(grass,1.35,.55,0,75),(plank,1.27,.6,54,88),(floor,1.37,.61,50,86)],
 'catapult-fires': [(plank,1.04,.69,0,126),(oak,.89,.57,5,96),(floor,1.15,.35,26,115),(plate,1.22,.15,60,63)],
}
@functools.lru_cache(maxsize=96)
def decode(name, take):
    path = pathlib.Path(__file__).parent / 'impacts' / f'{name}_{take:03}.ogg'
    raw = subprocess.check_output(['ffmpeg','-nostdin','-loglevel','error','-i',str(path),
        '-ac','1','-ar',str(SR),'-f','f32le','-'])
    arr = array.array('f',raw)
    peak = max(map(abs,arr))
    start = next((i for i,v in enumerate(arr) if abs(v)>.025*peak),0)
    return [v/peak for v in arr[max(start-48,0):]]
def layer(cue,take,dry):
    if cue not in RECIPES:
        return dry
    mix = [v*(.16 if cue in ('wall-hit','catapult-fires') else 0) for v in dry]
    for j,(name,speed,gain,offset,decay) in enumerate(RECIPES[cue]):
        clip = decode(name,(take+j)%4)
        frame = int(SR*offset/1000)
        step = speed*(.974+take*.016)
        length = min(len(mix)-frame, int((len(clip)-1)/step))
        smooth = 0.
        for i in range(length):
            k = int(i*step)
            sample = clip[k]+(clip[k+1]-clip[k])*(i*step-k)
            smooth += .55*(sample-smooth)
            mix[frame+i] += smooth*gain*math.exp(-i*1000/(SR*decay))*min(1.,(length-i)/240)
    mx = max(.01,max(map(abs,mix)))
    return [.86*v/mx for v in mix]
