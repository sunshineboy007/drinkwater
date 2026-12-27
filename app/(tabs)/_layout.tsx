import { Tabs } from 'expo-router';
import { SideMenu, destinations } from '../../components/SideMenu';

export default function TabLayout() {
  return (
    <SideMenu>
      <Tabs
        tabBar={() => null}
        screenOptions={{ headerShown: false }}
        backBehavior="initialRoute"
        initialRouteName="index"
      >
        {destinations.map(({ name, label }) => (
          <Tabs.Screen key={name} name={name} options={{ title: label }} />
        ))}
      </Tabs>
    </SideMenu>
  );
}
