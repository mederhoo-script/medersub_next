import { Tabs } from 'expo-router';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '@/theme';

const tabs:Record<string,{icon:string;activeIcon:string}> = {
 index:{icon:'⌂',activeIcon:'⌂'},
 services:{icon:'▦',activeIcon:'▦'},
 history:{icon:'↻',activeIcon:'↻'},
 account:{icon:'◉',activeIcon:'◉'}
};

export default function TabsLayout(){
 const insets=useSafeAreaInsets();
 return <Tabs screenOptions={({route})=>({
  headerShown:false,
  tabBarHideOnKeyboard:true,
  tabBarActiveTintColor:C.purple,
  tabBarInactiveTintColor:'#8992A8',
  tabBarStyle:{
   height:66+insets.bottom,
   paddingTop:7,
   paddingBottom:Math.max(insets.bottom,7),
   paddingHorizontal:8,
   borderTopWidth:1,
   borderTopColor:'#ECEEF5',
   backgroundColor:C.card,
   elevation:14,
   shadowColor:'#1B1740',
   shadowOpacity:0.09,
   shadowRadius:16,
   shadowOffset:{width:0,height:-5}
  },
  tabBarItemStyle:{paddingTop:1},
  tabBarLabelStyle:{
   fontSize:10,
   fontWeight:'700',
   letterSpacing:0.15,
   marginTop:2,
   marginBottom:1
  },
  tabBarIcon:({focused,color})=>{
   const item=tabs[route.name]||{icon:'•',activeIcon:'•'};
   return <View style={{
    width:52,
    height:30,
    borderRadius:15,
    backgroundColor:focused?'#F0EBFF':'transparent',
    alignItems:'center',
    justifyContent:'center'
   }}>
    <Text style={{color,fontSize:20,fontWeight:focused?'900':'600',lineHeight:24}}>
     {focused?item.activeIcon:item.icon}
    </Text>
   </View>;
  }
 })}>
  <Tabs.Screen name="index" options={{title:'Home'}}/>
  <Tabs.Screen name="services" options={{title:'Buy'}}/>
  <Tabs.Screen name="history" options={{title:'Activity'}}/>
  <Tabs.Screen name="account" options={{title:'Account'}}/>
 </Tabs>;
}
