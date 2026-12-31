import type {Locale} from '../packages/game-core/common'
const line=(en:string,bs:string,hr:string,sr:string)=>({en,bs,hr,sr})
const words={
 name:line('Lantern Fair','Sajam fenjera','Sajam lampiona','Сајам фењера'),
 build:line('Build three buildings to help.','Izgradite tri zgrade za učešće.','Izgradite tri zgrade za sudjelovanje.','Изградите три зграде за учешће.'),
 shared:line('All crews light this pavilion together.','Sve ekipe zajedno osvjetljavaju paviljon.','Sve ekipe zajedno osvjetljavaju paviljon.','Све екипе заједно осветљавају павиљон.'),
 personal:line('On your own map, each light adds a decoration.','Na tvojoj mapi svaki fenjer dodaje ukras.','Na tvojoj karti svaki lampion dodaje ukras.','На твојој мапи сваки фењер додаје украс.'),
 temporary:line('Decorations last until the map resets.','Ukrasi ostaju do obnove mape.','Ukrasi ostaju do obnove karte.','Украси остају до обнове мапе.'),
 daily:line('One light per player each day.','Svaki igrač može upaliti jedan fenjer dnevno.','Svaki igrač može upaliti jedan lampion dnevno.','Сваки играч може упалити један фењер дневно.'),
 lit:line('Your lantern is lit. Next turn at 00:00 UTC.','Tvoj fenjer svijetli. Novi potez u 00:00 UTC.','Tvoj lampion svijetli. Novi potez u 00:00 UTC.','Твој фењер светли. Нови потез у 00:00 UTC.'),
 review:line('Light a lantern','Upali fenjer','Upali lampion','Упали фењер'),
 spend:line('Use 50 gold from your crew’s treasury?','Potrošiti 50 zlatnika iz riznice ekipe?','Potrošiti 50 zlatnika iz riznice ekipe?','Потрошити 50 златника из ризнице екипе?'),
 confirm:line('Spend 50 gold','Potroši 50 zlatnika','Potroši 50 zlatnika','Потроши 50 златника'),
 low:line('Your crew needs 50 gold to light a lantern.','Ekipi treba 50 zlatnika za fenjer.','Ekipi treba 50 zlatnika za lampion.','Екипи треба 50 златника за фењер.'),
 cancel:line('Cancel','Odustani','Odustani','Одустани'),
 balance:line('Crew gold','Zlato ekipe','Zlato ekipe','Злато екипе'),
 complete:line('The flying koi is here!','Stigao je leteći šaran!','Stigao je leteći šaran!','Стигао је летећи шаран!'),
 wait:line('Lighting…','Paljenje…','Paljenje…','Паљење…'),
 blocked:line('The offer changed. Check the balance again.','Ponuda se promijenila. Provjeri stanje.','Ponuda se promijenila. Provjeri stanje.','Понуда се променила. Провери стање.'),
 uncertain:line('Couldn’t confirm your light. Reconnect to check.','Ne možemo potvrditi paljenje. Ponovo se poveži za provjeru.','Ne možemo potvrditi paljenje. Ponovno se poveži za provjeru.','Не можемо потврдити паљење. Поново се повежи за проверу.'),
 check:line('Check lantern','Provjeri fenjer','Provjeri lampion','Провери фењер'),
}
const titles=[
 line('Timber landing','Drveni dok','Drveni gat','Дрвени док'),
 line('Twin lanterns','Dva fenjera','Dva lampiona','Два фењера'),
 line('Jade pavilion','Paviljon od žada','Paviljon od žada','Павиљон од жада'),
 line('Floating lights','Plutajući fenjeri','Plutajući lampioni','Плутајући фењери'),
 line('Ribbon arch','Luk s vrpcama','Luk s vrpcama','Лук с тракама'),
 line('Flying koi','Leteći šaran','Leteći šaran','Летећи шаран'),
]
export const fairText=(locale:Locale,key:keyof typeof words)=>words[key][locale]
export const fairTitle=(locale:Locale,stage:number)=>titles[stage][locale]
