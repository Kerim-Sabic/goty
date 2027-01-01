"""Run from project root with Python, Pillow and ffmpeg. All output is local."""
from pathlib import Path
import subprocess as sp, json, hashlib, sys, io, array, wave
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageFilter
if len(sys.argv)!=2:
 raise SystemExit('Run python tools/companions.py NEW_OUTPUT_FOLDER from the project root')
D=Path(sys.argv[1])
D.mkdir(parents=True,exist_ok=False)
W,H=1920,1080
cream='#fff6de'
gold='#ffcf66'
mint='#80f5df'
navy='#071934'
cast=[
 ('Cloudbreak','cloudbreak-wear',1,'horizon/meadow',.245,'ridge','Weather Scribe','Rain frog','Just your\nsize.'),
 ('Petalreach','petalreach',3,'crossing/canal',.39,'keeper','Lockmaster','River otter','Ready?\nUp!'),
 ('Meridian','meridian-wear',3,'realm/sky/meridian',.22,'station','Lift Keeper','Copper mouse','Up a little\nhigher…'),
 ('Emberfall','emberfall-wear',3,'realm/sky/emberfall',.24,'kiln','Clay Turner','Salamander','Catch me!'),
 ('Frostveil','frostveil-wear',0,'horizon/glacier',.255,'winter','Fjord Ranger','Seal','My towel!'),
 ('Sunken Crown','sunken-wear',0,'realm/sky/sunken-crown',.22,'harbor','Buoy Warden','Sandpiper','Aye, aye!')]
def art(key):
 return Image.open('assets/'+key+'.webp').convert('RGBA')
def scene(key,pos):
 return ImageOps.fit(art(key).convert('RGB'),(W,H),centering=(.5,pos),method=Image.Resampling.LANCZOS)
def label(im,x,y,txt,sz,col=cream,font='Bricolage',anchor='lm',spacing=0):
 f=ImageFont.truetype('assets/fonts/'+font+'.ttf',sz)
 d=ImageDraw.Draw(im)
 if spacing:
  length=sum(f.getlength(c) for c in txt)+spacing*(len(txt)-1)
  if anchor=='mm':x-=length/2
  for c in txt:
   d.text((x,y),c,col,f,anchor='lm')
   x+=f.getlength(c)+spacing
 else:d.text((x,y),txt,col,f,anchor=anchor)
def lay(im,p,x,y,w):
 s=p.resize((w,round(w*p.height/p.width)),Image.Resampling.LANCZOS)
 im.paste(s,(round(x-w/2),round(y)),s)
def grade(im,cover=False):
 # soft directional ink wash
 mask=Image.new('L',(192,108))
 mask.putdata([round(255*min(.97,(.28+.48*y/108 if cover else .19+.74*(1-min(1,max(0,(x-55)/62))**1.9)**2+.46*(y/108)**6))) for y in range(108) for x in range(192)])
 im.paste(navy,(0,0,W,H),mask.resize((W,H),Image.Resampling.BICUBIC))
plinth=art('petalreach/plinth')
def book(end,t=90):
 im=scene('horizon/cloudbreak' if not end else 'horizon/sunken-crown',.24)
 grade(im,True)
 label(im,960,184 if not end else 306,'Witlands',104 if not end else 186,cream,'Black','mm')
 if not end:label(im,960,351,'Six small friendships',127,cream,'Bricolage','mm')
 for i,(_,folder,n,*_) in enumerate(cast):
  x=245+286*i
  if t<8+i*5:continue
  lay(im,plinth,x,732,270)
  lay(im,art(f'{folder}/{n}'+('' if end else '-pet')),x,522 if end else 586,266 if end else 198)
 return im
def stage(i):
 name,folder,n,bg,pos,snd,hero,pet,words=cast[i]
 im=scene(bg,pos).filter(ImageFilter.GaussianBlur(8))
 grade(im)
 x,y,w=1346,63,859
 lay(im,plinth,x,y+.776*w,round(w*1.01))
 label(im,143,265,name.upper(),42,mint,spacing=6)
 lines=words.splitlines()
 for k,line in enumerate(lines):
  label(im,134,481+(k-(len(lines)-1)/2)*149,line,147 if len(line)<10 else 138)
 label(im,144,711,hero+'  &  '+pet,48,cream)
 d=ImageDraw.Draw(im)
 for a in range(6):
  u=157+a*49
  if a==i:d.polygon([(u-13,828),(u,812),(u+13,828),(u,844)],gold)
  else:d.ellipse((u-5,823,u+5,833),fill=cream if a<i else '#8499b1')
 key=f'{folder}/{n}'
 sheet=art(key+'-cheer')
 assert sheet.size==(1024,768)
 idle=art(key)
 def pose(j):
  frame=im.copy()
  l,t=j%4*256,j//4*256
  lay(frame,idle if j<0 else sheet.crop((l,t,l+256,t+256)),x,y,w)
  return frame
 return pose
