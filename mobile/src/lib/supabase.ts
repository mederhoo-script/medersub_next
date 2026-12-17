import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// SecureStore values are chunked to stay below conservative iOS per-item limits.
const CHUNK_SIZE = 400;
const secureSessionStorage = {
  async getItem(key: string): Promise<string | null> {
    const countValue = await SecureStore.getItemAsync(key + '.chunks');
    if (!countValue) return null;
    const count = Number(countValue);
    if (!Number.isInteger(count) || count < 1 || count > 40) return null;
    const chunks = await Promise.all(Array.from({ length: count }, (_, index) => SecureStore.getItemAsync(key + '.' + index)));
    if (chunks.some(chunk => chunk === null)) return null;
    return chunks.join('');
  },
  async setItem(key: string, value: string): Promise<void> {
    const chunks: string[] = [];
    for (let index = 0; index < value.length; index += CHUNK_SIZE) chunks.push(value.slice(index, index + CHUNK_SIZE));
    if (chunks.length > 40) throw new Error('Secure session data exceeded the supported storage size.');
    const previous = Number(await SecureStore.getItemAsync(key + '.chunks') || 0);
    await Promise.all(chunks.map((chunk, index) => SecureStore.setItemAsync(key + '.' + index, chunk)));
    await SecureStore.setItemAsync(key + '.chunks', String(chunks.length));
    for (let index = chunks.length; index < previous; index++) await SecureStore.deleteItemAsync(key + '.' + index);
  },
  async removeItem(key: string): Promise<void> {
    const count = Number(await SecureStore.getItemAsync(key + '.chunks') || 0);
    for (let index = 0; index < count && index < 40; index++) await SecureStore.deleteItemAsync(key + '.' + index);
    await SecureStore.deleteItemAsync(key + '.chunks');
  }
};

if (!supabaseUrl || !supabaseAnonKey) console.warn('MederSub mobile: Supabase environment variables are not configured.');

export const supabase = createClient(
  supabaseUrl || 'https://invalid.supabase.co',
  supabaseAnonKey || 'missing-anon-key',
  {
    auth: {
      storage: secureSessionStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce'
    },
    global: { headers: { 'X-Client-Info': 'medersub-native/1.0.0' } }
  }
);

export function isSupabaseConfigured() {
  return Boolean(supabaseUrl && supabaseAnonKey);
}