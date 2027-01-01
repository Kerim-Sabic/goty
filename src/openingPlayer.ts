// Let a fresh web visit prepare the very same short stream that the opening
// will request. Do not start playback here. The normal gesture rules apply.
let prepared:HTMLAudioElement|undefined

export function prepareOpening(uri:string){
 if(prepared||typeof Audio==='undefined')return
 const player=new Audio()
 player.preload='auto'
 player.src=uri
 prepared=player
}

export function takeOpening(uri:string){
 const player=prepared
 prepared=undefined
 if(player&&!player.error&&player.src===new URL(uri,document.baseURI).href)return player
 return new Audio(uri)
}
