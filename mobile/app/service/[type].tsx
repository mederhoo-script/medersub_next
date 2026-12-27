import { useEffect,useMemo,useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { useLocalSearchParams,router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { apiGet,apiPost,ApiError } from '@/lib/api';
import { naira } from '@/lib/format';
import { calculateDataProfit,educationProfitPerPin,globalMarkup,type PricingSettings } from '@/lib/pricing';
import { Button,Field,Notice,Page,SectionTitle } from '@/components/ui';
import { C,S } from '@/theme';

type Item=Record<string,any>;
const moneyNumber=(value:unknown)=>Number(String(value??0).replace(/,/g,''))||0;
const networks=[{name:'MTN',id:'MTN',serviceID:'1'},{name:'Airtel',id:'AIRTEL',serviceID:'2'},{name:'Glo',id:'GLO',serviceID:'3'},{name:'9mobile',id:'9MOBILE',serviceID:'4'}];
const serviceNames:Record<string,string>={AIRTIME:'Airtime top-up',DATA:'Data bundles',CABLE:'Cable TV',ELECTRICITY:'Electricity',EDUCATION:'Education pins',RECHARGE_PIN:'Recharge PINs'};
export default function ServicePurchase(){
 const {type:rawType}=useLocalSearchParams<{type:string}>();const type=String(rawType||'AIRTIME').toUpperCase();
 const [catalog,setCatalog]=useState<any>(null);const [loading,setLoading]=useState(true);const [selectedNetwork,setSelectedNetwork]=useState('MTN');const [selected,setSelected]=useState<Item|null>(null);const [phone,setPhone]=useState('');const [amount,setAmount]=useState('');const [quantity,setQuantity]=useState('1');const [meterType,setMeterType]=useState(1);const [verified,setVerified]=useState<any>(null);const [busy,setBusy]=useState(false);const [status,setStatus]=useState<{text:string;kind:'success'|'error'|'info'}|null>(null);const [showPin,setShowPin]=useState(false);const [pin,setPin]=useState('');const [purchaseOutcome,setPurchaseOutcome]=useState<'success'|'pending'|'failed'|'unknown'|null>(null);const [requestId,setRequestId]=useState('');
 const [customerName,setCustomerName]=useState('');const [rewardBalance,setRewardBalance]=useState(0);const [paymentSource,setPaymentSource]=useState<'wallet'|'reward'>('wallet');const [pricing,setPricing]=useState<PricingSettings>({});const [portedNumber,setPortedNumber]=useState(true);const [beneficiaries,setBeneficiaries]=useState<string[]>([]);const [dataCategory,setDataCategory]=useState('HOT');
 useEffect(()=>{supabase.auth.getSession().then(async({data})=>{if(data.session?.user){const {data:profile}=await supabase.from('profiles').select('reward_balance_ngn').eq('id',data.session.user.id).maybeSingle();setRewardBalance(Number(profile?.reward_balance_ngn||0));}});},[]);
 useEffect(()=>{apiGet<any>('/api/pricing').then(d=>{if(d.status==='success')setPricing(d.data||{});}).catch(()=>{});supabase.auth.getSession().then(async({data})=>{if(!data.session?.user)return;const {data:rows}=await supabase.from('transactions').select('type,status,meta').eq('user_id',data.session.user.id).order('created_at',{ascending:false}).limit(100);const nums=(rows||[]).filter((row:any)=>String(row.meta?.service_type||row.type||'').toUpperCase().includes(type)&&String(row.status||'').toLowerCase()!=='failed').map((row:any)=>row.meta?.mobile||row.meta?.mobileNumber||row.meta?.mobile_number||row.meta?.phone||row.meta?.recipient).filter(Boolean);setBeneficiaries(Array.from(new Set(nums)).slice(0,12));});},[type]);
 useEffect(()=>{let active=true;apiGet<any>('/api/services').then(data=>{if(active){setCatalog(data?.data||{});}}).catch(e=>{if(active)setStatus({text:e.message,kind:'error'});}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
 const plans:Item[]=useMemo(()=>{
  if(type==='DATA')return (catalog?.dataPlans||[]).filter((p:Item)=>String(p.network||'').toUpperCase()===selectedNetwork);
  if(type==='CABLE')return (catalog?.cablePlans||[]).filter((p:Item)=>String(p.cable||'').toUpperCase()===selectedNetwork);
  if(type==='ELECTRICITY')return catalog?.electricity||[];
  if(type==='EDUCATION')return catalog?.education||[];
  if(type==='RECHARGE_PIN')return (catalog?.rechargePinPlans||[]).filter((p:Item)=>String(p.network||'').toUpperCase()===selectedNetwork);
  return [];
 },[catalog,type,selectedNetwork]);
 const choices=type==='AIRTIME'?networks: type==='CABLE'?Array.from(new Set<string>((catalog?.cablePlans||[]).map((p:Item)=>String(p.cable||'').toUpperCase()))).map((n:string)=>({id:n,name:n,serviceID:''})):type==='ELECTRICITY'?plans.map((p:Item)=>({id:p.disco,name:p.disco,serviceID:p.serviceID})):type==='EDUCATION'?plans.map((p:Item)=>({id:p.serviceID,name:p.type||p.name||p.exam||p.service||p.serviceName,serviceID:p.serviceID})):type==='RECHARGE_PIN'?[{id:'MTN',name:'MTN'},{id:'AIRTEL',name:'Airtel'},{id:'GLO',name:'Glo'},{id:'9MOBILE',name:'9mobile'}]:networks;
 const selectedChoice=choices.find((n:any)=>String(n.id).toUpperCase()===selectedNetwork)||choices[0];
 const isSocialPlan=(p:Item)=>/social/i.test(String(p.dataType||'')+' '+String(p.dataPlan||''));
 const sizeInMb=(value:string)=>{const match=value.toLowerCase().match(/(\d+(?:\.\d+)?)\s*(mb|gb|g|m)/);if(!match)return 0;const n=Number(match[1]);return match[2]==='gb'||match[2]==='g'?n*1024:n;};
 const availableCategories=Array.from(new Set(plans.map((p:Item)=>String(p.dataType||'').trim()).filter(Boolean)));
 const preferredCategories=['HOT','SME2','Share','SME'];
 const dataCategories=[...preferredCategories.filter(category=>availableCategories.some(value=>value.toUpperCase()===category.toUpperCase())).map(category=>availableCategories.find(value=>value.toUpperCase()===category.toUpperCase())!),...availableCategories.filter(category=>!preferredCategories.some(value=>value.toUpperCase()===category.toUpperCase())),...(plans.some(isSocialPlan)&&!availableCategories.some(value=>value.toUpperCase()==='SOCIAL BUNDLES')?['SOCIAL BUNDLES']:[])];
 const displayedDataCategories=dataCategories.length?dataCategories:['ALL'];
 const visibleDataPlans=dataCategory.toUpperCase()==='ALL'?plans:dataCategory.toUpperCase()==='SOCIAL BUNDLES'?plans.filter(isSocialPlan):plans.filter((p:Item)=>String(p.dataType||'').trim().toUpperCase()===dataCategory.toUpperCase());
 useEffect(()=>{if(!displayedDataCategories.includes(dataCategory))setDataCategory(displayedDataCategories[0]||'ALL');},[dataCategories.join('|'),dataCategory]);

 useEffect(()=>{if(choices.length&&!choices.some((n:any)=>String(n.id).toUpperCase()===selectedNetwork)){setSelectedNetwork(String(choices[0].id).toUpperCase());setSelected(null);}},[choices,selectedNetwork]);
 useEffect(()=>{if(type==='DATA'){setSelected(visibleDataPlans[0]||null);}else if(type==='CABLE'){setSelected(plans[0]||null);}else if(type==='EDUCATION'){setSelected(plans.find((p:Item)=>String(p.serviceID).toUpperCase()===selectedNetwork)||plans[0]||null);}else if(type==='RECHARGE_PIN'){setSelected(plans[0]||null);}else if(type==='ELECTRICITY'){setSelected(plans.find((p:Item)=>String(p.disco).toUpperCase()===selectedNetwork)||plans[0]||null);}},[plans,type,selectedNetwork,dataCategory]);
 const quantityCount=Math.max(1,Number(quantity)||1);
 const baseAmount=type==='AIRTIME'||type==='ELECTRICITY'?Number(amount):type==='RECHARGE_PIN'?moneyNumber(selected?.amount)*quantityCount:moneyNumber(selected?.amount)*(type==='EDUCATION'?quantityCount:1);
 const estimatedTotal=type==='AIRTIME'?baseAmount*(1-(selectedNetwork==='MTN'||selectedNetwork==='AIRTEL'?0.01:0.02)):type==='ELECTRICITY'?baseAmount*0.995:type==='DATA'?baseAmount+calculateDataProfit(String(selected?.dataPlan||''),pricing,selectedNetwork):type==='CABLE'?baseAmount+globalMarkup(pricing):type==='RECHARGE_PIN'?baseAmount+globalMarkup(pricing)*quantityCount:baseAmount+educationProfitPerPin(pricing)*quantityCount;
 const verify=async()=>{
  if(!phone.trim()){Alert.alert('Enter details',type==='CABLE'?'Enter your smartcard / IUC number.':'Enter your meter number.');return;}
  if(!selected){Alert.alert('Select a service','Choose the provider first.');return;}
  setBusy(true);setStatus(null);
  try{
   const result=type==='CABLE'?await apiPost<any>('/api/cable/verify',{serviceID:String(plans[0]?.serviceID||selected.serviceID||'1'),iucNum:phone.trim()}):await apiPost<any>('/api/electricity/verify',{serviceID:selected.serviceID,meterNum:phone.trim(),meterType});
   if(!result.success)throw new Error(result.error||'Validation failed.');
   const name=result.data?.customerName||result.data?.customer_name||'Customer';
   setCustomerName(name);setVerified(result.data);setStatus({text:'Verified: '+name,kind:'success'});
  }catch(e){setVerified(null);setStatus({text:e instanceof Error?e.message:'Unable to verify details.',kind:'error'});}
  finally{setBusy(false);}
 };
 const startPurchase=async()=>{
  if(purchaseOutcome==='success'){setPurchaseOutcome(null);setStatus(null);setVerified(null);return;}
  if(purchaseOutcome){router.push('/(tabs)/history');return;}
  if((type==='AIRTIME'||type==='DATA')&&!/^\d{10,11}$/.test(phone.replace(/\D/g,''))){Alert.alert('Invalid phone number','Enter a valid Nigerian phone number.');return;}
  if(type==='DATA'&&!selected){Alert.alert('Select a data plan','Choose a plan before continuing.');return;}
  if((type==='CABLE'||type==='ELECTRICITY')&&!verified){Alert.alert('Verification required','Verify the customer or meter details before purchasing.');return;}
  if(type==='CABLE'&&!selected){Alert.alert('Select a package','Choose a cable package.');return;}
  if((type==='EDUCATION'||type==='RECHARGE_PIN')&&!selected){Alert.alert('Select a pin','Choose a PIN denomination.');return;}
  const numericAmount=type==='AIRTIME'||type==='ELECTRICITY'?Number(amount):type==='RECHARGE_PIN'?moneyNumber(selected?.amount)*Math.max(1,Number(quantity)||1):moneyNumber(selected?.amount)*(type==='EDUCATION'?Math.max(1,Number(quantity)||1):1);
  if(!Number.isFinite(numericAmount)||numericAmount<=0){Alert.alert('Invalid amount','Enter a valid amount.');return;}
  setShowPin(true);
 };
 const confirmPurchase=async(biometricToken?:string)=>{
  if(!biometricToken&&!/^\d{4}$/.test(pin)){Alert.alert('PIN required','Enter your 4-digit transaction PIN.');return;}
  setBusy(true);setStatus(null);
  try{
   const {data:{session}}=await supabase.auth.getSession();const user=session?.user;if(!user)throw new Error('Your session has expired. Sign in again.');
   const serviceID=type==='AIRTIME'?networks.find(n=>n.id===selectedNetwork)?.serviceID:type==='ELECTRICITY'?selected?.serviceID:selected?.serviceID;
   const purchaseRequestId=requestId||'MSRP-'+Date.now()+'-'+Math.random().toString(36).slice(2,12);setRequestId(purchaseRequestId);
   const body:Record<string,unknown>={userId:user.id,requestId:purchaseRequestId,serviceType:type,amount:type==='AIRTIME'?Number(amount):type==='EDUCATION'?moneyNumber(selected?.amount)*Math.max(1,Number(quantity)||1):type==='RECHARGE_PIN'?moneyNumber(selected?.amount)*Math.max(1,Number(quantity)||1):type==='ELECTRICITY'?Number(amount):moneyNumber(selected?.amount),mobileNumber:type==='EDUCATION'?'':phone.trim(),serviceID,...(biometricToken?{biometricToken}:{transactionPin:pin}),paymentSource};
   if(type==='AIRTIME'){body.network=selectedNetwork;body.portedNumber=portedNumber;}
   if(type==='DATA'){body.network=selectedNetwork;body.portedNumber=portedNumber;body.planName=selected?.dataPlan;body.providerServiceID=selected?.providerServiceID;body.dataType=selected?.dataType;body.validity=selected?.validity;}
   if(type==='CABLE'){body.network=selectedNetwork;body.planName=selected?.cablePlan;}
   if(type==='ELECTRICITY'){body.network=selected?.disco;body.meterType;}
   if(type==='EDUCATION')body.quantity=Math.max(1,Number(quantity)||1);
   if(type==='RECHARGE_PIN'){body.network=selectedNetwork;body.quantity=Math.min(60,Math.max(1,Number(quantity)||1));}
   const result=await apiPost<any>('/api/purchase',body);
   setShowPin(false);setPin('');
   if(result.status&&String(result.status).toLowerCase()!=='success'){
    const providerStatus=String(result.status).toLowerCase();
    setPurchaseOutcome(['pending','processing','queued'].includes(providerStatus)?'pending':'failed');
    const isFailure=['failed','failure','fail','error','rejected','cancelled','canceled'].includes(providerStatus);
    setStatus({text:result.message||('Provider status: '+result.status+'. This is not a confirmed success. Check transaction history and do not submit the purchase again.'),kind:isFailure?'error':'info'});
   }else if(result.ok===true||result.success===true){
    setPurchaseOutcome('success');setRequestId('');
    const extras=Array.isArray(result.pins)&&result.pins.length? '\n'+result.pins.map((p:any)=>typeof p==='string'?p:JSON.stringify(p)).join('\n'):'';
    setStatus({text:(result.message||'Purchase completed successfully.')+extras,kind:'success'});
    setVerified(null);
   }else throw new Error(result.error||'The purchase could not be confirmed.');
  }catch(e){setShowPin(false);if(e instanceof ApiError&&[400,401,403].includes(e.status)){setPurchaseOutcome(null);setStatus({text:e.message,kind:'error'});}else{setPurchaseOutcome('unknown');setStatus({text:(e instanceof Error?e.message:'Unable to confirm the purchase.')+' Check transaction history before trying again.',kind:'error'});}}
  finally{setBusy(false);}
 };
 const confirmBiometric=async()=>{
  setBusy(true);
  try{
   const [hardware,enrolled]=await Promise.all([LocalAuthentication.hasHardwareAsync(),LocalAuthentication.isEnrolledAsync()]);
   if(!hardware||!enrolled)throw new Error('Set up fingerprint or Face ID on this device first, or use your transaction PIN.');
   const auth=await LocalAuthentication.authenticateAsync({promptMessage:'Approve MederSub purchase',cancelLabel:'Use PIN',disableDeviceFallback:true});
   if(!auth.success){setBusy(false);return;}
   const approval=await apiPost<{token:string}>('/api/account/biometric',{action:'purchase-native'});
   await confirmPurchase(approval.token);
  }catch(e){setBusy(false);Alert.alert('Biometric approval unavailable',e instanceof Error?e.message:'Use your transaction PIN instead.');}
 }; 
 const choose=(id:string)=>{setRequestId('');setSelectedNetwork(id.toUpperCase());setSelected(null);setVerified(null);setCustomerName('');};
 if(!serviceNames[type])return <Page><Notice message="This service is not available." type="error"/></Page>;
 return <Page><SectionTitle title={serviceNames[type]} sub="Confirm the details carefully before making a payment."/>
 {loading?<ActivityIndicator size="large" color={C.blue}/>:<>
 {choices.length>0?<><Text style={S.label}>{type==='AIRTIME'||type==='DATA'||type==='RECHARGE_PIN'?'Network':type==='CABLE'?'TV provider':type==='ELECTRICITY'?'Electricity provider':'Examination'}</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:15}}>{choices.map((choice:any)=><Pressable key={choice.id} onPress={()=>choose(String(choice.id))} style={{paddingHorizontal:13,paddingVertical:11,borderRadius:11,borderWidth:1,borderColor:selectedNetwork===String(choice.id).toUpperCase()?C.blue:C.border,backgroundColor:selectedNetwork===String(choice.id).toUpperCase()?C.blueSoft:'#fff'}}><Text style={{fontWeight:'800',color:selectedNetwork===String(choice.id).toUpperCase()?C.blue:C.text}}>{choice.name||choice.id}</Text></Pressable>)}</View></>:null}
 {type==='AIRTIME'?<><Field label="Phone number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="08012345678"/>{beneficiaries.length>0?<><Text style={S.label}>Recent numbers</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:12}}>{beneficiaries.map(number=><Pressable key={number} onPress={()=>setPhone(number)} style={{paddingHorizontal:12,paddingVertical:9,borderRadius:18,backgroundColor:C.blueSoft,marginRight:7}}><Text style={{color:C.blue,fontWeight:'800'}}>{number}</Text></Pressable>)}</ScrollView></>:null}<View style={[S.row,{marginBottom:12}]}><Text style={{color:C.text,fontWeight:'700'}}>Number has been ported?</Text><Switch value={portedNumber} onValueChange={setPortedNumber} trackColor={{true:C.blue,false:C.border}}/></View><Field label="Amount (₦)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="Enter amount"/></>:null}
 {type==='DATA'?<><Field label="Recipient phone number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="08012345678"/>{beneficiaries.length>0?<><Text style={S.label}>Recent numbers</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:12}}>{beneficiaries.map(number=><Pressable key={number} onPress={()=>setPhone(number)} style={{paddingHorizontal:12,paddingVertical:9,borderRadius:18,backgroundColor:C.blueSoft,marginRight:7}}><Text style={{color:C.blue,fontWeight:'800'}}>{number}</Text></Pressable>)}</ScrollView></>:null}<View style={[S.row,{marginBottom:12}]}><Text style={{color:C.text,fontWeight:'700'}}>Number has been ported?</Text><Switch value={portedNumber} onValueChange={setPortedNumber} trackColor={{true:C.blue,false:C.border}}/></View><Text style={S.label}>Data category</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:12}} contentContainerStyle={{gap:8}}>{displayedDataCategories.map(category=><Pressable key={category} onPress={()=>setDataCategory(category)} style={{paddingHorizontal:15,paddingVertical:10,borderRadius:20,backgroundColor:dataCategory===category?C.purple:C.blueSoft,borderWidth:1,borderColor:dataCategory===category?C.purple:C.border}}><Text style={{fontWeight:'800',fontSize:12,color:dataCategory===category?'#fff':C.purple}}>{category}</Text></Pressable>)}</ScrollView><Text style={S.label}>Available plans ({visibleDataPlans.length})</Text><View style={{gap:8,marginBottom:15}}>{visibleDataPlans.map((p,i)=><Pressable key={String(p.serviceID)+i} onPress={()=>setSelected(p)} style={{padding:14,borderRadius:12,borderWidth:1,borderColor:selected===p?C.purple:C.border,backgroundColor:selected===p?C.purpleSoft:'#fff'}}><View style={S.row}><Text style={{fontWeight:'800',color:C.text,flex:1}}>{p.dataPlan||p.name||'Data plan'}</Text><Text style={{fontWeight:'900',color:C.purple}}>{naira(moneyNumber(p.amount)+calculateDataProfit(String(p.dataPlan||''),pricing,selectedNetwork))}</Text></View><Text style={[S.subheading,{marginTop:4}]}>{p.dataType||''} {p.validity||''}</Text></Pressable>)}</View></>:null}
 {type==='CABLE'?<><Field label="Smartcard / IUC number" value={phone} onChangeText={v=>{setPhone(v);setVerified(null);}} keyboardType="number-pad" placeholder="Enter decoder number"/><Button title="Verify decoder" onPress={verify} loading={busy} secondary/><Text style={[S.label,{marginTop:17}]}>Select subscription</Text><View style={{gap:8,marginBottom:15}}>{plans.map((p,i)=><Pressable key={String(p.serviceID)+i} onPress={()=>{setSelected(p);setRequestId('');}} style={{padding:14,borderRadius:12,borderWidth:1,borderColor:selected===p?C.blue:C.border,backgroundColor:selected===p?C.blueSoft:'#fff'}}><View style={S.row}><Text style={{fontWeight:'800',color:C.text,flex:1}}>{p.cablePlan||p.name||p.planName}</Text><Text style={{fontWeight:'900',color:C.blue}}>{naira(moneyNumber(p.amount)+globalMarkup(pricing))}</Text></View></Pressable>)}</View></>:null}
 {type==='ELECTRICITY'?<><View style={{flexDirection:'row',gap:8,marginBottom:14}}>{[{id:1,name:'Prepaid'},{id:2,name:'Postpaid'}].map(m=><Pressable key={m.id} onPress={()=>{setMeterType(m.id);setVerified(null);}} style={{padding:12,borderRadius:10,borderWidth:1,borderColor:meterType===m.id?C.blue:C.border,backgroundColor:meterType===m.id?C.blueSoft:'#fff'}}><Text style={{fontWeight:'800',color:meterType===m.id?C.blue:C.text}}>{m.name}</Text></Pressable>)}</View><Field label="Meter number" value={phone} onChangeText={v=>{setPhone(v);setVerified(null);}} keyboardType="number-pad" placeholder="Enter meter number"/><Field label="Amount (₦)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="Minimum amount depends on provider"/><Button title="Verify meter" onPress={verify} loading={busy} secondary/></>:null}
 {type==='RECHARGE_PIN'?<><Text style={S.label}>Choose recharge PIN denomination</Text><View style={{gap:8,marginBottom:15}}>{plans.map((p,i)=><Pressable key={String(p.denomination)+i} onPress={()=>setSelected(p)} style={{padding:14,borderRadius:12,borderWidth:1,borderColor:selected===p?C.blue:C.border,backgroundColor:selected===p?C.blueSoft:'#fff'}}><View style={S.row}><Text style={{fontWeight:'800',color:C.text,flex:1}}>{selectedNetwork} ₦{moneyNumber(p.denomination).toLocaleString()}</Text><Text style={{fontWeight:'900',color:C.blue}}>{naira(moneyNumber(p.amount)+globalMarkup(pricing))}</Text></View><Text style={[S.subheading,{marginTop:4}]}>Unit price · quantity 1–60</Text></Pressable>)}</View><Field label="Quantity (1–60 cards)" value={quantity} onChangeText={v=>{setQuantity(v.replace(/\\D/g,'').slice(0,2));setRequestId('');}} keyboardType="number-pad"/></>:null}\n {type==='EDUCATION'?<><Text style={S.label}>Select examination PIN</Text><View style={{gap:8,marginBottom:15}}>{plans.map((p,i)=><Pressable key={String(p.serviceID)+i} onPress={()=>setSelected(p)} style={{padding:14,borderRadius:12,borderWidth:1,borderColor:selected===p?C.blue:C.border,backgroundColor:selected===p?C.blueSoft:'#fff'}}><View style={S.row}><Text style={{fontWeight:'800',color:C.text,flex:1}}>{p.type||p.name||p.exam||p.serviceName||'Education PIN'}</Text><Text style={{fontWeight:'900',color:C.blue}}>{naira(moneyNumber(p.amount)+educationProfitPerPin(pricing))}</Text></View></Pressable>)}</View><Field label="Quantity" value={quantity} onChangeText={v=>setQuantity(v.replace(/\D/g,'').slice(0,3))} keyboardType="number-pad"/></>:null}
 {status?<Notice message={status.text} type={status.kind}/>:null}
 {type==='CABLE'||type==='ELECTRICITY'?verified?<Notice message={'Verified customer: '+customerName+'. Review the details before payment.'} type="success"/>:null:null}
 <View style={[S.card,{marginTop:10}]}>{rewardBalance>0?<><Text style={S.label}>Pay with</Text><View style={{flexDirection:'row',gap:8,marginBottom:12}}>{[{id:'wallet',label:'Main wallet'},{id:'reward',label:'Reward balance'}].map(option=><Pressable key={option.id} onPress={()=>setPaymentSource(option.id as 'wallet'|'reward')} style={{padding:10,borderRadius:10,borderWidth:1,borderColor:paymentSource===option.id?C.blue:C.border,backgroundColor:paymentSource===option.id?C.blueSoft:'#fff'}}><Text style={{fontWeight:'800',fontSize:12,color:paymentSource===option.id?C.blue:C.text}}>{option.label}</Text></Pressable>)}</View><Text style={[S.subheading,{marginBottom:10}]}>Reward balance: {naira(rewardBalance)}</Text></>:null}{type==='AIRTIME'?<Text style={{color:C.muted,fontSize:12}}>Network: {selectedNetwork}</Text>:null}<View style={[S.row,{marginBottom:8}]}><Text style={{color:C.muted}}>Estimated total</Text><Text style={{fontSize:18,fontWeight:'900',color:C.text}}>{naira(estimatedTotal)}</Text></View><Text style={[S.subheading,{marginBottom:8}]}>Final charge is calculated by MederSub using the current service pricing.</Text><Button title={purchaseOutcome==='success'?'Make another purchase':purchaseOutcome?'View transaction history':'Continue to payment'} onPress={startPurchase} disabled={busy||loading||!catalog}/></View>
 </>}
 <Modal visible={showPin} transparent animationType="fade" onRequestClose={()=>setShowPin(false)}><View style={{flex:1,backgroundColor:'#0008',justifyContent:'center',padding:22}}><View style={[S.card,{padding:22}]}><Text style={{fontSize:20,fontWeight:'900',color:C.text}}>Confirm purchase</Text><Text style={[S.subheading,{marginTop:5,marginBottom:10}]}>Approve securely with biometrics or your transaction PIN.</Text><Button title="Use fingerprint / Face ID" onPress={confirmBiometric} loading={busy} secondary/><Text style={{textAlign:'center',color:C.muted,fontSize:12,marginTop:13,marginBottom:10}}>OR ENTER YOUR PIN</Text><Field label="Transaction PIN" value={pin} onChangeText={v=>setPin(v.replace(/\D/g,'').slice(0,4))} keyboardType="number-pad" secureTextEntry maxLength={4}/><Button title="Confirm payment" onPress={confirmPurchase} loading={busy}/><Button title="Cancel" onPress={()=>{setShowPin(false);setPin('');}} secondary/></View></View></Modal>
 </Page>;
}
