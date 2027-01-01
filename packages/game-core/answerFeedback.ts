import type {NobodyRound} from './nobody.ts'
import {discoveryMatch} from './rare.ts'

// Explain a nearby category only when the exact submitted concept belongs to
// that category. This has no scoring or autocorrect path.
const directions={
 kitchen:['cake','That’s an ingredient. Try a tool.','To je sastojak. Probaj s priborom.','To je sastojak. Pokušaj s priborom.','То је састојак. Пробај с прибором.'],
 cake:['kitchen','An ingredient goes into the cake.','Tražimo sastojak u kolaču.','Tražimo sastojak u kolaču.','Тражимо састојак у колачу.'],
 strings:['instruments','Think of an instrument with strings.','Probaj instrument sa žicama.','Pokušaj s glazbalom sa žicama.','Пробај инструмент са жицама.'],
 eu_capitals:['eu','Try the capital of that country.','Probaj glavni grad te zemlje.','Pokušaj s glavnim gradom te zemlje.','Пробај главни град те земље.'],
 capitals:['countries','Try the capital of that country.','Probaj glavni grad te zemlje.','Pokušaj s glavnim gradom te zemlje.','Пробај главни град те земље.'],
 countries:['capitals','Try the country that city belongs to.','U kojoj je zemlji taj grad?','U kojoj je zemlji taj grad?','У којој је земљи тај град?'],
 state_capitals:['states','We need its state capital.','Tražimo njen glavni grad.','Tražimo njezin glavni grad.','Тражимо њен главни град.'],
 eu:['countries','We need an EU member.','Tražimo članicu EU.','Tražimo članicu EU.','Тражимо чланицу ЕУ.'],
 africa:['countries','We need an African country.','Tražimo zemlju u Africi.','Tražimo zemlju u Africi.','Тражимо земљу у Африци.'],
 one_symbol:['elements','Try a one-letter symbol.','Probaj simbol od jednog slova.','Pokušaj sa simbolom od jednog slova.','Пробај симбол од једног слова.']
} as const
const index={en:1,bs:2,hr:3,sr:4} as const
export function answerFeedback(r:NobodyRound,i:number,word:string){
 const id=r.ids[i]
 if(!Object.hasOwn(directions,id))return
 const d=directions[id as keyof typeof directions]
 if(discoveryMatch(d[0],word,r.locale,r.variant)&&!discoveryMatch(id,word,r.locale,r.variant))
   return d[index[r.locale]]
}
