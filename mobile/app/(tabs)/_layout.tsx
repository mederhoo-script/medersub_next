import { Tabs } from 'expo-router';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '@/theme';

const glyphs:Record<string,string>={index:'⌂',services:'▦',history:'↻',account:'●'};
export default function TabsLayout(){
 const insets=useSafeAreaInsets();
 return <Tabs screenOptions={({route})=>({headerShown:false,tabBarHideOnKeyboard:true,tabBarActiveTintColor:C.purple,tabBarInactiveTintColor:C.muted,tabBarStyle:{height:58+insets.bottom,paddingTop:4,paddingBottom:Math.max(insets.bottom,4),borderTopWidth:1,borderTopColor:C.border,backgroundColor:C.card,elevation:8,shadowOpacity:0.07,shadowRadius:12,shadowOffset:{width:0,height:-3}},tabBarLabelStyle:{fontSize:10,fontWeight:'800',marginTop:0,marginBottom:1},tabBarIcon:({focused,color})=><View style={{width:34,height:27,borderRadius:9,backgroundColor:focused?C.purpleSoft:'transparent',alignItems:'center',justifyContent:'center'}}><Text style={{color,fontSize:18,fontWeight:'800'}}>{glyphs[route.name]||'•'}</Text></View>})}>
  <Tabs.Screen name="index" options={{title:'Home'}}/>
  <Tabs.Screen name="services" options={{title:'Buy'}}/>
  <Tabs.Screen name="history" options={{title:'Activity'}}/>
  <Tabs.Screen name="account" options={{title:'Account'}}/>
 </Tabs>;
}