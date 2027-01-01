// Only new unranked Endless launches choose a vocabulary. Replays always
// use the recorded value. Older hosts can offer a strict subset.
export const FIELD='field-1'
export const FIELD_MUSIC='field-2'
export const FIELD_LOCAL='field-3'
export const FIELD_VARIANTS=[FIELD,FIELD_MUSIC,FIELD_LOCAL] as const
export type FieldVariant=typeof FIELD_VARIANTS[number]
export const isField=(v:unknown):v is FieldVariant=>v===FIELD||v===FIELD_MUSIC||v===FIELD_LOCAL
type Offers={discoveryLocal?:unknown,discoveryInstruments?:unknown,discoveryField?:unknown}
export function freshField(host?:Offers):FieldVariant|undefined{
 if(!host||host.discoveryLocal===FIELD_LOCAL)return FIELD_LOCAL
 if(host.discoveryInstruments===FIELD_MUSIC)return FIELD_MUSIC
 if(host.discoveryField===FIELD)return FIELD
}
