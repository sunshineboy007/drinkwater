import React, {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  BackHandler,
  type DrawerLayoutAndroid,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDrinkingData } from '../hooks/DrinkingProvider';
import { companionDays } from '../utils/ecology';
import { Banner, Portrait } from './Lagoon';
import { usePalette } from './Journal';
import { useTransition } from './motion/PageTransition';

// The web renderer has no native Android drawer export.
const NativeDrawer =
  Platform.OS === 'android'
    ? (require('react-native') as typeof import('react-native')).DrawerLayoutAndroid
    : null;
const OpenMenu = createContext<() => void>(() => {});
export const DrawerVisible = createContext(false);
const LockMenu = createContext<(locked: boolean) => void>(() => {});
export function useDrawerLock(locked: boolean) {
  const lock = useContext(LockMenu);
  useLayoutEffect(() => {
    if (!locked) return;
    lock(true);
    return () => lock(false);
  }, [locked, lock]);
}
export const destinations = [
  { name: 'index', path: '/', label: '我的山水', icon: 'leaf-outline' },
  { name: 'stats', path: '/stats', label: '饮山记', icon: 'bar-chart-outline' },
  { name: 'guide', path: '/guide', label: '山野图鉴', icon: 'book-outline' },
  { name: 'settings', path: '/settings', label: '我的', icon: 'settings-outline' },
] as const;

export function MenuButton({ color }: { color?: string }) {
  const open = useContext(OpenMenu);
  return (
    <Pressable
      accessibilityLabel="打开菜单"
      accessibilityRole="button"
      onPress={open}
      style={({ pressed }) => [styles.button, { opacity: pressed ? 0.65 : 1 }]}
    >
      <Ionicons
        name="menu"
        size={30}
        color={color ?? 'white'}
        style={color ? undefined : styles.shadow}
      />
    </Pressable>
  );
}

type Destination = (typeof destinations)[number]['path'];
function MenuContent({
  close,
  choose,
}: {
  close: () => void;
  choose: (path: Destination) => void;
}) {
  const { world, date } = useDrinkingData();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ paddingBottom: insets.bottom + 18 }}
    >
      <View
        style={{ paddingTop: insets.top + 22, paddingBottom: 25, alignItems: 'center', gap: 8 }}
      >
        <Banner focus={0.248} />
        <Pressable
          accessibilityLabel="关闭菜单"
          accessibilityRole="button"
          onPress={close}
          style={[styles.button, { position: 'absolute', top: insets.top + 1, right: 2 }]}
        >
          <Ionicons name="close" size={23} color="white" style={styles.shadow} />
        </Pressable>
        <View style={styles.avatar}>
          <Portrait size={70} />
        </View>
        <Text numberOfLines={1} style={[styles.shadow, styles.name]}>
          {world?.name}
        </Text>
        {world && (
          <Text style={[styles.shadow, { fontSize: 14, color: 'white' }]}>
            相伴第 {companionDays(world.created, date)} 天
          </Text>
        )}
      </View>
      <View style={{ paddingHorizontal: 13, paddingTop: 20, gap: 8 }}>
        {destinations.map((item) => {
          const here = path === item.path;
          const tint = here ? c.brand : c.ink;
          return (
            <Pressable
              key={item.name}
              accessibilityLabel={item.label}
              accessibilityRole="button"
              accessibilityState={{ selected: here }}
              onPress={() => choose(item.path)}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: pressed || here ? c.tint : 'transparent' },
              ]}
            >
              <Ionicons name={item.icon} color={tint} size={23} />
              <Text
                style={{ fontSize: 17, color: tint, fontWeight: here ? '700' : '500', flex: 1 }}
              >
                {item.label}
              </Text>
              {here && (
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: tint }} />
              )}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

export function SideMenu({ children }: React.PropsWithChildren) {
  const ref = useRef<DrawerLayoutAndroid>(null);
  const [visible, setVisible] = useState(false);
  const [locked, lock] = useState(false);
  const target = useRef<Destination | null>(null);
  const path = usePathname();
  const router = useRouter();
  const motion = useTransition();
  const { width } = useWindowDimensions();
  const drawerWidth = Math.min(314, Math.max(206, Math.round(width * 0.62)), width * 0.85);

  function open() {
    if (locked) return;
    if (NativeDrawer) ref.current?.openDrawer();
    else setVisible(true);
  }
  function close() {
    if (NativeDrawer) ref.current?.closeDrawer();
    else closed();
  }
  // One navigation per selection, even if the close event is delivered twice.
  function closed() {
    const next = target.current;
    target.current = null;
    setVisible(false);
    if (next && next !== path) router.navigate(next);
  }
  function choose(next: Destination) {
    if (target.current) return;
    target.current = next;
    close();
  }
  useEffect(() => {
    if (!NativeDrawer || !visible) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      ref.current?.closeDrawer();
      return true;
    });
    return () => back.remove();
  }, [visible]);
  return (
    <LockMenu.Provider value={lock}>
      <OpenMenu.Provider value={open}>
        <DrawerVisible.Provider value={visible}>
          {NativeDrawer ? (
            <NativeDrawer
              ref={ref}
              drawerWidth={drawerWidth}
              drawerPosition="left"
              drawerLockMode={locked ? 'locked-closed' : 'unlocked'}
              onDrawerOpen={() => setVisible(true)}
              onDrawerClose={closed}
              renderNavigationView={() => <MenuContent close={close} choose={choose} />}
            >
              {children}
            </NativeDrawer>
          ) : (
            <>
              {children}
              {visible && (
                <Modal
                  transparent
                  animationType={motion.tab ? 'fade' : 'none'}
                  onRequestClose={close}
                >
                  <View style={{ flex: 1, flexDirection: 'row', backgroundColor: '#0009' }}>
                    <View style={{ width: drawerWidth }}>
                      <MenuContent close={close} choose={choose} />
                    </View>
                    <Pressable accessibilityLabel="收起菜单" style={{ flex: 1 }} onPress={close} />
                  </View>
                </Modal>
              )}
            </>
          )}
        </DrawerVisible.Provider>
      </OpenMenu.Provider>
    </LockMenu.Provider>
  );
}
const styles = StyleSheet.create({
  button: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  shadow: {
    textShadowColor: '#001829',
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 1 },
  },
  name: { fontSize: 20, fontWeight: '700', color: 'white', maxWidth: '88%' },
  avatar: {
    borderRadius: 40,
    borderWidth: 2,
    borderColor: '#E4FFFADA',
    backgroundColor: '#194962',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 55,
    paddingHorizontal: 18,
    gap: 19,
    borderRadius: 15,
  },
});
