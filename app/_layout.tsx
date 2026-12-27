import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { DrinkingProvider, useDrinkingData } from '../hooks/DrinkingProvider';
import { Profile } from '../components/Profile';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { MotionProvider } from '../hooks/Motion';

function Routes() {
  const { world } = useDrinkingData();
  return (
    <>
      <StatusBar style="light" />
      {world ? (
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
        </Stack>
      ) : (
        <Profile />
      )}
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <MotionProvider>
        <DrinkingProvider>
          <Routes />
        </DrinkingProvider>
      </MotionProvider>
    </GestureHandlerRootView>
  );
}
