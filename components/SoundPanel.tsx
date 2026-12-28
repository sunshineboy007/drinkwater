import React from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useSound } from '../hooks/Sound';
import { useEnvironment } from '../hooks/Environment';
import { phases, skies } from '../utils/environment';
import { ActionButton, Label, ui, usePalette } from './UI';
import { Item } from './Journal';

function Level({
  title,
  level,
  change,
}: {
  title: string;
  level: number;
  change: (v: number) => void;
}) {
  const c = usePalette(),
    width = React.useRef(0);
  return (
    <View style={ui.row}>
      <Label bold style={{ width: 64 }}>
        {title}
      </Label>
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel={title}
        accessibilityValue={{ min: 0, max: 100, now: level }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          change(
            Math.max(0, Math.min(100, level + (e.nativeEvent.actionName === 'increment' ? 5 : -5))),
          )
        }
        style={{ flex: 1, flexDirection: 'row', height: 44, alignItems: 'center' }}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
        onPress={(e) => {
          if (width.current)
            change(
              Math.max(
                0,
                Math.min(100, Math.round((e.nativeEvent.locationX / width.current) * 20) * 5),
              ),
            );
        }}
      >
        <View
          pointerEvents="none"
          style={{ height: 8, borderRadius: 4, flex: 1, backgroundColor: c.line }}
        >
          <View
            style={{ backgroundColor: c.brand, width: `${level}%`, height: 8, borderRadius: 4 }}
          />
          <View
            style={{
              position: 'absolute',
              left: `${level}%`,
              marginLeft: -8,
              top: -4,
              width: 16,
              height: 16,
              borderRadius: 8,
              backgroundColor: c.brand,
            }}
          />
        </View>
      </Pressable>
      <Label style={{ width: 47, textAlign: 'right' }}>{level}%</Label>
    </View>
  );
}
export function SoundPanel() {
  const { prefs: p, change, listen, preview, error, stopAt, timer } = useSound(),
    { scene } = useEnvironment();
  const c = usePalette();
  const [sources, show] = React.useState(false);
  React.useEffect(() => () => listen(false), [listen]);
  return (
    <>
      <View style={ui.row}>
        <Item index={3} />
        <View style={ui.flex}>
          <Label bold size={17}>
            自然环境音
          </Label>
          <Label muted>
            {phases[scene.phase]} · {skies[scene.sky]} · 自动混音
          </Label>
        </View>
        <Switch
          accessibilityLabel="自然环境音"
          value={p.enabled}
          onValueChange={(enabled) => change({ enabled })}
          trackColor={{ true: c.brand }}
        />
      </View>
      <View style={ui.row}>
        {[false, true].map((v) => (
          <ActionButton
            key={String(v)}
            title={v ? '仅静境' : '首页和静境'}
            kind={v === p.fullOnly ? 'main' : 'soft'}
            style={ui.flex}
            onPress={() => change({ fullOnly: v })}
          />
        ))}
      </View>
      <Label muted>
        轻点音量条调节。雨声随天气变化，林鸟、蝉鸣和夜虫随时段出现。省电时最多保留两层底声。
      </Label>
      <View>
        {(
          [
            ['volume', '总音量'],
            ['water', '溪流'],
            ['wind', '山风'],
            ['rain', '雨声'],
            ['wildlife', '鸟虫'],
          ] as const
        ).map(([k, title]) => (
          <Level key={k} title={title} level={p[k]} change={(v) => change({ [k]: v })} />
        ))}
      </View>
      <ActionButton
        title={preview ? '停止试听' : '试听当前山水 · 10 秒'}
        disabled={!preview && !p.volume}
        kind="main"
        onPress={() => listen(!preview)}
      />
      {error && <Label color={c.danger}>暂时无法播放声音，请关闭后重新开启。</Label>}
      <View style={[ui.row, { borderTopWidth: 1, borderColor: c.line, paddingTop: 10 }]}>
        <Label bold size={16}>
          交互音效
        </Label>
        <Switch
          accessibilityLabel="交互音效"
          value={p.effects}
          onValueChange={(effects) => change({ effects })}
          trackColor={{ true: c.brand }}
        />
      </View>
      <Label muted>记水成功和轻点湖面时，听见轻柔的水声。</Label>
      {p.effects && (
        <Level
          title="音效"
          level={p.effectVolume}
          change={(effectVolume) => change({ effectVolume })}
        />
      )}
      {!!stopAt && <ActionButton title="取消静境定时关闭" onPress={() => timer(0)} />}
      <Label muted>
        声音可离线播放，遵循系统静音设置。切到后台或锁屏时暂停。进入全屏静境，点右上角的天气图标可定时关闭声音。
      </Label>
      <ActionButton
        kind="link"
        title={sources ? '收起素材说明' : '环境音来源与字体许可'}
        onPress={() => show(!sources)}
      />
      {sources && (
        <Label muted size={12}>
          {require('../assets/journal/notices.json').text}
        </Label>
      )}
    </>
  );
}
