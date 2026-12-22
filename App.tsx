import 'react-native-gesture-handler';
import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AuraProvider } from './src/state/AuraContext';
import { HomeScreen } from './src/screens/HomeScreen';
import { PickerScreen } from './src/screens/PickerScreen';
import { ScenesScreen } from './src/screens/ScenesScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { colors } from './src/theme';

export type RootStackParamList = {
  Home: undefined;
  Picker: undefined;
  Scenes: undefined;
  Settings: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

const navTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, text: colors.text },
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AuraProvider>
        <NavigationContainer theme={navTheme}>
          <StatusBar style="light" />
          <Stack.Navigator
            screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
          >
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Group screenOptio---ns={{ presentation: 'modal' }}>
              <Stack.Screen name="Picker" component={PickerScreen} />
              <Stack.Screen name="Scenes" component={ScenesScreen} />
              <Stack.Screen name="Settings" component={SettingsScreen} />
            </Stack.Group>
          </Stack.Navigator>
        </NavigationContainer>
      </AuraProvider>
    </SafeAreaProvider>
  );
}
