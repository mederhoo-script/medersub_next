import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '@/theme';

function TabIcon({name,focused,color}:{name:string;focused:boolean;color:string}){
 const stroke={backgroundColor:color};
 if(name==='index')return <View style={{width:23,height:23,alignItems:'center',justifyContent:'flex-end'}}>
  <View style={{position:'absolute',top:2,width:15,height:15,borderTopWidth:2.2,borderLeftWidth:2.2,borderColor:color,transform:[{rotate:'45deg'}],borderRadius:2}}/>
  <View style={{width:17,height:12,borderWidth:2.2,borderColor:color,borderTopWidth:0,borderBottomLeftRadius:3,borderBottomRightRadius:3,alignItems:'center',justifyContent:'flex-end'}}><View style={{width:4,height:7,borderTopLeftRadius:2,borderTopRightRadius:2,backgroundColor:color}}/></View>
 </View>;
 if(name==='services')return <View style={{width:22,height:22,flexDirection:'row',flexWrap:'wrap',gap:3,alignContent:'center',justifyContent:'center'}}>{[0,1,2,3].map(i=><View key={i} style={{width:8,height:8,borderRadius:2,borderWidth:2,borderColor:color,backgroundColor:focused?C.purpleSoft:'transparent'}}/>)}</View>;
 if(name==='history')return <View style={{width:22,height:22,borderRadius:11,borderWidth:2.2,borderColor:color,alignItems:'center',justifyContent:'center'}}><View style={{width:2,height:6,backgroundColor:color,position:'absolute',top:4}}/><View style={{width:6,height:2,backgroundColor:color,position:'absolute',top:9,left:9,transform:[{rotate:'25deg'}]}}/></View>;
 return <View style={{width:23,height:23,alignItems:'center',justifyContent:'flex-end'}}>
  <View style={{width:8,height:8,borderRadius:4,borderWidth:2,borderColor:color,marginBottom:2}}/>
  <View style={{width:17,height:9,borderWidth:2,borderColor:color,borderBottomWidth:0,borderTopLeftRadius:10,borderTopRightRadius:10}}/>
 </View>;
}
export default function TabsLayout(){
 const insets=useSafeAreaInsets();
 return <Tabs screenOptions={({route})=>({
  headerShown:false,tabBarHideOnKeyboard:true,
  tabBarActiveTintColor:C.purple,tabBarInactiveTintColor:'#9290A0',
  tabBarStyle:{height:66+insets.bottom,paddingTop:7,paddingBottom:Math.max(insets.bottom,7),paddingHorizontal:8,borderTopWidth:1,borderTopColor:C.border,backgroundColor:C.card,elevation:14,shadowColor:'#1B1740',shadowOpacity:0.08,shadowRadius:16,shadowOffset:{width:0,height:-5}},
  tabBarItemStyle:{paddingTop:1},
  tabBarLabelStyle:{fontSize:10,fontWeight:'700',letterSpacing:0.15,marginTop:3,marginBottom:1},
  tabBarIcon:({focused,color})=><View style={{width:52,height:31,borderRadius:15,backgroundColor:focused?C.purpleSoft:'transparent',alignItems:'center',justifyContent:'center'}}><TabIcon name={route.name} focused={focused} color={color}/></View>
 })}>
  <Tabs.Screen name="index" options={{title:'Home'}}/>
  <Tabs.Screen name="services" options={{title:'Buy'}}/>
  <Tabs.Screen name="history" options={{title:'Activity'}}/>
  <Tabs.Screen name="account" options={{title:'Account'}}/>
 </Tabs>;
}
