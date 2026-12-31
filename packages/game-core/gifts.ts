// A local playtest has no product IDs, store rights, balances or Save mutations.
// An invitation names one sender and, after acceptance, exactly one recipient.
export const giftKinds=['medal','festival'] as const
export const salutations=['together','thanks','bravo'] as const
export type GiftKind=typeof giftKinds[number]
export type Salutation=typeof salutations[number]
export const inviteLifetime=24*60*60*1000
export const codeAlphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const giftCode=(input:string)=>input.toUpperCase().replace(/[ -]/g,'')
export const validCode=(value:string)=>value.length===8&&[...value].every(c=>codeAlphabet.includes(c))

export type GiftStage='invite'|'accepted'|'delivered'|'expired'|'withdrawn'|'reversed'
export type GiftCard={
 code:string,kind:GiftKind,message:Salutation,stage:GiftStage,expires:number,sender:boolean
}
export type GiftState={
 next:string,crew:boolean,active?:GiftCard,recent:GiftCard[],badges:GiftCard[],
 reveal?:GiftCard,worn?:string,published:boolean,board:Record<GiftKind,number>
}
export type GiftAsk=
 |{op:'state'}
 |{op:'create',attempt:string,kind:GiftKind,message:Salutation}
 |{op:'inspect'|'accept'|'send'|'withdraw'|'reverse'|'seen',code:string}
 |{op:'wear'|'publish',code:string,enabled:boolean}
export type GiftFault='login'|'invalid'|'missing'|'self'|'busy'|'crew'|'duplicate'|'expired'|
 'closed'|'forbidden'|'limit'|'notReady'|'stale'|'offline'
export type GiftReply={ok:true,test:true,state:GiftState,preview?:GiftCard}|{ok:false,error:GiftFault}

export function parseGift(input:unknown):GiftAsk|undefined{
 if(!input||typeof input!=='object'||Array.isArray(input))return
 const a=input as Record<string,unknown>,keys=Object.keys(a)
 if(typeof a.op!=='string'||!keys.includes('op'))return
 if(a.op==='state'&&keys.length===1)return {op:'state'}
 if(a.op==='create'&&keys.length===4&&typeof a.attempt==='string'&&a.attempt.length===36&&
   giftKinds.includes(a.kind as GiftKind)&&salutations.includes(a.message as Salutation)&&
   keys.every(k=>['op','attempt','kind','message'].includes(k))){
  return {op:'create',attempt:a.attempt,kind:a.kind as GiftKind,message:a.message as Salutation}
 }
 if(!keys.includes('code')||typeof a.code!=='string'||!validCode(a.code))return
 const code=a.code
 if((a.op==='wear'||a.op==='publish')&&typeof a.enabled==='boolean'&&keys.length===3&&keys.includes('enabled'))
  return {op:a.op,code,enabled:a.enabled}
 if(keys.length===2)switch(a.op){
  case 'inspect':case 'accept':case 'send':case 'withdraw':case 'reverse':case 'seen':
   return {op:a.op,code}
 }
}
