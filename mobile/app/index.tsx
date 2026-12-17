import { useEffect,useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { supabase } from '@/lib/supabase';
import { C } from '@/theme';

export default function Index() {
  const [ready,setReady]=useState(false);
  const [signedIn,setSignedIn]=useState(false);
  useEffect(()=>{
    let active=true;
    supabase.auth.getSession().then(({data})=>{if(active){setSignedIn(Boolean(data.session));setReady(true);void SplashScreen.hideAsync();}}).catch(()=>{if(active){setReady(true);void SplashScreen.hideAsync();}});
    const {data:listener}=supabase.auth.onAuthStateChange((_event,session)=>{if(active)setSignedIn(Boolean(session));});
    return ()=>{active=false;listener.subscription.unsubscribe();};
  },[]);
  if(!ready)return <View style={{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:C.bg}}><ActivityIndicator size="large" color={C.blue}/></View>;
  return <Redirect href={signedIn?'/(tabs)':'/(auth)/login'}/>;
}