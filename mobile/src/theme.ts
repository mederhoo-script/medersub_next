import { StyleSheet } from 'react-native';
import { appStorage } from './lib/storage';

export type ThemeName='pink'|'purple'|'blue';
const palettes:Record<ThemeName,{accent:string;soft:string}> = {
 pink:{accent:'#E34F9B',soft:'#FCE8F2'},
 purple:{accent:'#8B5CF6',soft:'#F1EAFE'},
 blue:{accent:'#2875E8',soft:'#EAF1FF'}
};
let activeTheme:ThemeName='pink';
export const C = {
 navy:'#24164D',blue:'#E34F9B',blueSoft:'#FCE8F2',purple:'#E34F9B',purpleSoft:'#FCE8F2',blueAccent:'#2875E8',pink:'#E34F9B',
 bg:'#F8F7FA',card:'#FFFFFF',text:'#242033',muted:'#7B778A',
 border:'#EAE7EF',green:'#16865B',greenSoft:'#E7F7EF',
 red:'#C83D4D',redSoft:'#FDECEF',amber:'#A56B12',amberSoft:'#FFF5DF'
};
const createStyles=()=>StyleSheet.create({
 screen:{flex:1,backgroundColor:C.bg},
 content:{padding:20,paddingBottom:36},
 card:{backgroundColor:C.card,borderRadius:18,padding:18,borderWidth:1,borderColor:C.border},
 heading:{color:C.text,fontSize:23,fontWeight:'800'},
 subheading:{color:C.muted,fontSize:13,lineHeight:19},
 label:{color:C.text,fontSize:13,fontWeight:'700',marginBottom:8},
 input:{backgroundColor:C.card,borderWidth:1,borderColor:C.border,borderRadius:12,paddingHorizontal:14,paddingVertical:13,color:C.text,fontSize:15},
 button:{backgroundColor:C.blue,paddingVertical:15,borderRadius:13,alignItems:'center',justifyContent:'center'},
 buttonText:{color:'#FFFFFF',fontWeight:'800',fontSize:15},
 outlineButton:{borderWidth:1,borderColor:C.border,borderRadius:12,paddingVertical:13,alignItems:'center'},
 row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}
});
export let S=createStyles();
export function getTheme():ThemeName{return activeTheme;}
export function setTheme(name:ThemeName){
 activeTheme=name;
 const palette=palettes[name];
 C.blue=palette.accent;C.purple=palette.accent;C.pink=palette.accent;
 C.blueSoft=palette.soft;C.purpleSoft=palette.soft;
 S=createStyles();
 void appStorage.setItem('medersub-theme',name).catch(()=>{});
}
export async function loadTheme(){
 try{const saved=await appStorage.getItem('medersub-theme');if(saved&&saved in palettes)setTheme(saved as ThemeName);}catch{}
}
