import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { C } from '@/theme';

const tab = (glyph: string) => ({ title, color }: { title: string; color: string }) => <Text style={{ color, fontSize: 19, fontWeight: '800' }}>{glyph}</Text>;
export default function TabsLayout() {
  return <Tabs screenOptions={{
    headerShown: false, tabBarActiveTintColor: C.blue, tabBarInactiveTintColor: C.muted,
    tabBarStyle: { height: 66, paddingTop: 8, paddingBottom: 9, borderTopColor: C.border, backgroundColor: C.card },
    tabBarLabelStyle: { fontSize: 11, fontWeight: '700' }
  }}>
    <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: tab('⌂') }} />
    <Tabs.Screen name="services" options={{ title: 'Buy', tabBarIcon: tab('＋') }} />
    <Tabs.Screen name="history" options={{ title: 'History', tabBarIcon: tab('↻') }} />
    <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: tab('◎') }} />
  </Tabs>;
}