import React, { createContext, useCallback, useContext, useEffect, useState, useRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Platform,
  Button,
  ScrollView,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DrinkingState } from '../types';
import { createStore, LoadProblem, parseBackup } from '../utils/storage';
import * as Picker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import { Environment, useClimate } from './Environment';
import { growth } from '../utils/ecology';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { untilMidnight } from '../utils/dateUtils';
import { unreadLetter } from '../utils/postcards';
import type { Action } from '../utils/drinking';
import { useNotifications, widgetBridge } from './useNotifications';

type Dispatch = (action: Action) => Promise<DrinkingState | undefined>;
type Reading = { week: string; fromHome?: boolean };
type ReaderControls = {
  reading?: Reading;
  readLetter: (selection?: Reading) => void;
};
type Value = DrinkingState &
  ReaderControls & {
    night: boolean;
    backup: (mode: BackupMode) => Promise<void>;
    busy: boolean;
    touch: () => void;
    dispatch: Dispatch;
    notifications: ReturnType<typeof useNotifications>;
  };
const Context = createContext<Value | null>(null);

export function useDrinkingData() {
  const value = useContext(Context);
  if (!value) throw new Error('缺少 DrinkingProvider');
  return value;
}

type BackupMode = 'export' | 'import' | 'rollback';

function vibrate(success = false) {
  const result = success
    ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  void result.catch(() => {});
}

function Ready({
  reading,
  readLetter,
  state,
  dispatch,
  children,
  backup,
  busy,
}: React.PropsWithChildren<
  ReaderControls & {
    state: DrinkingState;
    dispatch: Dispatch;
    backup: Value['backup'];
    busy: boolean;
  }
>) {
  const climate = useClimate(state.settings.lighting);
  const night = climate.scene.phase === 'night';
  const touch = () => {
    if (state.settings.haptics) vibrate();
  };
  const notifications = useNotifications(state.settings, (reminderEnabled) =>
    dispatch({ type: 'settings', patch: { reminderEnabled } }),
  );
  return (
    <Context.Provider
      value={{ ...state, reading, readLetter, dispatch, notifications, night, touch, backup, busy }}
    >
      <Environment.Provider value={climate}>{children}</Environment.Provider>
    </Context.Provider>
  );
}

