import questions from '../../content/cluefall/questions.json' with {type:'json'}
import traditions from '../../content/cluefall/traditions.json' with {type:'json'}
import nature from '../../content/cluefall/nature.json' with {type:'json'}
import {seedFor,shuffle,type Locale} from './common.ts'
import type {ClueCard} from './clueCards.ts'

type KnowledgeQuestion=Pick<ClueCard,'id'|'lines'|'why'>&{
 topic:string,name:Record<Locale,string>,aliases:readonly string[],sources:readonly string[]
}
function triple(lines:string[]):readonly [string,string,string]{
 if(lines.length!==3)throw new Error('Expected three clues')
 return [lines[0],lines[1],lines[2]]
}
export const knowledgeQuestions:readonly KnowledgeQuestion[]=[...questions,...traditions,...nature].map(q=>({
 ...q,lines:{en:triple(q.lines.en),bs:triple(q.lines.bs),hr:triple(q.lines.hr),sr:triple(q.lines.sr)}
}))
const byId=new Map(knowledgeQuestions.map(c=>[c.id,c]))
const topics=[...new Set(knowledgeQuestions.map(c=>c.topic))]
const groups=new Map(topics.map(t=>[t,knowledgeQuestions.filter(c=>c.topic===t)]))

export function knowledgeLabel(id:string,locale:Locale){
 return byId.get(id)!.name[locale]
}

// Public sources are listed after the answer, never during a guess.
export function knowledgeSources(id:string){
 return byId.get(id)!.sources
}

const topicNames:Record<string,Record<Locale,string>>={
 space:{en:'Planets',bs:'Planete',hr:'Planeti',sr:'Планете'},
 cities:{en:'Cities',bs:'Gradovi',hr:'Gradovi',sr:'Градови'},
 wild:{en:'Animals',bs:'Životinje',hr:'Životinje',sr:'Животиње'},
 history:{en:'Landmarks',bs:'Spomenici',hr:'Spomenici',sr:'Споменици'},
 music:{en:'Instruments',bs:'Instrumenti',hr:'Glazbala',sr:'Инструменти'},
 food:{en:'Food',bs:'Hrana',hr:'Hrana',sr:'Храна'},
 sport:{en:'Sport',bs:'Sport',hr:'Sport',sr:'Спорт'},
 inventions:{en:'Inventions',bs:'Izumi',hr:'Izumi',sr:'Изуми'},
 trees:{en:'Trees',bs:'Drveće',hr:'Drveće',sr:'Дрвеће'},
 minerals:{en:'Minerals',bs:'Minerali',hr:'Minerali',sr:'Минерали'},
 rivers:{en:'Rivers',bs:'Rijeke',hr:'Rijeke',sr:'Реке'},
 art:{en:'Art',bs:'Umjetnost',hr:'Umjetnost',sr:'Уметност'}
}
export function knowledgeTopic(id:string,locale:Locale){
 return topicNames[byId.get(id)!.topic][locale]
}

// Each subject once per sweep. Swap only interior-facing openers so random
// access needs at most one preceding shuffle, even after many replays.
function draw<T>(pool:readonly T[],seed:number,index:number,key:string){
 const pass=Math.floor(index/pool.length)
 const order=(n:number)=>shuffle(pool,seedFor('clue-knowledge-1',key,seed,n))
 const list=order(pass)
 if(pass&&list[0]===order(pass-1)[pool.length-1])[list[0],list[1]]=[list[1],list[0]]
 return list[index%pool.length]
}

export function knowledgeDraw(seed:number,index:number):{card:ClueCard,options:string[]}{
 const topic=draw(topics,seed,index,'topics')
 const pool=groups.get(topic)!
 const q=draw(pool,seed,Math.floor(index/topics.length),topic)
 // Uniformly sample three peers, independently of the answer position.
 // Each unordered quartet can therefore have any member as its answer.
 const [a,b,c]=shuffle(pool.filter(v=>v!==q),seedFor('clue-peers',seed,index,q.id))
 const others:[string,string,string]=[a.id,b.id,c.id]
 const options=shuffle([q.id,...others],seedFor('clue-slot',seed,index,q.id))
 return {card:{id:'knowledge-'+q.id,answer:q.id,others,lines:q.lines,why:q.why},options}
}
