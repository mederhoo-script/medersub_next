import { useCallback,useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator,RefreshControl,Text,View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { dateTime,naira,titleCase } from '@/lib/format';
import { Page,SectionTitle } from '@/components/ui';
import { C,S } from '@/theme';

export default function Notifications(){
 const [rows,setRows]=useState<any[]>([]);const [busy,setBusy]=useState(true);const [refreshing,setRefreshing]=useState(false);
 const load=useCallback(async()=>{const {data:{session}}=await supabase.auth.getSession();if(!session?.user)return;const {data,error}=await supabase.from('transactions').select('id,type,status,amount,created_at,reference,meta').eq('user_id',session.user.id).order('created_at',{ascending:false}).limit(30);if(!error)setRows(data||[]);},[]);
 useFocusEffect(useCallback(()=>{load().finally(()=>setBusy(false));},[load]));
 const refresh=async()=>{setRefreshing(true);await load();setRefreshing(false);};
 return <Page refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.purple}/>}>
  <SectionTitle title="Notifications" sub="Important updates about your wallet and transactions."/>
  <View style={{backgroundColor:C.purpleSoft,borderRadius:15,padding:14,marginBottom:17}}><Text style={{fontWeight:'800',color:C.purple,fontSize:13}}>Account activity</Text><Text style={{color:C.text,fontSize:12,lineHeight:18,marginTop:4}}>Your latest transaction updates appear here. Push alerts depend on device notification setup.</Text></View>
  {busy?<ActivityIndicator color={C.purple} style={{marginTop:30}}/>:rows.length===0?<View style={[S.card,{alignItems:'center',padding:25,marginTop:8}]}><Text style={{fontSize:30,color:C.purple}}>♧</Text><Text style={{fontSize:15,fontWeight:'800',color:C.text,marginTop:10}}>You're all caught up</Text><Text style={[S.subheading,{textAlign:'center',marginTop:5}]}>New wallet and purchase activity will show here.</Text></View>:rows.map((row,i)=><View key={row.id||i} style={[S.card,{padding:15,marginBottom:10,borderRadius:15}]}><View style={{flexDirection:'row',alignItems:'center',gap:11}}><View style={{width:38,height:38,borderRadius:12,backgroundColor:row.status==='success'?C.greenSoft:row.status==='failed'?C.redSoft:C.purpleSoft,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:17,color:row.status==='success'?C.green:row.status==='failed'?C.red:C.purple}}>●</Text></View><View style={{flex:1}}><Text style={{fontSize:13,fontWeight:'800',color:C.text}}>{titleCase(row.meta?.service_type||row.type||'Transaction')} · {String(row.status||'pending').toUpperCase()}</Text><Text style={[S.subheading,{marginTop:3}]}>{row.meta?.mobile||row.meta?.recipient||row.reference||'Wallet activity'}</Text></View><Text style={{fontWeight:'900',fontSize:13,color:C.text}}>{naira(Math.abs(Number(row.amount||0)))}</Text></View><Text style={[S.subheading,{marginTop:10,marginLeft:49}]}>{dateTime(row.created_at)}</Text></View>)}
 </Page>;
}