export function DrinkingProvider({ children }: React.PropsWithChildren) {
  const [store] = useState(() => createStore(AsyncStorage, undefined, widgetBridge));
  const [state, setState] = useState<DrinkingState>();
  const [reading, readLetter] = useState<Reading>();
  const [failed, setFailed] = useState<LoadProblem | 'storage'>();
  const [busy, setBusy] = useState(false);

  const previous = useRef<DrinkingState | undefined>(undefined);
  function publish(next: DrinkingState) {
    previous.current = next;
    setState(next);
  }

  const dispatch: Dispatch = useCallback(
    async (action) => {
      try {
        const next = await store.dispatch(action);
        const before = previous.current;
        publish(next);
        if (before && next.settings.haptics && action.type !== 'check') {
          const a = growth(before.peak),
            b = growth(next.peak);
          if (b.stage > a.stage || b.collected > a.collected) vibrate(true);
          else if (action.type === 'drink') vibrate();
        }
        setFailed(undefined);
        return next;
      } catch (error) {
        console.warn('饮水记录读写失败', error);
        if (action.type === 'check') setFailed(error instanceof LoadProblem ? error : 'storage');
        else Alert.alert('保存失败', '本次操作未保存，请重试。');
      }
    },
    [store],
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let live = true;
    async function consumeLetter(next: DrinkingState | undefined) {
      if (
        !live ||
        !next ||
        !widgetBridge?.takeWidgetLetter ||
        AppState.currentState === 'background'
      )
        return;
      try {
        const week = await widgetBridge.takeWidgetLetter();
        // A stale shortcut must not open another week or replay an already read letter.
        const latest = previous.current;
        if (!live || !week || !latest || unreadLetter(latest)?.week !== week) return;
        readLetter({ week, fromHome: true });
      } catch (error) {
        console.warn('无法打开桌面来信，可从「饮山记」里的「山间来信」查看', error);
      }
    }
    function check() {
      clearTimeout(timer);
      // Merge the widget journal and finish any Monday catch-up before routing the click.
      void dispatch({ type: 'check' }).then(consumeLetter);
      timer = setTimeout(check, untilMidnight());
    }
    check();
    const taps = widgetBridge?.addListener?.('onWidgetTap', () => {
      if (AppState.currentState === 'active') check();
    });
    const listener = AppState.addEventListener('change', (status) => {
      if (status === 'active') check();
    });
    return () => {
      clearTimeout(timer);
      live = false;
      taps?.remove();
      listener.remove();
    };
  }, [dispatch]);

  async function backup(mode: BackupMode) {
    if (mode === 'export') {
      if (Platform.OS !== 'android') return exportData(false);
      return Alert.alert('导出 JSON 备份', '文件含个人记录，请保存在可信位置。', [
        { text: '取消', style: 'cancel' },
        { text: '系统分享', onPress: () => exportData(false) },
        { text: '保存到文件夹', onPress: () => exportData(false, true) },
      ]);
    }
    setBusy(true);
    try {
      let raw: string | undefined;
      let description = '将恢复上一次导入前的本机数据。';
      if (mode === 'import') {
        const result = await Picker.getDocumentAsync({
          copyToCacheDirectory: true,
          multiple: false,
        });
        if (result.canceled) return;
        const file = new File(result.assets[0].uri);
        if (file.size > 8 * 1024 * 1024) throw Error('文件太大');
        raw = await file.text();
        const data = parseBackup(raw);
        description =
          '备份日期 ' +
          data.date +
          '，共 ' +
          Object.keys(data.days).length +
          ' 个日期。导入前会保留当前副本。';
      }
      Alert.alert('替换本机数据？', description + '饮水记录、山水、设置和提醒将整体替换。', [
        { text: '取消', style: 'cancel' },
        {
          text: '确认替换',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              publish(await store.importBackup(raw));
              Alert.alert('已恢复本机数据');
            } catch {
              Alert.alert('恢复失败', '请确认已有有效副本，并检查存储空间。');
            } finally {
              setBusy(false);
            }
          },
        },
      ]);
    } catch {
      Alert.alert('无法读取备份', '请选择有效的饮水记录 JSON 备份（不超过 8 MB）。本机数据没有改变。');
    } finally {
      setBusy(false);
    }
  }

  async function exportData(raw: boolean, local = false) {
    setBusy(true);
    try {
      if (local) {
        const folder = await Directory.pickDirectoryAsync();
        const contents = await store.exportBackup();
        const file = folder.createFile('drinkwater-' + Date.now() + '.json', 'application/json');
        file.write(contents);
        Alert.alert('已保存备份', file.name);
        return;
      }
      if (!(await Sharing.isAvailableAsync())) throw new Error();
      const file = new File(Paths.cache, `drinkwater-${Date.now()}.json`);
      file.create();
      file.write(raw ? await store.exportRaw() : await store.exportBackup());
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        UTI: 'public.json',
        dialogTitle: '保存饮水记录副本',
      });
    } catch (error) {
      if (error instanceof Error && /picker was cancelled/i.test(error.message)) return;
      Alert.alert('导出失败', '请检查手机存储空间和系统分享功能。');
    } finally {
      setBusy(false);
    }
  }

  function confirmRecovery(mode: 'restart' | 'restore') {
    const restore = mode === 'restore';
    Alert.alert(
      restore ? '恢复最近的有效备份？' : '确定重新开始？',
      (restore ? '备份之后的操作可能丢失。' : '将重置全部饮水记录、设置和提醒。') +
        '原始数据会在本机保留一份副本。建议先导出。',
      [
        { text: '取消', style: 'cancel' },
        {
          text: restore ? '确认恢复' : '确认重置',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              publish(await store.recover(mode));
              setFailed(undefined);
            } catch {
              Alert.alert('未能恢复', '请检查存储空间，重新读取数据后再试。');
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  }

  if (failed) {
    const corrupt = failed !== 'storage' && failed.kind === 'corrupt';
    return (
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 32, gap: 16 }}
      >
        <Text style={{ fontSize: 21, fontWeight: 'bold' }}>暂时无法载入饮水记录</Text>
        <Text>
          {failed === 'storage'
            ? '本地读写失败。请检查剩余存储空间，稍后再试。'
            : corrupt
              ? '记录格式异常。原始数据仍保存在手机上，导出文件包含饮水记录和设置，请妥善保管。'
              : '当前应用不支持此数据版本。请先导出副本，并使用兼容版本打开。'}
        </Text>
        <Button disabled={busy} title="重新读取" onPress={() => dispatch({ type: 'check' })} />
        <Button disabled={busy} title="导出原始数据" onPress={() => exportData(true)} />
        {corrupt && failed.backupDate && (
          <Button
            disabled={busy}
            title={`恢复备份（记录至 ${failed.backupDate}）`}
            onPress={() => confirmRecovery('restore')}
          />
        )}
        {corrupt && (
          <Button
            disabled={busy}
            title="重新开始"
            color="#AE3131"
            onPress={() => confirmRecovery('restart')}
          />
        )}
      </ScrollView>
    );
  }
  if (!state) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  return (
    <Ready
      reading={reading}
      readLetter={readLetter}
      backup={backup}
      busy={busy}
      state={state}
      dispatch={dispatch}
    >
      {children}
    </Ready>
  );
}
