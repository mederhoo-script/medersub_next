import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { apiPost } from '@/lib/api';
import { Brand, Button, Field, Page, Notice } from '@/components/ui';
import { C, S } from '@/theme';

export default function Register() {
  const [name,setName]=useState('');const [phone,setPhone]=useState('');const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [confirm,setConfirm]=useState('');const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
  const submit=async()=>{
    if(!isSupabaseConfigured()){Alert.alert('Setup required','Mobile Supabase environment variables are missing.');return;}
    if(!name.trim()||!phone.trim()||!email.trim()||!password){Alert.alert('Missing details','Complete all fields.');return;}
    if(password.length<6){Alert.alert('Weak password','Password must contain at least 6 characters.');return;}
    if(password!==confirm){Alert.alert('Password mismatch','The passwords do not match.');return;}
    setBusy(true);setMessage('');
    try{
      const {data,error}=await supabase.auth.signUp({email:email.trim().toLowerCase(),password,options:{data:{full_name:name.trim(),phone:phone.trim()}}});
      if(error)throw error;
      if(!data.session){setMessage('Your account was received. Check your email for a confirmation link, then sign in.');return;}
      await apiPost('/api/auth/ensure-profile',{});
      router.replace('/(tabs)');
    }catch(e){Alert.alert('Registration issue',e instanceof Error?e.message:'Unable to create your account. Please try again.');}
    finally{setBusy(false);}
  };
  return <Page><KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined}>
    <View style={{paddingTop:20,paddingBottom:22}}><Brand/><Text style={{fontSize:25,fontWeight:'900',color:C.text,marginTop:28}}>Create account</Text><Text style={[S.subheading,{marginTop:6}]}>Get started with MederSub.</Text></View>
    <View style={S.card}><Field label="Full name" value={name} onChangeText={setName} placeholder="Your full name" autoComplete="name"/><Field label="Phone / WhatsApp number" value={phone} onChangeText={setPhone} placeholder="08012345678" keyboardType="phone-pad"/><Field label="Email address" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none"/><Field label="Password" value={password} onChangeText={setPassword} placeholder="At least 6 characters" secureTextEntry/><Field label="Confirm password" value={confirm} onChangeText={setConfirm} placeholder="Re-enter password" secureTextEntry/>
      {message?<Notice message={message} type="success"/>:null}<Button title="Create account" onPress={submit} loading={busy}/>
    </View><View style={{alignItems:'center',marginTop:20}}><Text style={{color:C.muted}}>Already registered? <Link href="/(auth)/login" style={{color:C.blue,fontWeight:'800'}}>Sign in</Link></Text></View>
  </KeyboardAvoidingView></Page>;
}