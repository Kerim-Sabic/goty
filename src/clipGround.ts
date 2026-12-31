import { collections } from '../packages/game-core/realmWardrobe.ts'

// Centres of the boots and the companion in the original 512 px portraits.
// Keep the ground still during each jump. The higher companions hover.
type Marks = readonly [heroX:number, bootY:number, petX:number, petY:number]
const marks: Record<typeof collections[number]['id'], readonly [Marks, Marks, Marks, Marks]> = {
  'petal-cloud': [[227,469,430,485],[250,473,400,483],[238,451,389,399],[234,480,386,486]],
  'petal-canal': [[250,485,380,488],[248,481,402,425],[226,488,388,428],[249,482,403,488]],
  'family-meridian': [[208,480,385,465],[198,478,419,480],[237,480,386,469],[216,480,389,471]],
  'family-emberfall': [[208,480,376,476],[218,480,432,420],[244,480,374,479],[214,480,397,475]],
  'family-frostveil': [[231,479,371,480],[244,480,388,480],[236,480,367,472],[192,480,371,475]],
  'family-sunken': [[214,480,392,402],[210,480,406,454],[186,480,404,462],[210,480,360,466]],
}
const anchors = new Map<string, Marks>()
collections.forEach(({looks, id}) => {
  marks[id].forEach((coords, i) => anchors.set(looks[i].art, coords))
})

export type Contact = {x:number; y:number; rx:number; ry:number; alpha:number}
export function groundSpots(key:string, x:number, baseline:number, size:number, rise:number): Contact[] {
  const pair = anchors.get(key)
  const step = size / 512
  const soft = Math.min(1, Math.max(0, rise / 58))
  const spot = (cx:number, foot:number, rx:number, ry:number, alpha:number):Contact => ({
    x:x + (cx - 256) * step,
    y:baseline - (512 - foot) * step - 1,
    rx:rx * step,
    ry:ry * step * (1 + soft * .25),
    alpha:alpha * (1 - soft * .38),
  })
  if (!pair) return [spot(256, key.startsWith('divine/') ? 476 : 486, 152, 22, .44)]
  const [cx, heel, px, py] = pair
  const floating = py < 465
  return [spot(cx, heel, 136, 22, .51),
    spot(px, floating ? 476 : py, 64, floating ? 12 : 14, floating ? .20 : .39)]
}
