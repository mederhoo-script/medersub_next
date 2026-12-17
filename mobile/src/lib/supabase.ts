import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { appStorage } from './storage';

const supabaseUrl=process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if(!supabaseUrl||!supabaseAnonKey)console.warn('MederSub mobile: Supabase environment variables are not configured.');

export const supabase=createClient(
 supabaseUrl||'https://invalid.supabase.co',
 supabaseAnonKey||'missing-anon-key',
 {auth:{storage:appStorage,autoRefreshToken:true,persistSession:true,detectSessionInUrl:false,flowType:'pkce'},global:{headers:{'X-Client-Info':'medersub-native/1.0.0'}}}
);
export const isSupabaseConfigured=()=>Boolean(supabaseUrl&&supabaseAnonKey);