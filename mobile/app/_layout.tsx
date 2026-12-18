import { useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import * as Updates from 'expo-updates';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { C, loadTheme } from '@/theme';
import { startAuthLifecycle } from '@/lib/auth-lifecycle';

void SplashScreen.preventAutoHideAsync();

const headerOptions={headerShown:true,headerStyle:{backgroundColor:C.card},headerTintColor:C.purple,headerTitleStyle:{fontWeight:'900' as const,color:C.text},headerShadowVisible:false ,headerBackTitle:''};

export default function RootLayout() {
  const updateCheckInProgress = useRef(false);
  const updatePromptShown = useRef(false);

  useEffect(() => {
    startAuthLifecycle();
    void loadTheme();

    if (!Updates.isEnabled) return;

    let mounted = true;

    const checkForAppUpdate = async () => {
      if (!mounted || updateCheckInProgress.current || updatePromptShown.current) return;
      if (AppState.currentState !== 'active') return;

      updateCheckInProgress.current = true;
      try {
        const update = await Updates.checkForUpdateAsync();
        if (!mounted || !update.isAvailable) return;

        // Download in the background; never force a restart.
        const downloaded = await Updates.fetchUpdateAsync();
        if (!mounted || !downloaded.isNew) return;

        updatePromptShown.current = true;
        Alert.alert(
          'MederSub update ready',
          'A new version is ready. Restart MederSub now to apply the update, or do it later.',
          [
            { text: 'Later', style: 'cancel' },
            {
              text: 'Restart now',
              onPress: () => {
                void Updates.reloadAsync().catch(() => {
                  Alert.alert('Update not applied', 'Please close and reopen MederSub when convenient.');
                });
              },
            },
          ],
          { cancelable: true },
        );
      } catch {
        // Updates are optional; network or update-server errors must not block app use.
      } finally {
        updateCheckInProgress.current = false;
      }
    };

    void checkForAppUpdate();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void checkForAppUpdate();
    });

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return <>
    <StatusBar style="dark"/>
    <Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:C.bg},animation:'slide_from_right'}}>
      <Stack.Screen name="(auth)"/>
      <Stack.Screen name="(tabs)"/>
      <Stack.Screen name="service/[type]" options={{...headerOptions,title:'Buy a service'}}/>
      <Stack.Screen name="digital-products" options={{...headerOptions,title:'Digital products'}}/>
      <Stack.Screen name="digital-orders" options={{...headerOptions,title:'Digital orders'}}/>
      <Stack.Screen name="fund" options={{...headerOptions,title:'Fund wallet'}}/>
      <Stack.Screen name="notifications" options={{...headerOptions,title:'Notifications'}}/>
      <Stack.Screen name="auth/callback" options={{headerShown:false}}/>
      <Stack.Screen name="reset-password" options={{headerShown:false}}/>
    </Stack>
  </>;
}