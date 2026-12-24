import { Text, View, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Page, SectionTitle } from '@/components/ui';
import { C, S } from '@/theme';

const items=[['AIRTIME','Airtime top-up','Recharge any network','◉'],['DATA','Data bundles','Buy internet data','▤'],['RECHARGE_PIN','Recharge PINs','Buy printable network recharge cards','▣'],['CABLE','Cable TV','Renew your TV subscription','▣'],['ELECTRICITY','Electricity','Pay your electricity bill','ϟ'],['EDUCATION','Education pins','Purchase exam pins','✎'],['DIGITAL','Digital products','Shop digital goods and services','▣']];
export default function Services(){
 return <Page><SectionTitle title="Buy a service" sub="Choose a service to continue."/><View style={{gap:12}}>{items.map(([type,title,sub,icon])=><Pressable key={type} onPress={()=>type==='DIGITAL'?router.push('/digital-products'):router.push({pathname:'/service/[type]',params:{type}})} style={[S.card,{flexDirection:'row',alignItems:'center',gap:14}]}>
 <View style={{width:48,height:48,borderRadius:15,backgroundColor:C.blueSoft,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:23,color:C.blue,fontWeight:'800'}}>{icon}</Text></View><View style={{flex:1}}><Text style={{fontSize:16,fontWeight:'800',color:C.text}}>{title}</Text><Text style={[S.subheading,{marginTop:3}]}>{sub}</Text></View><Text style={{fontSize:22,color:C.muted}}>›</Text>
 </Pressable>)}</View></Page>;
}