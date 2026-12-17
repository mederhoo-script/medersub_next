import { useCallback,useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { apiGet } from '@/lib/api';
import { appStorage } from '@/lib/storage';
import { naira, dateTime, titleCase } from '@/lib/format';
import { Brand, Page, SectionTitle } from '@/components/ui';
import { C, S } from '@/theme';

type Tx={id:string;type?:string;status?:string;amount?:number|string;created_at:string;reference?:string;meta?:Record<string,any>};
const services=[['DIGITAL','Digital store','▦'],['AIRTIME','Airtime','◉'],['DATA','Data bundles','▤'],['CABLE','Cable TV','▣'],['ELECTRICITY','Electricity','ϟ'],['EDUCATION','Exam pins','✎']];
export default function Home(){
 const [profile,setProfile]=useState<any>(null);const [tx,setTx]=useState<Tx[]>([]);const [accounts,setAccounts]=useState<any[]>([]);const [loading,setLoading]=useState(true);const [refreshing,setRefreshing]=useState(false);
 const load=useCallback(async()=>{
  const {data:{session}}=await supabase.auth.getSession();const user=session?.user;if(!user){router.replace('/(auth)/login');return;}
  const cacheKey='dashboard-home:'+user.id;const cachedRaw=await appStorage.getItem(cacheKey);let cached:any=null;try{cached=cachedRaw?JSON.parse(cachedRaw):null;}catch{}
  const [{data:p},{data:t,error:txError},{data:wallet,error:walletError}]=await Promise.all([
   supabase.from('profiles').select('id,full_name,email,phone,reward_balance_ngn').eq('id',user.id).maybeSingle(),
   supabase.from('transactions').select('*').eq('user_id',user.id).order('created_at',{ascending:false}).limit(5),
   supabase.from('wallets').select('balance').eq('user_id',user.id).maybeSingle()
  ]);
  const nextProfile={...(p||cached?.profile||{full_name:user.user_metadata?.full_name,email:user.email}),wallets:walletError?(cached?.profile?.wallets||[]):wallet?[wallet]:[]};
  const nextTransactions=txError?(cached?.transactions||[]):((t||[]) as Tx[]);let nextAccounts:any[]=[];
  try{const result=await apiGet<{accounts?:any[]}>('/api/payments/billstack/accounts');nextAccounts=result.accounts||[];}catch{nextAccounts=cached?.accounts||[];}
  setProfile(nextProfile);setTx(nextTransactions);setAccounts(nextAccounts);
  try{await appStorage.setItem(cacheKey,JSON.stringify({profile:nextProfile,transactions:nextTransactions.slice(0,5),accounts:nextAccounts}));}catch{}
 },[]);
 useFocusEffect(useCallback(()=>{load().finally(()=>setLoading(false));},[load]));
 const refresh=async()=>{setRefreshing(true);await load();setRefreshing(false);};
 const balance=profile?.wallets?.[0]?.balance;const firstName=profile?.full_name?.trim()?.split(/\s+/)[0]||'there';const activeAccount=accounts.find(a=>a.status==='active');
 return <Page refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.purple}/>}>
  <View style={[S.row,{marginBottom:22,alignItems:'center'}]}>
   <View style={{flex:1}}><Brand small/><Text style={{color:C.muted,fontSize:13,marginTop:5}}>Good day, {firstName}</Text></View>
   <Pressable accessibilityLabel="Open notifications" onPress={()=>router.push('/notifications')} style={{width:44,height:44,borderRadius:15,backgroundColor:C.card,borderWidth:1,borderColor:C.border,alignItems:'center',justifyContent:'center',marginRight:9}}>
    <Text style={{fontSize:21,color:C.text}}>♧</Text><View style={{position:'absolute',right:9,top:8,width:7,height:7,borderRadius:4,backgroundColor:C.purple,borderWidth:1,borderColor:'#fff'}}/>
   </Pressable>
   <Pressable accessibilityLabel="Open account" onPress={()=>router.push('/(tabs)/account')} style={{width:44,height:44,borderRadius:15,backgroundColor:C.purpleSoft,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:16,fontWeight:'900',color:C.purple}}>{firstName.slice(0,1).toUpperCase()}</Text></Pressable>
  </View>
  <View style={{backgroundColor:C.navy,borderRadius:24,padding:21,marginBottom:24,overflow:'hidden'}}>
   <View style={[S.row,{marginBottom:15}]}><View><Text style={{color:'#D4CCF5',fontSize:11,fontWeight:'800',letterSpacing:1}}>TOTAL WALLET BALANCE</Text><Text style={{color:'#fff',fontSize:30,fontWeight:'900',letterSpacing:-0.7,marginTop:8}}>{balance===undefined?'Balance unavailable':naira(balance)}</Text></View><View style={{width:42,height:42,borderRadius:14,backgroundColor:'#FFFFFF1A',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:22,color:'#fff'}}>₦</Text></View></View>
   <View style={{height:1,backgroundColor:'#FFFFFF24',marginBottom:15}}/>
   <View style={[S.row,{gap:10}]}>
    <Pressable onPress={()=>router.push('/fund')} style={{flex:1,backgroundColor:C.blueAccent,borderRadius:13,paddingVertical:13,alignItems:'center'}}><Text style={{color:'#fff',fontWeight:'800',fontSize:13}}>＋  Add money</Text></Pressable>
    <Pressable onPress={()=>router.push('/(tabs)/history')} style={{flex:1,borderWidth:1,borderColor:'#FFFFFF55',borderRadius:13,paddingVertical:13,alignItems:'center'}}><Text style={{color:'#fff',fontWeight:'800',fontSize:13}}>Transaction history</Text></Pressable>
   </View>
  </View>
  <View style={[S.row,{marginBottom:13}]}><View><Text style={{fontSize:18,fontWeight:'900',color:C.text}}>What do you need?</Text><Text style={[S.subheading,{marginTop:3}]}>Your everyday payments, made simple.</Text></View><Pressable onPress={()=>router.push('/(tabs)/services')}><Text style={{color:C.purple,fontWeight:'800',fontSize:12}}>View all</Text></Pressable></View>
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:11,marginBottom:23}}>
   {services.map(([type,label,glyph],i)=><Pressable key={type} onPress={()=>type==='DIGITAL'?router.push('/digital-products'):router.push({pathname:'/service/[type]',params:{type}})} style={[S.card,{width:'48%',flexGrow:1,padding:14,borderRadius:17,minHeight:100,justifyContent:'space-between'}]}>
    <View style={{width:38,height:38,borderRadius:12,backgroundColor:i%2===0?C.purpleSoft:'#EAF1FF',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:19,fontWeight:'900',color:i%2===0?C.purple:C.blueAccent}}>{glyph}</Text></View>
    <View style={[S.row,{marginTop:10}]}><Text style={{fontSize:13,fontWeight:'800',color:C.text}}>{label}</Text><Text style={{fontSize:19,color:C.muted}}>›</Text></View>
   </Pressable>)}
  </View>
  {activeAccount?<Pressable onPress={()=>router.push('/fund')} style={[S.card,{marginBottom:22,borderRadius:17,padding:16}]}><View style={S.row}><Text style={{fontWeight:'800',color:C.text}}>Your transfer account</Text><Text style={{fontSize:11,color:C.green,fontWeight:'800'}}>ACTIVE</Text></View><Text style={{fontSize:21,fontWeight:'900',color:C.purple,marginTop:8,letterSpacing:0.5}}>{activeAccount.account_number}</Text><Text style={[S.subheading,{marginTop:3}]}>{activeAccount.bank_name} · {activeAccount.account_name}</Text></Pressable>:null}
  <View style={[S.row,{marginBottom:12}]}><Text style={{fontSize:18,fontWeight:'900',color:C.text}}>Recent activity</Text><Pressable onPress={()=>router.push('/(tabs)/history')}><Text style={{color:C.purple,fontWeight:'800'}}>See all</Text></Pressable></View>
  {loading?<ActivityIndicator color={C.purple} style={{marginVertical:24}}/>:<View style={[S.card,{paddingVertical:5,borderRadius:17}]}>{tx.length===0?<Text style={[S.subheading,{padding:13}]}>Your recent transactions will appear here.</Text>:tx.map((item,i)=><View key={item.id||i} style={{paddingVertical:13,borderBottomWidth:i===tx.length-1?0:1,borderBottomColor:C.border}}><View style={S.row}><Text style={{fontWeight:'800',color:C.text,flex:1}}>{titleCase(item.meta?.service_type||item.type||'Transaction')}</Text><Text style={{fontWeight:'900',color:C.text}}>{naira(Math.abs(Number(item.amount||0)))}</Text></View><View style={[S.row,{marginTop:6}]}><Text style={S.subheading}>{dateTime(item.created_at)}</Text><Text style={{fontSize:10,fontWeight:'900',letterSpacing:.4,color:item.status==='success'?C.green:item.status==='failed'?C.red:C.amber}}>{String(item.status||'pending').toUpperCase()}</Text></View></View>)}</View>}
 </Page>;
}