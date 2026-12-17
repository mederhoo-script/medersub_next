import { useCallback,useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, Share, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { apiGet } from '@/lib/api';
import { appStorage } from '@/lib/storage';
import { naira, dateTime, titleCase } from '@/lib/format';
import { Brand, Page } from '@/components/ui';
import { C, S } from '@/theme';

type Tx={id:string;type?:string;status?:string;amount?:number|string;charged_amount?:number|string;created_at:string;reference?:string;meta?:Record<string,any>};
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
 const shareAccount=()=>activeAccount?Share.share({message:'MederSub transfer account\nBank: '+(activeAccount.bank_name||'')+'\nAccount name: '+(activeAccount.account_name||'')+'\nAccount number: '+(activeAccount.account_number||'')}):undefined;
 return <Page refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.purple}/>}>
  <View style={[S.row,{marginBottom:22,alignItems:'center'}]}>
   <View style={{flex:1}}><Brand small/><Text style={{color:C.muted,fontSize:12,fontWeight:'600',marginTop:5}}>Your secure everyday wallet</Text></View>
   <Pressable accessibilityRole="button" accessibilityLabel="Open notifications" onPress={()=>router.push('/notifications')} style={{width:44,height:44,borderRadius:15,backgroundColor:C.card,borderWidth:1,borderColor:C.border,alignItems:'center',justifyContent:'center',marginRight:9}}>
    <Text style={{fontSize:22,color:C.navy}}>🔔</Text>
   </Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Open account" onPress={()=>router.push('/(tabs)/account')} style={{width:44,height:44,borderRadius:15,backgroundColor:C.purpleSoft,borderWidth:1,borderColor:'#E2D9FF',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:17,fontWeight:'900',color:C.purple}}>{firstName.slice(0,1).toUpperCase()}</Text></Pressable>
  </View>
  <View style={{marginBottom:16}}>
   <Text style={{fontSize:23,fontWeight:'900',color:C.text,letterSpacing:-0.5}}>Welcome back, {firstName}</Text>
   <Text style={[S.subheading,{marginTop:4}]}>What would you like to do today?</Text>
  </View>
  <View style={{backgroundColor:C.navy,borderRadius:25,padding:21,marginBottom:25,overflow:'hidden'}}>
   <View style={{position:'absolute',right:-32,top:-48,width:150,height:150,borderRadius:75,borderWidth:24,borderColor:'#FFFFFF0D'}}/>
   <View style={{position:'absolute',right:55,bottom:-70,width:140,height:140,borderRadius:70,backgroundColor:'#7047E822'}}/>
   <View style={[S.row,{marginBottom:17}]}>
    <View><Text style={{color:'#D9D1F7',fontSize:11,fontWeight:'800',letterSpacing:1.1}}>WALLET OVERVIEW</Text><Text style={{color:'#FFFFFFA8',fontSize:12,marginTop:5}}>Available balance</Text></View>
    <View style={{paddingHorizontal:11,paddingVertical:7,borderRadius:20,backgroundColor:'#FFFFFF17',flexDirection:'row',alignItems:'center',gap:6}}><View style={{width:6,height:6,borderRadius:3,backgroundColor:'#67D9A5'}}/><Text style={{color:'#F1EDFF',fontSize:10,fontWeight:'800'}}>SECURE WALLET</Text></View>
   </View>
   <Text style={{color:'#fff',fontSize:32,fontWeight:'900',letterSpacing:-1,marginBottom:19}}>{balance===undefined?'Balance unavailable':naira(balance)}</Text>
   <View style={{height:1,backgroundColor:'#FFFFFF25',marginBottom:16}}/>
   <View style={[S.row,{gap:10}]}>
    <Pressable accessibilityRole="button" onPress={()=>router.push('/fund')} style={{flex:1,backgroundColor:C.blueAccent,borderRadius:13,paddingVertical:14,alignItems:'center',justifyContent:'center'}}><Text style={{color:'#fff',fontWeight:'900',fontSize:13}}>＋  Add money</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={()=>router.push('/(tabs)/history')} style={{flex:1,borderWidth:1,borderColor:'#FFFFFF55',borderRadius:13,paddingVertical:13,alignItems:'center',justifyContent:'center'}}><Text style={{color:'#fff',fontWeight:'800',fontSize:13}}>View activity</Text></Pressable>
   </View>
  </View>
  <View style={[S.row,{marginBottom:13}]}><View><Text style={{fontSize:18,fontWeight:'900',color:C.text}}>Explore services</Text><Text style={[S.subheading,{marginTop:3}]}>Payments and top-ups in one place.</Text></View><Pressable onPress={()=>router.push('/(tabs)/services')}><Text style={{color:C.purple,fontWeight:'800',fontSize:12}}>View all  ›</Text></Pressable></View>
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:11,marginBottom:23}}>
   {services.map(([type,label,glyph],i)=><Pressable key={type} accessibilityRole="button" onPress={()=>type==='DIGITAL'?router.push('/digital-products'):router.push({pathname:'/service/[type]',params:{type}})} style={[S.card,{width:'48%',flexGrow:1,padding:14,borderRadius:17,minHeight:103,justifyContent:'space-between'}]}>
    <View style={{width:39,height:39,borderRadius:13,backgroundColor:i%2===0?C.purpleSoft:'#EAF1FF',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:19,fontWeight:'900',color:i%2===0?C.purple:C.blueAccent}}>{glyph}</Text></View>
    <View style={[S.row,{marginTop:10}]}><Text style={{fontSize:13,fontWeight:'800',color:C.text}}>{label}</Text><Text style={{fontSize:19,color:C.muted}}>›</Text></View>
   </Pressable>)}
  </View>
  {activeAccount?<View style={[S.card,{marginBottom:22,borderRadius:18,padding:17}]}>
   <View style={S.row}><View><Text style={{fontWeight:'900',color:C.text,fontSize:15}}>Transfer account</Text><Text style={[S.subheading,{marginTop:3}]}>Fund your wallet by bank transfer</Text></View><View style={{paddingHorizontal:10,paddingVertical:6,borderRadius:20,backgroundColor:C.greenSoft}}><Text style={{fontSize:10,color:C.green,fontWeight:'900'}}>ACTIVE</Text></View></View>
   <Text style={{fontSize:24,fontWeight:'900',color:C.purple,marginTop:15,letterSpacing:0.6}}>{activeAccount.account_number}</Text>
   <Text style={{fontSize:12,fontWeight:'700',color:C.text,marginTop:4}}>{activeAccount.bank_name}</Text>
   <Text style={[S.subheading,{marginTop:2}]}>{activeAccount.account_name}</Text>
   <Pressable accessibilityRole="button" onPress={shareAccount} style={{marginTop:14,backgroundColor:C.purpleSoft,borderRadius:11,paddingVertical:11,alignItems:'center'}}><Text style={{color:C.purple,fontWeight:'900',fontSize:12}}>Share account details</Text></Pressable>
  </View>:null}
  <View style={[S.row,{marginBottom:12}]}><View><Text style={{fontSize:18,fontWeight:'900',color:C.text}}>Recent activity</Text><Text style={[S.subheading,{marginTop:3}]}>Your latest wallet transactions</Text></View><Pressable onPress={()=>router.push('/(tabs)/history')}><Text style={{color:C.purple,fontWeight:'800'}}>See all  ›</Text></Pressable></View>
  {loading?<ActivityIndicator color={C.purple} style={{marginVertical:24}}/>:<View style={[S.card,{paddingVertical:5,borderRadius:17}]}>{tx.length===0?<Text style={[S.subheading,{padding:13}]}>Your recent transactions will appear here.</Text>:tx.map((item,i)=><Pressable accessibilityRole="button" accessibilityLabel="Open transaction history" onPress={()=>router.push('/(tabs)/history')} key={item.id||i} style={{paddingVertical:13,borderBottomWidth:i===tx.length-1?0:1,borderBottomColor:C.border}}><View style={S.row}><Text style={{fontWeight:'800',color:C.text,flex:1}}>{titleCase(item.meta?.service_type||item.type||'Transaction')}</Text><Text style={{fontWeight:'900',color:C.text}}>{naira(Math.abs(Number(item.charged_amount??item.amount??0)))}</Text></View><View style={[S.row,{marginTop:6}]}><Text style={S.subheading}>{dateTime(item.created_at)}</Text><Text style={{fontSize:10,fontWeight:'900',letterSpacing:.4,color:String(item.status).toLowerCase()==='success'?C.green:String(item.status).toLowerCase()==='failed'?C.red:C.amber}}>{String(item.status||'pending').toUpperCase()}</Text></View></Pressable>)}</View>}
 </Page>;
}