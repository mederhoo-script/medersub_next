import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { Brand, Button, Field, Page, Notice } from '@/components/ui';
import { C, S } from '@/theme';

export default function ForgotPassword(){
 const [email,setEmail]=useState('');const [busy,setBusy]=useState(false);const [sent,setSent]=useState(false);
 const submit=async()=>{if(!email.trim()){Alert.alert('Enter your email','We need your account email to send a reset link.');return;}setBusy(true);try{const {error}=await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(),{redirectTo:'com.medersub.app://reset-password'});if(error)throw error;setSent(true);}catch(e){Alert.alert('Unable to send link',e instanceof Error?e.message:'Try again later.');}finally{setBusy(false);}};
 return <Page><View style={{paddingTop:38,paddingBottom:24}}><Brand/><Text style={{fontSize:25,fontWeight:'900',color:C.text,marginTop:40}}>Reset password</Text><Text style={[S.subheading,{marginTop:6}]}>We’ll send a password recovery link to your email.</Text></View><View style={S.card}><Field label="Email address" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none"/>{sent?<Notice message="If an account exists for this email, a recovery link has been sent. Open it on this device to continue." type="success"/>:null}<Button title="Send recovery link" onPress={submit} loading={busy}/><Link href="/(auth)/login" style={{textAlign:'center',color:C.blue,fontWeight:'700',marginTop:20}}>Back to sign in</Link></View></Page>;
}