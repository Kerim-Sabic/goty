import 'react-native-url-polyfill/auto'
import {createClient,type SupabaseClient} from '@supabase/supabase-js'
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
export async function requestSave(email:string){
 const {error}=await backend().auth.signInWithOtp({email:email.trim()})
 if(error)throw error
}
export async function confirmSave(email:string,code:string){
 const {error}=await backend().auth.verifyOtp({email:email.trim(),token:code.trim(),type:'email'})
 if(error)throw error
 await syncSave()
}
export async function syncSave(){
 const client=backend(),user_id=await userId()
 const journey=JSON.parse(localStorage.getItem('witlands.journey.2')??'null')
 if(!journey)throw Error('Play one round to start your save.')
 const {error}=await client.from('personal_saves').upsert({user_id,journey})
 if(error)throw error
}
export async function removeAccount(){
 const client=backend()
 await userId()
 const {error,data}=await client.functions.invoke('account-delete',{body:{confirm:'delete'}})
 if(error||!data?.deleted)throw Error('Account is still active. Try again later.')
 await client.auth.signOut({scope:'local'})
}
