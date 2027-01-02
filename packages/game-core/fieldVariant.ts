// Only new unranked Endless launches choose a vocabulary. Replays always
// use the recorded value. Older hosts can offer a strict subset.
export const FIELD='field-1'
export const FIELD_MUSIC='field-2'
export const FIELD_LOCAL='field-3'
export const FIELD_VARIANTS=[FIELD,FIELD_MUSIC,FIELD_LOCAL] as const
export type FieldVariant=typeof FIELD_VARIANTS[number]
export const isField=(v:unknown):v is FieldVariant=>v===FIELD||v===FIELD_MUSIC||v===FIELD_LOCAL
// Dive: five single-answer prompts on the field-3 vocabulary, Endless only.
export const FIRST_DIVE='dive-1'
export const DIVE='dive-2'
type Dive=typeof FIRST_DIVE|typeof DIVE
export type RoundVariant=FieldVariant|Dive
export const isDive=(v:unknown):v is Dive=>v===DIVE||v===FIRST_DIVE
/** The word list a variant reads: a dive shares field-3 exactly. */
export const fieldBase=(v:unknown):FieldVariant|undefined=>isDive(v)?FIELD_LOCAL:isField(v)?v:undefined
type Offers={discoveryLocal?:unknown,discoveryInstruments?:unknown,discoveryField?:unknown,discoveryDive?:unknown}
export function freshDive(host?:Offers):RoundVariant|undefined{
 if(!host)return DIVE
 return isDive(host.discoveryDive)?host.discoveryDive:freshField(host)
}
export function freshField(host?:Offers):FieldVariant|undefined{
 if(!host||host.discoveryLocal===FIELD_LOCAL)return FIELD_LOCAL
 if(host.discoveryInstruments===FIELD_MUSIC)return FIELD_MUSIC
 if(host.discoveryField===FIELD)return FIELD
}
