// World indices follow Realms and score. Keep literal Metro imports lazy.
const fields = [
  { key: 'cloudbreak', level: 0.17, takes: [
    { durationMs: 2090, source: (): number => require('../assets/fields/cloudbreak-0.mp3') },
    { durationMs: 1840, source: (): number => require('../assets/fields/cloudbreak-1.mp3') },
    { durationMs: 1960, source: (): number => require('../assets/fields/cloudbreak-2.mp3') },
    { durationMs: 2270, source: (): number => require('../assets/places/cloudbreak-3.mp3') },
    { durationMs: 2080, source: (): number => require('../assets/places/cloudbreak-4.mp3') },
  ] },
  { key: 'petalreach', level: 0.23, takes: [
    { durationMs: 1830, source: (): number => require('../assets/fields/petalreach-0.mp3') },
    { durationMs: 1640, source: (): number => require('../assets/fields/petalreach-1.mp3') },
    { durationMs: 2010, source: (): number => require('../assets/fields/petalreach-2.mp3') },
    { durationMs: 1920, source: (): number => require('../assets/places/petalreach-3.mp3') },
    { durationMs: 2060, source: (): number => require('../assets/places/petalreach-4.mp3') },
  ] },
  { key: 'meridian', level: 0.18, takes: [
    { durationMs: 1710, source: (): number => require('../assets/fields/meridian-0.mp3') },
    { durationMs: 1910, source: (): number => require('../assets/fields/meridian-1.mp3') },
    { durationMs: 1570, source: (): number => require('../assets/fields/meridian-2.mp3') },
    { durationMs: 1850, source: (): number => require('../assets/places/meridian-3.mp3') },
    { durationMs: 2290, source: (): number => require('../assets/places/meridian-4.mp3') },
  ] },
  { key: 'emberfall', level: 0.2, takes: [
    { durationMs: 2040, source: (): number => require('../assets/fields/emberfall-0.mp3') },
    { durationMs: 1790, source: (): number => require('../assets/fields/emberfall-1.mp3') },
    { durationMs: 1890, source: (): number => require('../assets/fields/emberfall-2.mp3') },
    { durationMs: 1900, source: (): number => require('../assets/places/emberfall-3.mp3') },
    { durationMs: 1670, source: (): number => require('../assets/places/emberfall-4.mp3') },
  ] },
  { key: 'frostveil', level: 0.19, takes: [
    { durationMs: 1990, source: (): number => require('../assets/fields/frostveil-0.mp3') },
    { durationMs: 1740, source: (): number => require('../assets/fields/frostveil-1.mp3') },
    { durationMs: 2120, source: (): number => require('../assets/fields/frostveil-2.mp3') },
    { durationMs: 1610, source: (): number => require('../assets/places/frostveil-3.mp3') },
    { durationMs: 2100, source: (): number => require('../assets/places/frostveil-4.mp3') },
  ] },
  { key: 'sunken-crown', level: 0.23, takes: [
    { durationMs: 2150, source: (): number => require('../assets/fields/sunken-crown-0.mp3') },
    { durationMs: 1770, source: (): number => require('../assets/fields/sunken-crown-1.mp3') },
    { durationMs: 1920, source: (): number => require('../assets/fields/sunken-crown-2.mp3') },
    { durationMs: 2280, source: (): number => require('../assets/places/sunken-crown-3.mp3') },
    { durationMs: 2310, source: (): number => require('../assets/places/sunken-crown-4.mp3') },
  ] },
] as const;

export type FieldEvent = Readonly<{
  world: number;
  take: number;
  previousTake?: number;
  delayMs: number;
  durationMs: number;
  level: number; // linear, before ambienceGain
}>;

export function fieldSource(world: number, take: number): number {
  const clip = fields[world]?.takes[take];
  if (!clip) throw new RangeError('Unknown field take');
  return clip.source();
}

// Mix adjacent seeds before dividing the bits between timing and take selection.
function scatter(seed: number) {
  let x = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

export const fieldSpacingMs=4000;

// One draw per attempt. History belongs to the realm, including visits across
// other maps, and advances only once the voice has actually started.
export function nextField(world: number, night: boolean, calm: boolean, seed: number,
  previous?: FieldEvent, arrival=previous?.world!==world, inhabited=true): FieldEvent | undefined {
  if (calm || !Number.isInteger(world) || !fields[world] || !Number.isFinite(seed)) return;
  const realm = fields[world];
  const last = previous?.world===world ? previous : undefined;
  const choices:number[]=[];
  for(let i=0;i<realm.takes.length;i++){
    if(i===last?.take || i===last?.previousTake || (world===0 && night && i===0))continue;
    // A second, more local response joins the landscape as the settlement grows.
    if(i===4 && !inhabited)continue;
    choices.push(i);
  }
  const bits=scatter(seed);
  // Start with a clear sense of place. Space visits to each source even
  // when the player goes back and forth between two worlds.
  const local=arrival ? choices.filter(i=>i>=3) : [];
  const pool=local.length ? local : choices;
  const take=pool[(bits>>>16)%pool.length];
  const [min,max] = arrival
    ? (night ? [2400,4000] : [1200,2300])
    : (night ? [20000,36000] : [12000,23000]);
  return {
    world, take, previousTake:last?.take,
    delayMs:min + Math.floor((bits & 0xffff)*(max-min+1)/65536),
    durationMs:realm.takes[take].durationMs,
    level:realm.level*(night ? 0.62 : 1),
  };
}

export type FieldFocus=Readonly<{pan:number, amplitude:number, cutoff:number, inhabited:boolean}>;
// x and y are distances from the camera centre in half-screen units. Limit
// separation so one ear always hears the landmark. Never pan the wind bed.
export function fieldFocus(x:number,y:number,zoom:number,inhabited:boolean):FieldFocus{
  if(!Number.isFinite(x+y+zoom)||zoom<=0){x=0;y=0;zoom=1}
  const range=Math.hypot(x,y)
  const distance=Math.min(1.65,.31*range+.89*Math.max(0,1-zoom))
  return {pan:.68*Math.tanh(x*1.1),amplitude:1/(1+.58*distance),
    cutoff:12400/(1+2.45*distance),inhabited}
}

// Keep continuous air centred. Broad subtractive curves change the colour of
// the same moving air without a new stream, a pitch shift or an abrupt loop.
const shelter=[
  [174,-3.3,.62],   // Cloudbreak, exposed ridge
  [370,-2.1,.86],   // Petalreach, open channels
  [740,-3.6,.94],   // Meridian, shaded courtyards
  [1370,-4.3,.60],  // Emberfall, a deep bowl
  [1060,-5.0,.46],  // Frostveil, absorbed highs
  [300,-3.7,.60],   // Sunken Crown, hollow pier
] as const
export function windShade(world?:number,night=false){
  const [hz,gain,q]=world===undefined?[500,0,.7]:shelter[world]??[500,0,.7]
  return {hz,gain:night?gain*.78:gain,q}
}
