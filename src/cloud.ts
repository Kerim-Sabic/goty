import 'react-native-url-polyfill/auto'
import {createClient,type SupabaseClient} from '@supabase/supabase-js'
import {shapeOfBackup,publicBackup,requireAccount} from '../packages/game-core/backup'
import type {Journey} from './campaign'
import {Platform} from 'react-native'

const url=process.env.EXPO_PUBLIC_SUPABASE_URL
const key=process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
export const configured=!!url&&!!key
let db:SupabaseClient|undefined
export function backend(){
 if(!url||!key)throw Error('This build saves on your device. Cloud sign-in is unavailable.')
 if(!db)db=createClient(url,key,{auth:{storage:localStorage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:Platform.OS==='web'}})
 return db
}
export async function userId(){
 const {data,error}=await backend().auth.getUser()
 if(error||!data.user)throw Error('Choose Save your land to connect your account.')
 return data.user.id
}
export async function requestSave(email:string,shouldCreateUser=true){
 const {error}=await backend().auth.signInWithOtp({email:email.trim(),options:{shouldCreateUser}})
 if(error)throw error
}
export async function confirmSave(email:string,code:string){
 const {error}=await backend().auth.verifyOtp({email:email.trim(),token:code.trim(),type:'email'})
 if(error)throw error
}
export type Backup={revision:number,journey:Journey}
export async function requireSession(owner:string){
 const {data}=await backend().auth.getSession()
 return requireAccount(owner,data.session?.user.id)
}
export async function cloudBackup(owner:string):Promise<Backup|null>{
 const client=backend(),user_id=requireAccount(owner,await userId())
 const {error,data}=await client.from('personal_saves').select('journey,revision').eq('user_id',user_id).maybeSingle()
 await requireSession(owner)
 if(error)throw Error('Could not check the cloud save.')
 if(data&&!shapeOfBackup(data.journey))throw Error('This save needs a compatible version of Witlands.')
 return data as Backup|null
}
export async function syncSave(owner:string,expected:number|null){
 const client=backend(),user_id=requireAccount(owner,await userId())
 const local=JSON.parse(localStorage.getItem('witlands.journey.2')??'null')
 if(!shapeOfBackup(local))throw Error('Play a round before saving.')
 const journey=publicBackup(local)
 const q=client.from('personal_saves')
 const attempt=expected===null?q.insert({user_id,journey,revision:1}):q.update({journey,revision:expected+1}).eq('user_id',user_id).eq('revision',expected)
 const {data,error}=await attempt.select('revision').maybeSingle()
 await requireSession(owner)
 if(error||!data)throw Error('Cloud save changed or unavailable. Reopen this screen to check it.')
}
export async function removeAccount(owner:string){
 const client=backend()
 requireAccount(owner,await userId())
 const {error,data}=await client.functions.invoke('account-delete',{body:{confirm:'delete',user:owner}})
 if(error||!data?.deleted)throw Error('Account is still active. Try again later.')
 if((await client.auth.getSession()).data.session?.user.id===owner)await client.auth.signOut({scope:'local'})
}
