import { useEffect,useState } from 'react';
import { Alert,Text,View } from 'react-native';
import { useURL,parse } from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { Button,Field,Notice,Page,Brand } from '@/components/ui';
import { C,S } from '@/theme';

export default function ResetPassword(){
 const url=useURL();const [ready,setReady]=useState(false);const [password,setPassword]=useState('');const [confirm,setConfirm]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 useEffect(()=>{let active=true;(async()=>{
  if(url){try{
   const parsed=parse(url);const query=parsed.queryParams||{};const hash=url.split('#')[1]||'';const hashParams=new URLSearchParams(hash);
   const code=typeof query.code==='string'?query.code:null;
   const accessToken=hashParams.get('access_token');const refreshToken=hashParams.get('refresh_token');
   if(code){const {error:exchangeError}=await supabase.auth.exchangeCodeForSession(code);if(exchangeError)throw exchangeError;}
   else if(accessToken&&refreshToken){const {error:sessionError}=await supabase.auth.setSession({access_token:accessToken,refresh_token:refreshToken});if(sessionError)throw sessionError;}
  }catch(e){if(active)setError(e instanceof Error?e.message:'The recovery link is invalid or expired.');}}
  const {data}=await supabase.auth.getSession();if(active){if(!data.session&&!error)setError('Open the password reset link from your email again.');setReady(true);void SplashScreen.hideAsync();}
 })();return()=>{active=false;};},[url]);
 const save=async()=>{if(password.length<8||password!==confirm){Alert.alert('Check your password','Use at least 8 characters and enter matching passwords.');return;}setBusy(true);try{const {error}=await supabase.auth.updateUser({password});if(error)throw error;Alert.alert('Password updated','Your password has been changed.');router.replace('/(tabs)');}catch(e){Alert.alert('Unable to update password',e instanceof Error?e.message:'Try again.');}finally{setBusy(false);}};
 return <Page><View style={{paddingTop:28,paddingBottom:24}}><Brand/><Text style={{fontSize:25,fontWeight:'900',color:C.text,marginTop:35}}>Choose a new password</Text><Text style={[S.subheading,{marginTop:6}]}>Set a new password for your MederSub account.</Text></View><View style={S.card}>{error?<Notice message={error} type="error"/>:null}{ready?<><Field label="New password" value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 8 characters"/><Field label="Confirm password" value={confirm} onChangeText={setConfirm} secureTextEntry placeholder="Re-enter password"/><Button title="Update password" onPress={save} loading={busy}/></>:<Text style={S.subheading}>Validating your recovery link…</Text>}</View></Page>;
}