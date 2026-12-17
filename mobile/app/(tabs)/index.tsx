import { useCallback,useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, Text, View } from 'react-native';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { apiGet } from '@/lib/api';
import { appStorage } from '@/lib/storage';
import { naira, dateTime, titleCase } from '@/lib/format';
import { Brand, Page, SectionTitle } from '@/components/ui';
import { C, S } from '@/theme';

type Tx={id:string;type?:string;status?:string;amount?:number|string;created_at:string;reference?:string;meta?:Record<string,any>};
export default function Home(){
 const [profile,setProfile]=useState<any>(null);const [tx,setTx]=useState<Tx[]>([]);const [accounts,setAccounts]=useState<any[]>([]);const [loading,setLoading]=useState(true);const [refreshing,setRefreshing]=useState(false);
 const load=useCallback(async()=>{
  const {data:{session}}=await supabase.auth.getSession();const user=session?.user;if(!user){router.replace('/(auth)/login');return;}
  const cacheKey='dashboard-home:'+user.id;
  const cachedRaw=await appStorage.getItem(cacheKey);
  let cached:any=null;try{cached=cachedRaw?JSON.parse(cachedRaw):null;}catch{cached=null;}
  const [{data:p},{data:t,error:txError},{data:wallet,error:walletError}] = await Promise.all([
   supabase.from('profiles').select('id,full_name,email,phone,reward_balance_ngn').eq('id',user.id).maybeSingle(),
   supabase.from('transactions').select('*').eq('user_id',user.id).order('created_at',{ascending:false}).limit(5),
   supabase.from('wallets').select('balance').eq('user_id',user.id).maybeSingle()
  ]);
  const nextProfile={
   ...(p||cached?.profile||{full_name:user.user_metadata?.full_name,email:user.email}),
   wallets:walletError?(cached?.profile?.wallets||[]):wallet?[wallet]:[]
  };
  const nextTransactions=txError?(cached?.transactions||[]):((t||[]) as Tx[]);
  let nextAccounts:any[]=[];
  try{const result=await apiGet<{accounts?:any[]}>('/api/payments/billstack/accounts');nextAccounts=result.accounts||[];}catch{nextAccounts=cached?.accounts||[];}
  setProfile(nextProfile);setTx(nextTransactions);setAccounts(nextAccounts);
  try{await appStorage.setItem(cacheKey,JSON.stringify({profile:nextProfile,transactions:nextTransactions.slice(0,5),accounts:nextAccounts}));}catch{}
 },[]);
 useFocusEffect(useCallback(()=>{load().finally(()=>setLoading(false));},[load]));
 const refresh=async()=>{setRefreshing(true);await load();setRefreshing(false);};
 const balance=profile?.wallets?.[0]?.balance;
 return <Page refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh}/>}>
 <View style={[S.row,{marginBottom:24}]}><View><Brand small/><Text style={[S.subheading,{marginTop:5}]}>Hello, {profile?.full_name?.split(' ')[0]||'there'} 👋</Text></View><Pressable onPress={()=>router.push('/(tabs)/account')} style={{width:42,height:42,borderRadius:21,backgroundColor:C.blueSoft,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:18,color:C.blue,fontWeight:'900'}}>◎</Text></Pressable></View>
 {loading?<ActivityIndicator color={C.blue} size="large"/>:<>
 <View style={{backgroundColor:C.navy,borderRadius:22,padding:22,marginBottom:20}}>
  <Text style={{color:'#C8D2F0',fontSize:12,fontWeight:'700'}}>WALLET BALANCE</Text><Text style={{color:'#fff',fontSize:31,fontWeight:'900',marginTop:9}}>{balance===undefined?'Balance unavailable':naira(balance)}</Text>
  <View style={{flexDirection:'row',gap:10,marginTop:20}}><Pressable onPress={()=>router.push('/fund')} style={{backgroundColor:C.blue,borderRadius:11,paddingHorizontal:17,paddingVertical:11}}><Text style={{color:'#fff',fontWeight:'800'}}>＋ Fund wallet</Text></Pressable><Pressable onPress={()=>router.push('/(tabs)/history')} style={{borderWidth:1,borderColor:'#58658A',borderRadius:11,paddingHorizontal:17,paddingVertical:11}}><Text style={{color:'#fff',fontWeight:'700'}}>History</Text></Pressable></View>
 </View>
 <SectionTitle title="Quick services" sub="Top up and pay bills in seconds."/>
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:10,marginBottom:22}}>{[['DIGITAL','Digital store','▣'],['AIRTIME','Airtime','◉'],['DATA','Data','▤'],['CABLE','Cable TV','▣'],['ELECTRICITY','Electricity','ϟ'],['EDUCATION','Education','✎']].map(([type,label,icon])=><Pressable key={type} onPress={()=>type==='DIGITAL'?router.push('/digital-products'):router.push({pathname:'/service/[type]',params:{type}})} style={[S.card,{width:'48%',flexGrow:1,alignItems:'center',paddingVertical:17}]}><Text style={{fontSize:24,color:C.blue,fontWeight:'800'}}>{icon}</Text><Text style={{color:C.text,fontWeight:'800',marginTop:7}}>{label}</Text></Pressable>)}</View>
 {accounts.find(a=>a.status==='active')?<View style={[S.card,{marginBottom:20}]}><Text style={{fontWeight:'800',color:C.text}}>Your transfer account</Text><Text style={{fontSize:20,fontWeight:'900',color:C.blue,marginTop:8}}>{accounts.find(a=>a.status==='active')?.account_number}</Text><Text style={[S.subheading,{marginTop:4}]}>{accounts.find(a=>a.status==='active')?.bank_name} · {accounts.find(a=>a.status==='active')?.account_name}</Text></View>:null}
 <View style={[S.row,{marginBottom:12}]}><Text style={{fontSize:18,fontWeight:'900',color:C.text}}>Recent transactions</Text><Pressable onPress={()=>router.push('/(tabs)/history')}><Text style={{color:C.blue,fontWeight:'800'}}>See all</Text></Pressable></View>
 <View style={S.card}>{tx.length===0?<Text style={S.subheading}>Your recent transactions will appear here.</Text>:tx.map((item,i)=><View key={item.id||i} style={{paddingVertical:12,borderBottomWidth:i===tx.length-1?0:1,borderBottomColor:C.border}}><View style={S.row}><Text style={{fontWeight:'800',color:C.text}}>{titleCase(item.meta?.service_type||item.type||'Transaction')}</Text><Text style={{fontWeight:'900',color:C.text}}>{naira(Math.abs(Number(item.amount||0)))}</Text></View><View style={[S.row,{marginTop:5}]}><Text style={S.subheading}>{dateTime(item.created_at)}</Text><Text style={{fontSize:11,fontWeight:'800',color:item.status==='success'?C.green:item.status==='failed'?C.red:C.amber}}>{String(item.status||'pending').toUpperCase()}</Text></View></View>)}</View>
 </>}
 </Page>;
}