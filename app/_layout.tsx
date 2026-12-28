import { SoundProvider } from '../hooks/Sound';
import { JournalFonts } from '../components/Journal';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { DrinkingProvider, useDrinkingData } from '../hooks/DrinkingProvider';
import { OpenLetter } from '../components/Postcards';
import { Profile } from '../components/Profile';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { MotionProvider } from '../hooks/Motion';

function Routes() {
  const path = usePathname();
  const { world, reading, readLetter, night } = useDrinkingData();
  return (
    <>
      <StatusBar style={night || (world && path === '/') ? 'light' : 'dark'} />
      {world ? (
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
        </Stack>
      ) : (
        <Profile />
      )}
      {world && reading && <OpenLetter {...reading} close={() => readLetter()} />}
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <MotionProvider>
        <DrinkingProvider>
          <JournalFonts>
            <SoundProvider>
              <Routes />
            </SoundProvider>
          </JournalFonts>
        </DrinkingProvider>
      </MotionProvider>
    </GestureHandlerRootView>
  );
}
