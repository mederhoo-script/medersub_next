import { useCallback,useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator,RefreshControl,Text,View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { dateTime,naira,titleCase } from '@/lib/format';
import { Page,SectionTitle } from '@/components/ui';
import { C,S } from '@/theme';

export default function Notifications(){
 const [rows,setRows]=useState<any[]>([]);const [busy,setBusy]=useState(true);const [refreshing,setRefreshing]=useState(false);
 const load=useCallback(async()=>{const {data:{session}}=await supabase.auth.getSession();if(!session?.user)return;const {data,error}=await supabase.from('transactions').select('id,type,status,amount,charged_amount,created_at,reference,provider,provider_ref,meta').eq('user_id',session.user.id).order('created_at',{ascending:false}).limit(30);if(!error)setRows(data||[]);},[]);
 useFocusEffect(useCallback(()=>{load().finally(()=>setBusy(false));},[load]));
 const refresh=async()=>{setRefreshing(true);await load();setRefreshing(false);};
 return <Page refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.purple}/>}>
  <View style={{marginBottom:20}}>
   <Text style={{fontSize:25,fontWeight:'900',letterSpacing:-0.7,color:C.text}}>Notifications</Text>
   <Text style={[S.subheading,{marginTop:5}]}>Stay up to date with your wallet activity.</Text>
  </View>
  <View style={{backgroundColor:C.navy,borderRadius:20,padding:17,marginBottom:20,flexDirection:'row',alignItems:'center',gap:12}}>
   <View style={{width:44,height:44,borderRadius:15,backgroundColor:'#FFFFFF18',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:20,color:'#fff'}}>🔔</Text></View>
   <View style={{flex:1}}><Text style={{fontWeight:'900',color:'#fff',fontSize:14}}>Account activity</Text><Text style={{color:'#D9D1F7',fontSize:11,lineHeight:16,marginTop:3}}>Purchase and wallet updates appear here. Push alerts require device notification setup.</Text></View>
  </View>
  <View style={[{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:11}]}><Text style={{fontSize:16,fontWeight:'900',color:C.text}}>Recent updates</Text><Text style={{fontSize:11,fontWeight:'700',color:C.muted}}>LATEST 30</Text></View>
  {busy?<ActivityIndicator color={C.purple} style={{marginTop:30}}/>:rows.length===0?<View style={[S.card,{alignItems:'center',padding:25,marginTop:8}]}><View style={{width:52,height:52,borderRadius:18,backgroundColor:C.purpleSoft,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:23,color:C.purple}}>🔔</Text></View><Text style={{fontSize:15,fontWeight:'900',color:C.text,marginTop:12}}>You're all caught up</Text><Text style={[S.subheading,{textAlign:'center',marginTop:5}]}>New wallet and purchase activity will show here.</Text></View>:rows.map((row,i)=>{const success=String(row.status||'').toLowerCase()==='success';const failed=String(row.status||'').toLowerCase()==='failed';const tint=success?C.green:failed?C.red:C.purple;const soft=success?C.greenSoft:failed?C.redSoft:C.purpleSoft;return <View key={row.id||i} style={[S.card,{padding:15,marginBottom:10,borderRadius:17}]}><View style={{flexDirection:'row',alignItems:'center',gap:11}}><View style={{width:40,height:40,borderRadius:13,backgroundColor:soft,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:16,fontWeight:'900',color:tint}}>{success?'✓':failed?'!':'•'}</Text></View><View style={{flex:1}}><Text style={{fontSize:13,fontWeight:'900',color:C.text}}>{titleCase(row.meta?.service_type||row.type||'Transaction')}</Text><Text style={[S.subheading,{marginTop:3}]}>{row.meta?.mobile||row.meta?.recipient||row.reference||'Wallet activity'}</Text></View><View style={{alignItems:'flex-end'}}><Text style={{fontWeight:'900',fontSize:13,color:C.text}}>{naira(Math.abs(Number(row.charged_amount??row.amount??0)))}</Text><Text style={{fontSize:9,fontWeight:'900',letterSpacing:.5,color:tint,marginTop:4}}>{String(row.status||'pending').toUpperCase()}</Text></View></View><Text style={[S.subheading,{marginTop:11,marginLeft:51,fontSize:11}]}>{dateTime(row.created_at)}</Text></View>;})}
 </Page>;
}