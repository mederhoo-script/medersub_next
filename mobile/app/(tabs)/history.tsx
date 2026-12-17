import { useCallback,useEffect,useState } from 'react';
import { ActivityIndicator, RefreshControl, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { naira,dateTime,titleCase } from '@/lib/format';
import { Page,SectionTitle } from '@/components/ui';
import { C,S } from '@/theme';
export default function History(){
 const [rows,setRows]=useState<any[]>([]);const [busy,setBusy]=useState(true);const [refreshing,setRefreshing]=useState(false);
 const load=useCallback(async()=>{const {data:{user}}=await supabase.auth.getUser();if(!user)return;const {data,error}=await supabase.from('transactions').select('*').eq('user_id',user.id).order('created_at',{ascending:false}).limit(100);if(!error)setRows(data||[]);},[]);
 useEffect(()=>{load().finally(()=>setBusy(false));},[load]);
 const refresh=async()=>{setRefreshing(true);await load();setRefreshing(false);};
 return <View style={S.screen}><View style={{padding:20,paddingBottom:4}}><SectionTitle title="Transactions" sub="Your wallet activity and service purchases."/></View><View style={{flex:1}}><RefreshControl refreshing={refreshing} onRefresh={refresh}/>{busy?<ActivityIndicator color={C.blue} style={{marginTop:35}}/>:rows.length===0?<Text style={[S.subheading,{textAlign:'center',marginTop:40}]}>No transactions yet.</Text>:rows.map((row,i)=><View key={row.id||i} style={{marginHorizontal:18,marginBottom:10,padding:16,backgroundColor:C.card,borderRadius:15,borderWidth:1,borderColor:C.border}}><View style={S.row}><Text style={{color:C.text,fontSize:15,fontWeight:'800',flex:1}}>{titleCase(row.meta?.service_type||row.type||'Transaction')}</Text><Text style={{color:C.text,fontWeight:'900'}}>{naira(Math.abs(Number(row.amount||0)))}</Text></View><Text style={[S.subheading,{marginTop:6}]}>{row.meta?.mobile||row.meta?.mobileNumber||row.meta?.recipient||row.reference||'Wallet transaction'}</Text><View style={[S.row,{marginTop:10}]}><Text style={{color:C.muted,fontSize:11}}>{dateTime(row.created_at)}</Text><Text style={{fontSize:11,fontWeight:'900',color:row.status==='success'?C.green:row.status==='failed'?C.red:C.amber}}>{String(row.status||'pending').toUpperCase()}</Text></View></View>)}</View></View>;
}