import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '@/theme';

const tab=(glyph:string)=>({color}:{color:any})=><Text style={{color,fontSize:19,fontWeight:'800'}}>{glyph}</Text>;
export default function TabsLayout(){
 const insets=useSafeAreaInsets();
 return <Tabs screenOptions={{headerShown:false,tabBarHideOnKeyboard:true,tabBarActiveTintColor:C.purple,tabBarInactiveTintColor:C.muted,tabBarStyle:{height:58+insets.bottom,paddingTop:5,paddingBottom:Math.max(insets.bottom,5),borderTopColor:C.border,backgroundColor:C.card,elevation:8},tabBarLabelStyle:{fontSize:10,fontWeight:'700'}}}>
  <Tabs.Screen name="index" options={{title:'Home',tabBarIcon:tab('⌂')}}/>
  <Tabs.Screen name="services" options={{title:'Buy',tabBarIcon:tab('＋')}}/>
  <Tabs.Screen name="history" options={{title:'History',tabBarIcon:tab('↻')}}/>
  <Tabs.Screen name="account" options={{title:'Account',tabBarIcon:tab('◎')}}/>
 </Tabs>;
}