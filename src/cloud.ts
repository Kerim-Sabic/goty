import 'react-native-url-polyfill/auto'
import {createClient,type SupabaseClient} from '@supabase/supabase-js'
import {shapeOfBackup,prepareUpload,requireAccount,savedRevision} from '../packages/game-core/backup'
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
export async function userId(forStore=false){
 const {data,error}=await backend().auth.getUser()
 if(error||!data.user||forStore&&data.user.app_metadata?.erasing===true)throw Error('Choose Save your land to connect your account.')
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
 const {data,error}=await backend().auth.getSession()
 return requireAccount(owner,error?undefined:data.session?.user.id)
}
export async function cloudBackup(owner:string):Promise<Backup|null>{
 const client=backend(),user_id=requireAccount(owner,await userId())
 const {error,data}=await client.from('personal_saves').select('user_id,journey,revision').eq('user_id',user_id).maybeSingle()
 await requireSession(owner)
 if(error)throw Error('Could not check the cloud save.')
 if(data===null)return null
 const revision=savedRevision(owner,data)
 if(!shapeOfBackup(data.journey))throw Error('This save needs a compatible version of Witlands.')
 return {revision,journey:data.journey as Journey}
}
export async function syncSave(owner:string,expected:number|null,reviewed:string){
 const client=backend()
 const read=()=>localStorage.getItem('witlands.journey.2')
 if(!reviewed||read()!==reviewed)throw Error('Save changed. Review it again.')
 const user_id=requireAccount(owner,await userId())
 await requireSession(owner)
 const {journey,revision}=prepareUpload(expected,reviewed,read())
 const q=client.from('personal_saves')
 const attempt=expected===null?q.insert({user_id,journey,revision}):q.update({journey,revision}).eq('user_id',user_id).eq('revision',expected)
 const {data,error}=await attempt.select('user_id,revision').maybeSingle()
 await requireSession(owner)
 if(error||!data||savedRevision(owner,data)!==revision)throw Error('Cloud save changed or unavailable. Reopen this screen to check it.')
 if(read()!==reviewed)throw Error('Save changed. Review it again.')
}
export async function removeAccount(owner:string){
 const client=backend()
 requireAccount(owner,await userId())
 await requireSession(owner)
 const {error,data}=await client.functions.invoke('account-delete',{body:{confirm:'delete',user:owner}})
 if(error||data?.deleted!==true||data.user!=null&&data.user!==owner)throw Error('Could not confirm account deletion. Check your connection before trying again.')
 // A deletion reply may arrive after another account has signed in.
 const current=await client.auth.getSession()
 if(!current.error&&current.data.session?.user.id===owner)await client.auth.signOut({scope:'local'})
}
