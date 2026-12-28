import { useState } from 'react';
import { View } from 'react-native';
import { useDrinkingData } from '../hooks/DrinkingProvider';
import { ActionButton, Card, Field, isMl, Label, Page, ui, usePalette } from './UI';
import { Portrait } from './Lagoon';

export function Profile({ close }: { close?: () => void }) {
  const { world, settings, dispatch, backup, busy } = useDrinkingData();
  const c = usePalette();
  const [name, setName] = useState(world?.name ?? '小满');
  const [goal, setGoal] = useState(String(settings.goalMl));
  const [cup, setCup] = useState(String(settings.mlPerCup));
  const [saving, setSaving] = useState(false);
  const ready = !!name.trim() && isMl(goal) && isMl(cup);
  async function save() {
    setSaving(true);
    const result = await dispatch({
      type: 'world',
      name,
      goalMl: Number(goal),
      mlPerCup: Number(cup),
    });
    if (result) close?.();
    setSaving(false);
  }
  return (
    <Page
      back={close}
      title={world ? '伙伴与饮水目标' : '饮山'}
      sub={world ? '更换杯量只影响之后的记录。' : '为小狐狸取个名字，一起照看这方山水。'}
    >
      <Card>
        <View
          style={{ alignItems: 'center', backgroundColor: c.tint, borderRadius: 18, padding: 12 }}
        >
          <Portrait size={92} />
        </View>
        <Field label="伙伴名字" value={name} change={setName} />
        <Field label="每日目标（ml）" numeric value={goal} change={setGoal} />
        <Field label="一杯的容量（ml）" numeric value={cup} change={setCup} />
        <Label muted>
          {ready
            ? '轻点水滴「+ ' + Number(cup) + ' ml」即可记下一杯。'
            : '请填写伙伴名字，目标和杯量应为 1 到 99999 的整数。'}
        </Label>
        <ActionButton
          kind="main"
          title={world ? '保存' : '创建我的山水'}
          disabled={!ready || saving || busy}
          onPress={save}
        />
        {close ? (
          <ActionButton kind="link" title="取消" onPress={close} />
        ) : (
          <ActionButton
            kind="link"
            title="从 JSON 备份恢复"
            disabled={saving || busy}
            onPress={() => backup('import')}
          />
        )}
      </Card>
      {!world && (
        <Label muted style={ui.center}>
          记录仅保存在本机，可在「我的」中导出备份。
        </Label>
      )}
    </Page>
  );
}
