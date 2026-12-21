import { Buffer } from 'buffer';
global.Buffer = Buffer;

import React, { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, AppState, View, LogBox } from 'react-native';
import './global.css';

LogBox.ignoreLogs([
  'Non-serializable values were found in the navigation state',
]);

import OnboardingScreen from './src/screens/OnboardingScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import PaymentCheckScreen from './src/screens/PaymentCheckScreen';

import LoginScreen from './src/screens/LoginScreen';
import AdminDashboardScreen from './src/screens/AdminDashboardScreen';
import GisMapScreen from './src/screens/GisMapScreen';
import TaxpayerListScreen from './src/screens/TaxpayerListScreen';
import BillingHistoryScreen from './src/screens/BillingHistoryScreen';
import NotificationScreen from './src/screens/NotificationScreen';
import TaxpayerDetailScreen from './src/screens/TaxpayerDetailScreen';
import SelectOfficerScreen from './src/screens/SelectOfficerScreen';
import UserAuthScreen from './src/screens/UserAuthScreen';
import type { RootStackParamList } from './src/types/navigation';
import { usePushNotifications } from './src/utils/usePushNotifications';
import { useOtaUpdates } from './src/utils/useOtaUpdates';

import { navigationRef } from './src/utils/navigationRef';
import { startAutoSync, syncOfflineQueue } from './src/utils/offline-queue';

const Stack = createNativeStackNavigator<RootStackParamList>();


export default function App() {
  const [initialRoute, setInitialRoute] = useState<keyof RootStackParamList | null>(null);
  const [initialParams, setInitialParams] = useState<RootStackParamList['Dashboard'] | undefined>(undefined);
  
  // Inisialisasi global push notification listener
  usePushNotifications();
  // Pembaruan OTA: cek versi JS baru, tawarkan restart bila ada.
  useOtaUpdates();

  useEffect(() => {
    loadInitialSession();
    // Antrean offline petugas: coba kirim saat aplikasi dibuka dan setiap
    // kembali ke depan (mis. setelah sinyal kembali). Tanpa dependensi
    // NetInfo; kegagalan jaringan membuat antrean tetap tersimpan.
    const trySync = async () => {
      const serverUrl = await AsyncStorage.getItem('serverUrl').catch(() => null);
      if (serverUrl) syncOfflineQueue(serverUrl).catch(() => {});
    };
    trySync();
    // Sinyal kembali saat aplikasi di depan: antrean terkirim sendiri
    // (coba berkala JS, tanpa modul native agar tetap bisa OTA).
    const stopAutoSync = startAutoSync(() => AsyncStorage.getItem('serverUrl'));
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') trySync();
    });
    return () => { subscription.remove(); stopAutoSync(); };
  }, []);

  const loadInitialSession = async () => {
    try {
      const [serverUrl, villageName, villageLogo, authUser] = await Promise.all([
        AsyncStorage.getItem('serverUrl'),
        AsyncStorage.getItem('villageName'),
        AsyncStorage.getItem('villageLogo'),
        AsyncStorage.getItem('@auth_user'),
      ]);

      if (serverUrl && villageName) {
        if (authUser) {
          try {
            const user = JSON.parse(authUser);
            setInitialParams({
              serverUrl,
              user,
              isAdmin: true,
              villageName: user.dusun || 'Hak Akses Admin',
              stats: { totalSppt: 0, lunasSppt: 0 }
            } as any);
            setInitialRoute('AdminDashboard');
            return;
          } catch (e) {
            console.error('Failed to parse auth user:', e);
          }
        }

        setInitialParams({
          serverUrl,
          villageName,
          villageLogo,
          stats: {},
        });
        setInitialRoute('Dashboard');
        return;
      }
    } catch (error) {
      // Fall back to onboarding when local session cannot be restored.
    }

    setInitialRoute('Onboarding');
  };

  if (!initialRoute) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f7fb' }}>
        <ActivityIndicator size="large" color="#3b5bdb" />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator initialRouteName={initialRoute} screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen name="Dashboard" component={DashboardScreen} initialParams={initialParams} />
        <Stack.Screen name="PaymentCheck" component={PaymentCheckScreen} />

        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="AdminDashboard" component={AdminDashboardScreen} initialParams={initialParams as any} />
        <Stack.Screen name="GisMap" component={GisMapScreen} />
        <Stack.Screen name="TaxpayerList" component={TaxpayerListScreen} />
        <Stack.Screen name="BillingHistory" component={BillingHistoryScreen} />
        <Stack.Screen name="Notification" component={NotificationScreen} />
        <Stack.Screen name="TaxpayerDetail" component={TaxpayerDetailScreen} />
        <Stack.Screen name="SelectOfficer" component={SelectOfficerScreen} />
        <Stack.Screen name="UserAuth" component={UserAuthScreen} initialParams={initialParams as any} />


      </Stack.Navigator>
    </NavigationContainer>
  );
}
