import { useCallback,useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, Share, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { appStorage } from '@/lib/storage';
import { naira,dateTime,titleCase } from '@/lib/format';
import { Page,SectionTitle,Button } from '@/components/ui';
import { C,S } from '@/theme';

const receiptFields=(row:any)=>({
 id:row.id,type:row.type,status:row.status,amount:row.amount,charged_amount:row.charged_amount,
 service_type:row.service_type,reference:row.reference,provider:row.provider,provider_ref:row.provider_ref,
 created_at:row.created_at,meta:{service_type:row.meta?.service_type,mobile:row.meta?.mobile,mobileNumber:row.meta?.mobileNumber,recipient:row.meta?.recipient,network:row.meta?.network,plan_name:row.meta?.plan_name,data_plan:row.meta?.data_plan,payment_source:row.meta?.payment_source,balance_before:row.meta?.balance_before,balance_after:row.meta?.balance_after,provider_status:row.meta?.provider_status,provider_message:row.meta?.provider_message,inlomax_id:row.meta?.inlomax_id,provider_ref:row.meta?.provider_ref}
});
const detailRows=(row:any)=>[
 ['Service',titleCase(row.meta?.service_type||row.service_type||row.type||'Transaction')],
 ['Recipient',row.meta?.mobile||row.meta?.mobileNumber||row.meta?.recipient||'—'],
 ['Network',row.meta?.network||'—'],
 ['Plan',row.meta?.plan_name||row.meta?.data_plan||'—'],
 ['Reference',row.reference||'—'],
 ['Provider reference',row.provider_ref||row.meta?.provider_ref||row.meta?.inlomax_id||'—'],
 ['Provider',row.provider||row.meta?.provider||'—'],
 ['Payment source',titleCase(row.meta?.payment_source||'wallet')],
 ['Date',dateTime(row.created_at)],
 ['Wallet before',row.meta?.balance_before!=null?naira(row.meta.balance_before):'—'],
 ['Wallet after',row.meta?.balance_after!=null?naira(row.meta.balance_after):'—']
];
export default function History(){
 const [rows,setRows]=useState<any[]>([]);const [busy,setBusy]=useState(true);const [refreshing,setRefreshing]=useState(false);const [receipt,setReceipt]=useState<any>(null);const [sharing,setSharing]=useState(false);const [loadError,setLoadError]=useState('');
 const load=useCallback(async()=>{
  setLoadError('');
  const {data:{session},error:sessionError}=await supabase.auth.getSession();const user=session?.user;if(sessionError||!user){setLoadError('Sign in again to view your activity.');return;}
  const key='transactions:'+user.id;const cachedRaw=await appStorage.getItem(key);let cached:any[]=[];
  try{cached=cachedRaw?JSON.parse(cachedRaw):[];}catch{}
  const {data,error}=await supabase.from('transactions').select('*').eq('user_id',user.id).order('created_at',{ascending:false}).limit(30);
  if(error){setRows(cached);setLoadError(cached.length?'Showing your saved recent activity. Pull down to retry.':'Unable to load activity. Pull down to try again.');return;}
  const next=data||[];setRows(next);
  try{await appStorage.setItem(key,JSON.stringify(next.slice(0,100).map(receiptFields)));}catch{}
 },[]);
 useFocusEffect(useCallback(()=>{let active=true;setBusy(true);load().finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[load]));
 const refresh=async()=>{setRefreshing(true);try{await load();}finally{setRefreshing(false);}};
 const shareReceipt=async()=>{
  if(!receipt||sharing)return;setSharing(true);
  try{
   const lines=['MederSub transaction receipt',...detailRows(receipt).map(([label,value])=>label+': '+value),
    'Amount: '+naira(Math.abs(Number(receipt.charged_amount??receipt.amount??0))),
    'Status: '+String(receipt.status||'pending').toUpperCase()];
   if(receipt.meta?.provider_status)lines.push('Provider status: '+receipt.meta.provider_status);
   if(receipt.meta?.provider_message)lines.push('Provider message: '+receipt.meta.provider_message);
   await Share.share({message:lines.join('\n')});
  }finally{setSharing(false);}
 };
 const statusColor=(status:string)=>status==='success'?C.green:status==='failed'?C.red:C.amber;
 return <View style={S.screen}>
  <ScrollView contentContainerStyle={{padding:20,paddingBottom:36}} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.purple}/>}>
   <SectionTitle title="Activity" sub="A recent record of your wallet funding and service purchases."/>
   {loadError?<Text style={{color:C.muted,fontSize:11,marginBottom:10}}>{loadError}</Text>:null}
   {busy?<ActivityIndicator color={C.purple} style={{marginTop:35}}/>:rows.length===0?<Text style={[S.subheading,{textAlign:'center',marginTop:40}]}>No past activity yet. Your completed and pending transactions will appear here.</Text>:rows.map((row,i)=><Pressable key={row.id||i} onPress={()=>setReceipt(row)} accessibilityRole="button" accessibilityLabel={'View receipt for '+(row.reference||'transaction')} style={{marginBottom:10,padding:16,backgroundColor:C.card,borderRadius:16,borderWidth:1,borderColor:C.border}}>
    <View style={S.row}><Text style={{color:C.text,fontSize:15,fontWeight:'800',flex:1}}>{titleCase(row.meta?.service_type||row.service_type||row.type||'Transaction')}</Text><Text style={{color:C.text,fontWeight:'900'}}>{naira(Math.abs(Number(row.charged_amount??row.amount??0)))}</Text></View>
    <Text style={[S.subheading,{marginTop:6}]}>{row.meta?.mobile||row.meta?.mobileNumber||row.meta?.recipient||row.reference||'Wallet transaction'}</Text>
    <View style={[S.row,{marginTop:10}]}><Text style={{color:C.muted,fontSize:11}}>{dateTime(row.created_at)}</Text><Text style={{fontSize:11,fontWeight:'900',color:statusColor(String(row.status||'pending').toLowerCase())}}>{String(row.status||'pending').toUpperCase()}</Text></View>
    <Text style={{fontSize:11,color:C.purple,fontWeight:'800',marginTop:9}}>View receipt ›</Text>
   </Pressable>)}
  </ScrollView>
  <Modal visible={Boolean(receipt)} transparent animationType="slide" onRequestClose={()=>setReceipt(null)}>
   <View style={{flex:1,backgroundColor:'#0009',justifyContent:'flex-end'}}>
    <View style={{backgroundColor:C.card,padding:22,paddingBottom:28,borderTopLeftRadius:25,borderTopRightRadius:25,maxHeight:'88%'}}>
     <ScrollView showsVerticalScrollIndicator={false}>
      <Text style={{fontSize:20,fontWeight:'900',color:C.text}}>Transaction receipt</Text>
      <Text style={[S.subheading,{marginTop:4,marginBottom:16}]}>MederSub · Secure Instant Top-up Platform</Text>
      {receipt?<>
       <View style={{backgroundColor:C.bg,borderRadius:15,padding:17,marginBottom:12}}>
        <Text style={{color:C.muted,fontSize:11,fontWeight:'800',letterSpacing:1}}>AMOUNT PAID</Text>
        <Text style={{fontSize:29,fontWeight:'900',color:C.text,marginTop:5}}>{naira(Math.abs(Number(receipt.charged_amount??receipt.amount??0)))}</Text>
        <Text style={{fontSize:12,fontWeight:'900',color:statusColor(String(receipt.status||'pending').toLowerCase()),marginTop:8}}>{String(receipt.status||'pending').toUpperCase()}</Text>
       </View>
       {detailRows(receipt).map(([label,value])=><View key={label} style={[S.row,{paddingVertical:10,borderBottomWidth:1,borderBottomColor:C.border,gap:12}]}>
        <Text style={S.subheading}>{label}</Text><Text selectable style={{color:C.text,fontWeight:'700',maxWidth:'62%',textAlign:'right'}}>{value}</Text>
       </View>)}
       {receipt.meta?.provider_status?<Text style={[S.subheading,{marginTop:12}]}>Provider status: {String(receipt.meta.provider_status)}</Text>:null}
       {receipt.meta?.provider_message?<Text style={[S.subheading,{marginTop:6}]}>{receipt.meta.provider_message}</Text>:null}
       {receipt.meta?.pins?<Text selectable style={[S.subheading,{marginTop:10}]}>PIN details: {JSON.stringify(receipt.meta.pins)}</Text>:null}
      </>:null}
      <View style={{gap:9,marginTop:18}}>
       <Button title={sharing?'Preparing…':'Share receipt'} onPress={shareReceipt} secondary/>
       <Button title="Close receipt" onPress={()=>setReceipt(null)}/>
      </View>
     </ScrollView>
    </View>
   </View>
  </Modal>
 </View>;
}
