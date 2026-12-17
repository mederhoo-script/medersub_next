import { Base64 } from 'js-base64';
import { supabase } from './supabase';

const API_URL=(process.env.EXPO_PUBLIC_API_URL||'https://medersub.vercel.app').replace(/\/$/,'');
const projectRef=(()=>{try{return new URL(process.env.EXPO_PUBLIC_SUPABASE_URL||'').hostname.split('.')[0];}catch{return '';}})();
export class ApiError extends Error{status:number;constructor(message:string,status:number){super(message);this.name='ApiError';this.status=status;}}
async function authCookie(){
 const {data,error}=await supabase.auth.getSession();if(error)throw error;
 let session=data.session;
 if(!session||!projectRef)throw new ApiError('Your session has expired. Please sign in again.',401);
 if((session.expires_at||0)*1000<Date.now()+60000){
  const refreshed=await supabase.auth.refreshSession();
  if(refreshed.error||!refreshed.data.session)throw new ApiError('Your session expired. Please sign in again.',401);
  session=refreshed.data.session;
 }
 const key=`sb-${projectRef}-auth-token`;const encoded=`base64-${Base64.encode(JSON.stringify(session),true)}`;
 if(encoded.length<=3000)return `${key}=${encoded}`;
 const chunks=encoded.match(/.{1,3000}/g)||[];
 return chunks.map((chunk,index)=>`${key}.${index}=${chunk}`).join('; ');
}
export async function api<T>(path:string,init:RequestInit={}):Promise<T>{
 const cookie=await authCookie();const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),25000);
 try{
  const response=await fetch(`${API_URL}${path.startsWith('/')?path:`/${path}`}`,{...init,signal:init.signal||controller.signal,headers:{Accept:'application/json','Content-Type':'application/json',Cookie:cookie,...(init.headers||{})}});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok)throw new ApiError(payload?.error||payload?.message||`Request failed (${response.status})`,response.status);
  return payload as T;
 }catch(error){if(error instanceof ApiError)throw error;if(error instanceof Error&&error.name==='AbortError')throw new Error('Request timed out. Check your connection and try again.');throw new Error('Unable to connect. Check your internet connection and try again.');}
 finally{clearTimeout(timeout);}
}
export const apiGet=<T,>(path:string)=>api<T>(path,{method:'GET'});
export const apiPost=<T,>(path:string,body:unknown)=>api<T>(path,{method:'POST',body:JSON.stringify(body)});