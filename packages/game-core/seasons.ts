// Seasons are fixed 28-day UTC periods counted from 1970-01-01. Every boundary is
// a UTC midnight. A season owns its start and never its end: start <= t < end.
// This file imports nothing, so the catalog, the store and the realm can all share it.
export const SEASON_DAYS=28
export const DAY_MS=86400000
export const SEASON_MS=SEASON_DAYS*DAY_MS
const span=SEASON_MS
/** Keep storefronts and realms on the same fixed UTC boundaries. End is exclusive. */
export function seasonDates(now=Date.now()){
 const start=Math.floor(now/span)*span
 return {start,end:start+span}
}
export function seasonSku(now=Date.now()){
 return 'season-'+new Date(seasonDates(now).start).toISOString().slice(0,10)
}
/** The number of the season, 0 for the one that began on 1970-01-01. */
export function seasonIndex(now=Date.now()){
 return Math.floor(now/span)
}
/** The dates a pass was sold for. Only a SKU that names a real season start has any. */
export function seasonWindow(sku:unknown){
 if(typeof sku!=='string'||!/^season-\d{4}-\d{2}-\d{2}$/.test(sku))return
 const start=Date.parse(sku.slice(7))
 if(Number.isFinite(start)&&seasonSku(start)===sku&&seasonDates(start).start===start)return {start,end:start+span}
}
/** The four weeks of a season. Like the season, a week owns its start and not its end. */
export function seasonWeeks(start:number){
 if(seasonDates(start).start!==start)throw RangeError('Not a season start')
 return [0,1,2,3].map(index=>({index,start:start+index*7*DAY_MS,end:start+(index+1)*7*DAY_MS}))
}
export function seasonWeek(now=Date.now()){
 const {start}=seasonDates(now)
 return seasonWeeks(start)[Math.floor((now-start)/(7*DAY_MS))]
}
/** Whole and started UTC days until the season ends: 28 on its first instant, 1 during its last day. */
export function seasonDaysLeft(now=Date.now()){
 return Math.ceil((seasonDates(now).end-now)/DAY_MS)
}
