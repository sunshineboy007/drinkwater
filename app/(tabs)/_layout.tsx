import { Tabs } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { usePalette } from '../../components/Journal';
import { tabTransition, useTransition } from '../../components/motion/PageTransition';
import { SideMenu, destinations } from '../../components/SideMenu';

export default function TabLayout() {
  const motion = useTransition();
  const { bg } = usePalette();
  const options = useMemo(
    () => ({ headerShown: false, ...tabTransition(motion, bg) }),
    [motion, bg],
  );
  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <SideMenu>
        <Tabs
          tabBar={() => null}
          screenOptions={options}
          backBehavior="initialRoute"
          initialRouteName="index"
        >
          {destinations.map(({ name, label }) => (
            <Tabs.Screen key={name} name={name} options={{ title: label }} />
          ))}
        </Tabs>
      </SideMenu>
    </View>
  );
}
