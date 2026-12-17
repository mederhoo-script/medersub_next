import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, TextInputProps, View } from 'react-native';
import { C, S } from '@/theme';

export function Page({children, scroll=true, refreshControl}: {children: React.ReactNode; scroll?: boolean; refreshControl?: React.ReactElement}) {
  return scroll ? <ScrollView style={S.screen} contentContainerStyle={S.content} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>{children}</ScrollView> : <View style={S.screen}>{children}</View>;
}
export function Brand({small=false}: {small?: boolean}) {
  return <Text style={{fontSize:small?22:30,fontWeight:'900',letterSpacing:-1,color:C.purple}}>Meder<Text style={{color:C.blueAccent}}>Sub</Text></Text>;
}
export function Field({label, ...props}: TextInputProps & {label: string}) {
  return <View style={{marginBottom:15}}><Text style={S.label}>{label}</Text><TextInput placeholderTextColor={C.muted} {...props} style={[S.input, props.style]} /></View>;
}
export function Button({title,onPress,loading=false,disabled=false,secondary=false}: {title:string;onPress:()=>void;loading?:boolean;disabled?:boolean;secondary?:boolean}) {
  return <Pressable onPress={onPress} disabled={disabled||loading} style={[secondary?S.outlineButton:S.button,{opacity:disabled||loading?0.55:1,marginTop:8}]}>
    {loading?<ActivityIndicator color={secondary?C.blue:'#fff'}/>:<Text style={secondary?{color:C.blue,fontWeight:'800'}:S.buttonText}>{title}</Text>}
  </Pressable>;
}
export function Notice({message,type='info'}:{message:string;type?:'info'|'success'|'error'}) {
  const bg=type==='success'?C.greenSoft:type==='error'?C.redSoft:C.blueSoft;
  const color=type==='success'?C.green:type==='error'?C.red:C.blue;
  return <View style={{backgroundColor:bg,borderRadius:12,padding:13,marginVertical:10}}><Text style={{color,fontSize:13,lineHeight:19,fontWeight:'600'}}>{message}</Text></View>;
}
export function SectionTitle({title,sub}: {title:string;sub?:string}) {
  return <View style={{marginBottom:16}}><Text style={S.heading}>{title}</Text>{sub?<Text style={[S.subheading,{marginTop:5}]}>{sub}</Text>:null}</View>;
}