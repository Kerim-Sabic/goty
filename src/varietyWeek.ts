import {ids,type GameId,type Mode} from '../packages/game-core/common.ts'
import {challenges,standing} from '../packages/game-core/mastery.ts'
import type {Save} from '../packages/game-core/progress.ts'
import {seasonDates,seasonSku} from '../packages/game-core/seasons.ts'
import {translate} from './words.ts'

const copy={
  en:['This week','Different games this week'],
  bs:['Ove sedmice','Različite igre ove sedmice'],
  hr:['Ovaj tjedan','Različite igre ovaj tjedan'],
  sr:['Ове недеље','Различите игре ове недеље'],
} as const

/** A hint for an existing Play tile. Never change the selection or start a round. */
export function varietyWeek(save:Pick<Save,'locale'|'history'|'keepsakes'>,chosen:GameId,mode:Mode,
  titles:Readonly<Record<GameId,string>>,now=Date.now()){
  if(mode!=='endless')return
  const week=challenges(seasonDates(now).start).find(c=>c.kind==='variety'&&c.from<=now&&now<c.until)
  if(!week)return
  const marks=save.keepsakes?.marks?.[seasonSku(now)]
  const status=standing(week,save.history,undefined,'',now,Array.isArray(marks)?marks:[])
  if(status.done||!status.count)return

  // History is newest first. Reuse the weekly rule for validity, dates and
  // zero-score finishes. An unfinished round never enters that history.
  const seen=new Set<GameId>()
  let last:GameId|undefined
  for(const entry of save.history){
    if(!entry||seen.has(entry.game)||!standing(week,[entry],undefined,'',now).count)continue
    last??=entry.game
    seen.add(entry.game)
    if(seen.size===status.count)break
  }
  if(!last)return
  const index=ids.indexOf(last)
  const game=seen.has(chosen)
    ?ids.slice(index+1).concat(ids.slice(0,index)).find(id=>!seen.has(id))
    :chosen
  if(!game)return
  const [short,long]=copy[save.locale]
  const name=translate(save.locale,titles[game])
  const progress=seen.size+'/'+week.target
  return {game,count:seen.size,target:week.target,until:week.until,
    label:short+' '+progress+' · '+name,hint:name+'. '+long+' '+progress+'.'}
}