def grid(frames,name):
 out=Image.new('RGB',(960,270*((len(frames)+1)//2)),navy)
 for i,p in enumerate(frames):out.paste(p.resize((480,270),Image.Resampling.LANCZOS),(480*(i%2),270*(i//2)))
 out.save(D/name,quality=94)
fps=30
film=D/'Six-small-friendships.mp4'
def audio(key):
 return sp.check_output(['ffmpeg','-v','error','-threads','1','-i',str(key),'-ar','48000','-ac','1','-f','s16le','-'])
mix=bytearray(24*48000*2)
cues=[]
for i,(_,folder,n,_,_,bank,*_) in enumerate(cast):
 take=next(t for t in json.loads(Path('audio/'+bank+'.json').read_text())['takes'] if t['file']==f'{bank}-{n}-0.mp3')
 file=Path('assets')/bank/take['file']
 assert hashlib.sha256(file.read_bytes()).hexdigest()==take['sha256']
 a=audio(file)
 assert len(a)==80160*2
 start=3600+i*3000
 offset=start*96
 mix[offset:offset+len(a)]=a
 for c in take['accents']:
  ms=c['atMs']
  f=ms*fps//1000
  assert int((f+.5)*12/(1.67*fps))==c['frame']
  cues.append([take['file'],start,c['action'],start+ms,c['frame']])
with wave.open(str(D/'contacts.wav'),'wb') as w:
 w.setparams((1,2,48000,0,'NONE','NONE'))
 w.writeframes(mix)
sp.run([sys.executable,'-B', str(Path(__file__).with_name('companions-mix.py')),
        str(D/'contacts.wav'),str(D/'friends.wav')],check=True)
def output():
 cmd=['ffmpeg','-v','error','-n','-threads','1','-filter_threads','1','-f','image2pipe','-framerate','30','-c:v','png','-i','-','-i',str(D/'friends.wav'),'-vf','scale=out_color_matrix=bt709,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-threads','2','-preset','veryfast','-crf','15','-c:a','aac','-b:a','256k','-movflags','+faststart',str(film)]
 with sp.Popen(cmd,stdin=sp.PIPE) as p:
  def emit(img,reps):
   b=io.BytesIO()
   img.save(b,'PNG',compress_level=1)
   for _ in range(reps):p.stdin.write(b.getbuffer())
  emit(book(False,0),8)
  for i in range(6):emit(book(False,8+5*i),5 if i<5 else 57)
  for i in range(6):
   draw=stage(i)
   hold=draw(-1)
   emit(hold,18)
   for j in range(12):
    emit(draw(j),round((j+1)*50.1/12)-round(j*50.1/12))
   emit(hold,22)
  emit(book(True),90)
  p.stdin.close()
  assert p.wait()==0
output()
info=json.loads(sp.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,width,height,nb_frames,start_time,duration,sample_rate','-of','json',str(film)]))
print(info)
assert int(info['streams'][0]['nb_frames'])==720
assert info['streams'][1]['codec_name']=='aac'
assert info['streams'][1]['sample_rate']=='48000'
decoded=audio(film)
def signal(x):return array.array('h',x)
offsets=[]
for i in range(6):
 start=(3600+i*3000)*96
 src=signal(mix[start:start+160320])
 ref=signal(decoded[start-2048:start+160320+2048])
 # Search +/- 1024 samples on a decimated grid, then refine.
 def cost(k,step):return sum((src[j]-ref[1024+j+k])**2 for j in range(0,len(src),step))
 near=min(range(-1024,1025),key=lambda k:cost(k,121))
 off=min(range(max(-1024,near-4),min(1024,near+4)+1),key=lambda k:cost(k,1))
 offsets.append(off)
print('Decoded offsets in samples',offsets)
assert max(map(abs,offsets))<=1
(D/'alignment.json').write_text(json.dumps(dict(media=info,offsetSamples=offsets,columns=['file','startMs','cue','absoluteMs','pose'],marks=cues),indent=2))
def frame(f):
 return Image.open(io.BytesIO(sp.check_output(['ffmpeg','-v','error','-ss',str(f/30),'-threads','1','-i',str(film),'-frames:v','1','-threads','1','-c:v','png','-f','image2pipe','-']))).convert('RGB')
grid([frame(f) for f in [60,135,225,311,405,494,585,690]],'review.jpg')
strip=Image.new('RGB',(6*180,6*210),navy)
for i in range(6):
 for k,f in enumerate([10,27,39,45,55,76]):
  p=frame(90*(i+1)+f)
  strip.paste(p.crop((896,0,1796,1050)).resize((180,210),Image.Resampling.LANCZOS),(180*k,210*i))
strip.save(D/'beats.jpg',quality=92)

def verify_poses():
 from PIL import ImageChops, ImageStat
 # Match actual encoded luminance against all poses of the same pair.
 size=160
 data=sp.check_output(['ffmpeg','-v','error','-threads','2','-filter_threads','1','-i',str(film),'-vf','crop=860:860:916:62,scale=160:160,format=gray','-threads','1','-f','rawvideo','-'])
 assert len(data)==720*size*size
 hits=0
 for i in range(6):
  stage_pose=stage(i)
  templates=[stage_pose(j).crop((916,62,1776,922)).convert('L').resize((size,size)) for j in range(12)]
  found=[]
  for f in range(108+90*i,158+90*i):
   cell=Image.frombytes('L',(size,size),data[f*size**2:(f+1)*size**2])
   found.append(min(range(12),key=lambda j:ImageStat.Stat(ImageChops.difference(cell,templates[j])).rms[0]))
  assert found==[int((k+.5)*12/50.1) for k in range(50)],found
  for _,start,action,at,j in cues[4*i:4*i+4]:
   assert found[(at-start)*30//1000]==j
   hits+=1
 print('Matched 300 animation frames,',hits,'cue frames')
verify_poses()
