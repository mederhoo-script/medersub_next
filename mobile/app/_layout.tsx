import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { C } from '@/theme';
import { startAuthLifecycle } from '@/lib/auth-lifecycle';

void SplashScreen.preventAutoHideAsync();

const headerOptions={headerShown:true,headerStyle:{backgroundColor:C.card},headerTintColor:C.purple,headerTitleStyle:{fontWeight:'900' as const,color:C.text},headerShadowVisible:false,headerBackTitleVisible:false};

export default function RootLayout() {
  useEffect(()=>{startAuthLifecycle();},[]);
  return <>
    <StatusBar style="dark" backgroundColor={C.bg}/>
    <Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:C.bg},animation:'slide_from_right'}}>
      <Stack.Screen name="(auth)"/>
      <Stack.Screen name="(tabs)"/>
      <Stack.Screen name="service/[type]" options={{...headerOptions,title:'Buy a service'}}/>
      <Stack.Screen name="digital-products" options={{...headerOptions,title:'Digital products'}}/>
      <Stack.Screen name="digital-orders" options={{...headerOptions,title:'Digital orders'}}/>
      <Stack.Screen name="fund" options={{...headerOptions,title:'Fund wallet'}}/>
      <Stack.Screen name="notifications" options={{...headerOptions,title:'Notifications'}}/>
      <Stack.Screen name="auth/callback" options={{headerShown:false}}/>
      <Stack.Screen name="reset-password" options={{headerShown:false}}/>
    </Stack>
  </>;
}