// World indices follow Realms and score. Keep literal Metro imports lazy.
const fields = [
  { key: 'cloudbreak', level: 0.17, takes: [
    { durationMs: 2090, source: (): number => require('../assets/fields/cloudbreak-0.mp3') },
    { durationMs: 1840, source: (): number => require('../assets/fields/cloudbreak-1.mp3') },
    { durationMs: 1960, source: (): number => require('../assets/fields/cloudbreak-2.mp3') },
  ] },
  { key: 'petalreach', level: 0.23, takes: [
    { durationMs: 1830, source: (): number => require('../assets/fields/petalreach-0.mp3') },
    { durationMs: 1640, source: (): number => require('../assets/fields/petalreach-1.mp3') },
    { durationMs: 2010, source: (): number => require('../assets/fields/petalreach-2.mp3') },
  ] },
  { key: 'meridian', level: 0.18, takes: [
    { durationMs: 1710, source: (): number => require('../assets/fields/meridian-0.mp3') },
    { durationMs: 1910, source: (): number => require('../assets/fields/meridian-1.mp3') },
    { durationMs: 1570, source: (): number => require('../assets/fields/meridian-2.mp3') },
  ] },
  { key: 'emberfall', level: 0.2, takes: [
    { durationMs: 2040, source: (): number => require('../assets/fields/emberfall-0.mp3') },
    { durationMs: 1790, source: (): number => require('../assets/fields/emberfall-1.mp3') },
    { durationMs: 1890, source: (): number => require('../assets/fields/emberfall-2.mp3') },
  ] },
  { key: 'frostveil', level: 0.19, takes: [
    { durationMs: 1990, source: (): number => require('../assets/fields/frostveil-0.mp3') },
    { durationMs: 1740, source: (): number => require('../assets/fields/frostveil-1.mp3') },
    { durationMs: 2120, source: (): number => require('../assets/fields/frostveil-2.mp3') },
  ] },
  { key: 'sunken-crown', level: 0.23, takes: [
    { durationMs: 2150, source: (): number => require('../assets/fields/sunken-crown-0.mp3') },
    { durationMs: 1770, source: (): number => require('../assets/fields/sunken-crown-1.mp3') },
    { durationMs: 1920, source: (): number => require('../assets/fields/sunken-crown-2.mp3') },
  ] },
] as const;

export type FieldEvent = Readonly<{
  world: number;
  take: number;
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

/** Call with a fresh 32-bit seed on entry and after each actual start.
 * Keep the last played event, never a cancelled timer. No catch-up after a pause. */
export function nextField(world: number, night: boolean, calm: boolean, seed: number,
  previous?: FieldEvent): FieldEvent | undefined {
  if (calm || !Number.isInteger(world) || !fields[world] || !Number.isFinite(seed)) return;
  const realm = fields[world];
  const continuing = previous?.world === world;
  const choices = [0, 1, 2].filter(i =>
    !(continuing && i === previous.take) && !(world === 0 && night && i === 0));
  const bits = scatter(seed);
  const take = choices[(bits >>> 16) % choices.length];
  const [min, max] = continuing
    ? (night ? [20000, 36000] : [12000, 23000])
    : (night ? [6000, 10000] : [3000, 6000]);
  const delayMs = min + Math.floor((bits & 0xffff) * (max - min + 1) / 65536);
  return {
    world, take, delayMs, durationMs: realm.takes[take].durationMs,
    level: realm.level * (night ? 0.62 : 1),
  };
}
