import {ids,type GameId} from '../packages/game-core/common.ts'
import {ridgeEarned,ridgeProgress,surveyGoal,surveyProgress} from '../packages/game-core/expedition.ts'
import type {Save} from '../packages/game-core/progress.ts'
import {translate} from './words.ts'

type Tile=Readonly<{id:number,land:number,owner?:number,score?:number,capital?:boolean,cloud?:boolean}>
type Traveller=Pick<Save,'started'|'stats'|'locale'>
export type PlotSuggestion=Readonly<{
  id:number,game:GameId,kind:'ridge'|'survey',details:string,hint:string
}>

const copy={
  en:['Games','Rounds','Ridge Post','Different games','Winter Survey','Rounds in this game','Games with three rounds'],
  bs:['Igre','Runde','Gorska pošta','Različite igre','Zimska patrola','Runde u ovoj igri','Igre sa tri runde'],
  hr:['Igre','Runde','Gorska pošta','Različite igre','Zimska ophodnja','Runde u ovoj igri','Igre s tri runde'],
  sr:['Игре','Рунде','Горска пошта','Различите игре','Зимска патрола','Рунде у овој игри','Игре са три рунде'],
} as const

/** Only FirstMap. Count finished games independently of the score needed to claim land. */
export function plotSuggestion({started,stats,locale}:Traveller,tiles:readonly Tile[]):PlotSuggestion|undefined{
  if(!started||tiles.length!==14)return
  const discover=!ridgeEarned(stats)
  const practised=surveyProgress(stats)
  if(!discover&&practised>=surveyGoal)return

  const options=tiles.flatMap(({id,land,owner,score,capital,cloud})=>{
    // The grove launches its own route. Crew zero is an owner too.
    if(!Number.isInteger(id)||id<0||id>=14||id===7||id===8||capital||cloud||owner!=null)return []
    if(!Number.isInteger(land)||!ids[land]||score==null||!Number.isInteger(score)||score<0||score>=100)return []
    const game=ids[land],count=stats[game]?.count??0
    if(!Number.isSafeInteger(count)||count<0||count>=3)return []
    if(count===0?!discover:practised>=surveyGoal)return []
    return [{id,game,score,count}]
  })
  // A second round on a lone plot may claim it. Prefer a pair so a third
  // round can still be played on fresh land even if the second wins.
  const rank=(p:typeof options[number])=>p.count===0?0:p.count===2?1:
    options.some(other=>other.game===p.game&&other.id!==p.id)?2:3
  // From the initial grove, Previous lands on plot six in both openings.
  const distinct=ridgeProgress(stats)
  const neighbor=distinct===1&&stats.scale?.count
    ?options.find(p=>p.id===6&&p.count===0):undefined
  const best=neighbor??options.sort((a,b)=>rank(a)-rank(b)||a.score-b.score||a.id-b.id)[0]
  if(!best)return
  const {id,game,score,count}=best
  const [games,rounds,ridge,different,winter,played,three]=copy[locale]
  const target=translate(locale,'Beat '+score)
  const details=(progress:string)=>'>'+score+' · '+progress
  if(count===0){
    const progress=distinct+'/4'
    return {id,game,kind:'ridge',details:details(games+' '+progress),
      hint:target+'. '+ridge+'. '+different+' '+progress+'.'}
  }
  return {id,game,kind:'survey',details:details(rounds+' '+count+'/3'),
    hint:target+'. '+winter+'. '+played+' '+count+'/3. '+three+' '+practised+'/'+surveyGoal+'.'}
}
