import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { C } from '@/theme';
import { startAuthLifecycle } from '@/lib/auth-lifecycle';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(()=>{startAuthLifecycle();},[]);
  return <>
    <StatusBar style="dark" />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: 'slide_from_right' }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="service/[type]" options={{ headerShown: true, title: 'Buy a service', headerStyle: { backgroundColor: C.card }, headerTintColor: C.text, headerTitleStyle: { fontWeight: '800' } }} />
      <Stack.Screen name="digital-products" options={{ headerShown: true, title: "Digital products", headerStyle: { backgroundColor: C.card }, headerTintColor: C.text, headerTitleStyle: { fontWeight: "800" } }} />
      <Stack.Screen name="digital-orders" options={{ headerShown: true, title: "Digital orders", headerStyle: { backgroundColor: C.card }, headerTintColor: C.text, headerTitleStyle: { fontWeight: "800" } }} />
      <Stack.Screen name="fund" options={{ headerShown: true, title: 'Fund wallet', headerStyle: { backgroundColor: C.card }, headerTintColor: C.text, headerTitleStyle: { fontWeight: '800' } }} />
      <Stack.Screen name="notifications" options={{ headerShown: true, title: 'Notifications', headerStyle: { backgroundColor: C.card }, headerTintColor: C.text, headerTitleStyle: { fontWeight: '800' } }} />
      <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
      <Stack.Screen name="reset-password" options={{ headerShown: false }} />
    </Stack>
  </>;
}