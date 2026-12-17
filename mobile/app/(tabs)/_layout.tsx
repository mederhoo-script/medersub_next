import { Tabs } from 'expo-router';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '@/theme';

const glyphs:Record<string,string>={index:'⌂',services:'＋',history:'↻',account:'◎'};
export default function TabsLayout(){
 const insets=useSafeAreaInsets();
 return <Tabs screenOptions={({route})=>({headerShown:false,tabBarHideOnKeyboard:true,tabBarActiveTintColor:C.purple,tabBarInactiveTintColor:C.muted,tabBarStyle:{height:57+insets.bottom,paddingTop:5,paddingBottom:Math.max(insets.bottom,5),borderTopColor:C.border,backgroundColor:C.card,elevation:10,shadowOpacity:0.08,shadowRadius:10},tabBarLabelStyle:{fontSize:10,fontWeight:'700',marginTop:1},tabBarIcon:({focused,color})=><View style={{width:34,height:29,borderRadius:10,backgroundColor:focused?C.purpleSoft:'transparent',alignItems:'center',justifyContent:'center'}}><Text style={{color,fontSize:19,fontWeight:'800'}}>{glyphs[route.name]||'•'}</Text></View>})}>
  <Tabs.Screen name="index" options={{title:'Home'}}/>
  <Tabs.Screen name="services" options={{title:'Buy'}}/>
  <Tabs.Screen name="history" options={{title:'Activity'}}/>
  <Tabs.Screen name="account" options={{title:'Account'}}/>
 </Tabs>;
}