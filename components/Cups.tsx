import { useState } from 'react';
import { FadeThrough } from './motion/PageTransition';
import { PressFeedback } from './motion/PressFeedback';
import { Alert, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDrinkingData } from '../hooks/DrinkingProvider';
import { cupIcons, type Cup } from '../types';
import { cupPatch, cupsOf } from '../utils/drinking';
import { ActionButton, Field, isMl, Label, ui, usePalette } from './UI';

const symbols = ['水杯', '马克杯', '保温杯', '高脚杯', '大杯'];
type Props = { onDrink?: (ml: number) => void };

// Reuse the same editor in the capacity sheet and settings. A short press
// on the sheet is one drink only, never an implicit change of default.
export function Cups({ onDrink }: Props) {
  const { settings, dispatch, busy } = useDrinkingData();
  const c = usePalette();
  const cups = cupsOf(settings);
  const current = settings.defaultCup ?? cups[0].id;
  const [edit, setEdit] = useState<Cup | null>(null);
  const [ml, setMl] = useState('');
  const [primary, setPrimary] = useState(false);
  const [saving, setSaving] = useState(false);
  const blocked = saving || busy;
  function open(cup?: Cup) {
    setEdit(cup ?? { id: '', name: '', icon: 'cafe-outline', ml: settings.mlPerCup });
    setMl(String(cup?.ml ?? settings.mlPerCup));
    setPrimary(cup?.id === current);
  }
  async function commit(list: Cup[], id: string) {
    if (blocked) return;
    setSaving(true);
    try {
      if (await dispatch({ type: 'settings', patch: cupPatch(list, id) })) setEdit(null);
    } finally {
      setSaving(false);
    }
  }
  function remove(cup: Cup) {
    const remaining = cups.filter((item) => item.id !== cup.id);
    if (!remaining.length) return;
    const isDefault = current === cup.id;
    Alert.alert(
      '删除「' + cup.name + '」？',
      (isDefault ? '将改用「' + remaining[0].name + '」作为默认杯子。' : '') +
        '已保存的饮水记录会保留。',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: () => commit(remaining, isDefault ? remaining[0].id : current),
        },
      ],
    );
  }
  if (edit) {
    const ready = isMl(ml) && !!edit.name.trim() && !/[\r\n]/.test(edit.name);
    function save() {
      if (!edit || !ready) return;
      const next = {
        ...edit,
        name: edit.name.trim(),
        ml: Number(ml),
        id: edit.id || 'cup-' + Date.now().toString(36),
      };
      const list = edit.id ? cups.map((x) => (x.id === next.id ? next : x)) : [...cups, next];
      void commit(list, primary ? next.id : current);
    }
    return (
      <FadeThrough style={{ gap: 12 }}>
        <Label bold size={17}>
          {edit.id ? '编辑杯子' : '添加杯子'}
        </Label>
        <Field
          label="杯子名称"
          value={edit.name}
          maxLength={16}
          placeholder="例如，通勤保温杯"
          change={(name) => setEdit({ ...edit, name })}
        />
        <Field numeric label="杯子容量（ml）" value={ml} change={setMl} />
        {!isMl(ml) && <Label color={c.danger}>请填写 1 到 99999 的整数。</Label>}
        <View style={ui.wrap}>
          {cupIcons.map((icon, i) => (
            <PressFeedback
              key={icon}
              disabled={blocked}
              accessibilityRole="radio"
              accessibilityState={{ selected: edit.icon === icon }}
              accessibilityLabel={symbols[i] + '图标'}
              onPress={() => setEdit({ ...edit, icon })}
              style={{
                width: 45,
                height: 45,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 14,
                backgroundColor: edit.icon === icon ? c.brand : c.tint,
              }}
            >
              <Ionicons name={icon} size={23} color={edit.icon === icon ? c.on : c.brand} />
            </PressFeedback>
          ))}
        </View>
        {current === edit.id ? (
          <Label muted>默认杯量会同步到水滴和桌面小组件。</Label>
        ) : (
          <PressFeedback
            disabled={blocked}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: primary }}
            accessibilityLabel="设为默认杯子"
            onPress={() => setPrimary(!primary)}
            style={[ui.row, { justifyContent: 'flex-start', minHeight: 44 }]}
          >
            <Ionicons name={primary ? 'checkbox' : 'square-outline'} size={22} color={c.brand} />
            <Label>设为默认杯子</Label>
          </PressFeedback>
        )}
        <View style={ui.row}>
          <ActionButton disabled={blocked} title="取消" onPress={() => setEdit(null)} />
          <ActionButton
            disabled={blocked || !ready}
            style={ui.flex}
            title="保存杯子"
            kind="main"
            onPress={save}
          />
        </View>
        {!!edit.id && cups.length > 1 && (
          <ActionButton
            disabled={blocked}
            kind="danger"
            title="删除杯子"
            onPress={() => remove(edit)}
          />
        )}
      </FadeThrough>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <View style={ui.row}>
        <Label bold size={17}>
          我的杯子
        </Label>
        <ActionButton kind="link" disabled={blocked} title="添加杯子" onPress={() => open()} />
      </View>
      {cups.map((cup) => (
        <View
          key={cup.id}
          style={[ui.row, { backgroundColor: c.surface, borderRadius: 16, padding: 6 }]}
        >
          <PressFeedback
            accessibilityRole="button"
            accessibilityLabel={(onDrink ? '记录' : '编辑') + cup.name + ' ' + cup.ml + ' ml'}
            disabled={blocked}
            onPress={() => (onDrink ? onDrink(cup.ml) : open(cup))}
            onLongPress={() => open(cup)}
            style={[ui.flex, ui.row, { padding: 6 }]}
          >
            <View style={{ backgroundColor: c.tint, borderRadius: 14, padding: 10 }}>
              <Ionicons name={cup.icon} color={c.brand} size={24} />
            </View>
            <View style={[ui.flex, { gap: 2 }]}>
              <Label bold>{cup.name}</Label>
              <Label muted>
                {cup.ml} ml{cup.id === current ? ' · 默认' : ''}
              </Label>
            </View>
          </PressFeedback>
          <PressFeedback
            disabled={blocked}
            style={{ padding: 13 }}
            accessibilityLabel={'编辑杯子 ' + cup.name}
            accessibilityRole="button"
            onPress={() => open(cup)}
          >
            <Ionicons name="create-outline" size={21} color={c.brand} />
          </PressFeedback>
        </View>
      ))}
      <Label muted>
        {onDrink ? '轻点记一杯，长按编辑。' : '轻点编辑杯子，默认杯量会同步到水滴和桌面小组件。'}
      </Label>
    </View>
  );
}
