import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { C } from '@/theme';

export default function RootLayout() {
  return <>
    <StatusBar style="dark" backgroundColor={C.bg} />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: 'slide_from_right' }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="service/[type]" options={{ headerShown: true, title: 'Buy a service', headerStyle: { backgroundColor: C.card }, headerTintColor: C.text, headerTitleStyle: { fontWeight: '800' } }} />
      <Stack.Screen name="fund" options={{ headerShown: true, title: 'Fund wallet', headerStyle: { backgroundColor: C.card }, headerTintColor: C.text, headerTitleStyle: { fontWeight: '800' } }} />
    </Stack>
  </>;
}