import { AppState } from 'react-native';
import { supabase } from './supabase';

let started=false;
export function startAuthLifecycle(){
 if(started)return;
 started=true;
 if(AppState.currentState==='active')void supabase.auth.startAutoRefresh();
 AppState.addEventListener('change',state=>{
  if(state==='active')void supabase.auth.startAutoRefresh();
  else void supabase.auth.stopAutoRefresh();
 });
}