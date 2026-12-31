import {useRef} from 'react'

// Retry an interrupted creation from the same screen. The server scopes each
// token to the signed-in host. It never serves as an invite code or a secret.
export function useInviteAttempt(){
 const ids=useRef(new Map<string,string>())
 return {
  id(options:object){
   const key=JSON.stringify(options)
   let id=ids.current.get(key)
   if(!id){
    id=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2).padEnd(12,'0')
    ids.current.set(key,id)
   }
   return id
  },
  clear(options:object){ids.current.delete(JSON.stringify(options))}
 }
}
