import * as SecureStore from 'expo-secure-store';

const CHUNK_SIZE=400;
export const appStorage={
 async getItem(key:string):Promise<string|null>{
  const countValue=await SecureStore.getItemAsync(key+'.chunks');
  if(!countValue)return null;
  const count=Number(countValue);
  if(!Number.isInteger(count)||count<1||count>40)return null;
  const chunks=await Promise.all(Array.from({length:count},(_,i)=>SecureStore.getItemAsync(key+'.'+i)));
  if(chunks.some(chunk=>chunk===null))return null;
  return chunks.join('');
 },
 async setItem(key:string,value:string):Promise<void>{
  const chunks:string[]=[];for(let i=0;i<value.length;i+=CHUNK_SIZE)chunks.push(value.slice(i,i+CHUNK_SIZE));
  if(chunks.length>40)throw new Error('Secure storage item is too large.');
  const previous=Number(await SecureStore.getItemAsync(key+'.chunks')||0);
  await Promise.all(chunks.map((chunk,i)=>SecureStore.setItemAsync(key+'.'+i,chunk)));
  await SecureStore.setItemAsync(key+'.chunks',String(chunks.length));
  for(let i=chunks.length;i<previous;i++)await SecureStore.deleteItemAsync(key+'.'+i);
 },
 async removeItem(key:string):Promise<void>{
  const count=Number(await SecureStore.getItemAsync(key+'.chunks')||0);
  for(let i=0;i<count&&i<40;i++)await SecureStore.deleteItemAsync(key+'.'+i);
  await SecureStore.deleteItemAsync(key+'.chunks');
 }
};