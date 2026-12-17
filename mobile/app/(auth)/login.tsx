import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Text, View, Pressable } from 'react-native';
import { Link, router } from 'expo-router';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { Brand, Button, Field, Page } from '@/components/ui';
import { C, S } from '@/theme';

export default function Login() {
  const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [busy,setBusy]=useState(false);
  const submit=async()=>{
    if(!isSupabaseConfigured()){Alert.alert('Setup required','Mobile Supabase environment variables are missing.');return;}
    if(!email.trim()||!password){Alert.alert('Missing details','Enter your email and password.');return;}
    setBusy(true);
    try{
      const {data,error}=await supabase.auth.signInWithPassword({email:email.trim().toLowerCase(),password});
      if(error) throw error;
      if(!data.session||!data.user) throw new Error('Sign-in did not create a session. Please try again.');
      router.replace('/(tabs)');
    }catch(e){Alert.alert('Unable to sign in',e instanceof Error?e.message:'Please check your connection and try again.');}
    finally{setBusy(false);}
  };
  return <Page><KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined}>
    <View style={{paddingTop:38,paddingBottom:30}}><Brand/><Text style={{fontSize:26,fontWeight:'900',color:C.text,marginTop:42}}>Welcome back</Text><Text style={[S.subheading,{marginTop:7}]}>Sign in to manage your wallet and services.</Text></View>
    <View style={S.card}><Field label="Email address" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email"/><Field label="Password" value={password} onChangeText={setPassword} placeholder="Enter your password" secureTextEntry autoComplete="password"/>
      <View style={{alignItems:'flex-end',marginBottom:12}}><Link href="/(auth)/forgot-password" style={{color:C.blue,fontWeight:'700'}}>Forgot password?</Link></View>
      <Button title="Sign in" onPress={submit} loading={busy}/>
    </View>
    <View style={{alignItems:'center',marginTop:22}}><Text style={{color:C.muted}}>New to MederSub? <Link href="/(auth)/register" style={{color:C.blue,fontWeight:'800'}}>Create an account</Link></Text></View>
    <Text style={{textAlign:'center',color:C.muted,fontSize:11,marginTop:38}}>Secure Instant Top-up Platform</Text>
  </KeyboardAvoidingView></Page>;
}