import { useEffect,useState } from 'react';
import { Text,View } from 'react-native';
import { useURL,parse } from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { apiPost } from '@/lib/api';
import { Button,Notice,Page,Brand } from '@/components/ui';
import { C,S } from '@/theme';

export default function AuthCallback(){
 const url=useURL();const [message,setMessage]=useState('Confirming your email address…');const [error,setError]=useState('');
 useEffect(()=>{let active=true;(async()=>{
  try{
   if(!url)throw new Error('The verification link did not include a sign-in code. Open the latest email link again.');
   const parsed=parse(url);const code=typeof parsed.queryParams?.code==='string'?parsed.queryParams.code:null;
   if(!code)throw new Error('The verification link is invalid or has expired. Request a new link.');
   const {data,error:exchangeError}=await supabase.auth.exchangeCodeForSession(code);if(exchangeError)throw exchangeError;
   if(!data.session)throw new Error('Email verification completed, but no session was returned. Sign in to continue.');
   try{await apiPost('/api/auth/ensure-profile',{full_name:data.session.user.user_metadata?.full_name||''});}catch{}
   if(active){setMessage('Your email is verified. Opening your dashboard…');router.replace('/(tabs)');}
  }catch(e){if(active)setError(e instanceof Error?e.message:'Unable to verify this email link.');}
  finally{if(active)void SplashScreen.hideAsync();}
 })();return()=>{active=false;};},[url]);
 return <Page><View style={{paddingTop:28,paddingBottom:22}}><Brand/><Text style={{fontSize:24,fontWeight:'900',color:C.text,marginTop:30}}>Email verification</Text><Text style={[S.subheading,{marginTop:6}]}>Securely finishing your MederSub sign-in.</Text></View><View style={S.card}>{error?<><Notice message={error} type="error"/><Button title="Go to sign in" onPress={()=>router.replace('/(auth)/login')}/></>:<Text style={{color:C.text,fontWeight:'700'}}>{message}</Text>}</View></Page>;
}