import type {Difficulty,Locale,Mode} from '../packages/game-core/common'
export type PlayProps<R,M>={
  round:R
  seed:number
  difficulty:Difficulty
  mode:Mode
  locale:Locale
  exit:()=>void
  finish:(moves:M)=>void
  report?:(prompt:string,answer:string)=>void
  variant?:string
  target?:number
  progress?:(count:number)=>void
}
