import { useState } from 'react';
import { FloatingPanel } from '../../components/motion/FloatingPanel';
import { StaggerReveal, useRows } from '../../components/motion/StaggerReveal';
import { View, Pressable, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDrinkingData } from '../../hooks/DrinkingProvider';
import { growth, species, stages, vitality } from '../../utils/ecology';
import { Card, Label, Page, ui, usePalette, ActionButton } from '../../components/UI';
import { Specimen, Brush } from '../../components/Journal';

export default function Guide() {
  const data = useDrinkingData(),
    c = usePalette();
  const [selected, select] = useState<number>();
  const { collected, label } = growth(data.peak);
  const { width, fontScale } = useWindowDimensions();
  const rows = useRows(Math.ceil(species.length / 2));
  const tile = (Math.min(560, width) - 32) / 2;
  const vertical = tile < 154 || fontScale > 1.22;
  const size = Math.round(tile * (vertical ? 0.58 : 0.6));
  const close = () => select(undefined);
  const s = selected !== undefined ? species[selected] : undefined;
  return (
    <Page
      menu
      reveal
      title="山野图鉴"
      hero={
        <View style={{ paddingHorizontal: 20, paddingTop: 9, alignItems: 'flex-start' }}>
          <View style={{ backgroundColor: c.bg + 'A0', borderRadius: 10, paddingHorizontal: 5 }}>
            <Brush size={26}>{label}</Brush>
          </View>
        </View>
      }
    >
      <View style={[ui.row, { flexWrap: 'wrap' }]}>
        <Label size={16}>
          生命力{' '}
          <Label size={21} bold>
            {Number(vitality(data).toFixed(2))}
          </Label>
        </Label>
        <Label size={16}>
          已发现{' '}
          <Label size={21} bold>
            {collected} / {species.length}
          </Label>
        </Label>
      </View>
      <View style={{ height: 9, borderRadius: 6, backgroundColor: c.line }}>
        <View
          style={{
            height: 9,
            borderRadius: 6,
            backgroundColor: c.night ? c.gold : c.brand,
            width: `${(100 * collected) / species.length}%`,
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {species.map((sp, i) => {
          const found = sp.at <= data.peak;
          return (
            <StaggerReveal {...rows} index={Math.floor(i / 2)} key={sp.name}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={sp.name + (found ? '，查看物种' : '，' + sp.at + ' 点解锁')}
                onPress={() => select(i)}
                style={({ pressed }) => ({
                  flexGrow: 1,
                  paddingVertical: 9,
                  paddingLeft: 7,
                  paddingRight: 3,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexDirection: vertical ? 'column' : 'row',
                  borderRightWidth: i % 2 ? 0 : 0.65,
                  borderBottomWidth: 0.65,
                  borderColor: c.line,
                  backgroundColor: pressed ? c.tint : 'transparent',
                })}
              >
                <View style={{ flexShrink: 1, alignSelf: vertical ? 'center' : undefined }}>
                  <Label muted>{String(i + 1).padStart(2, '0')}</Label>
                  <Label size={15} bold muted={!found}>
                    {sp.name}
                  </Label>
                  {!found && <Ionicons name="lock-closed-outline" size={16} color={c.sub} />}
                </View>
                <Specimen index={i} size={size} locked={!found} />
              </Pressable>
            </StaggerReveal>
          );
        })}
      </View>
      <Card title="山水成长">
        <Label muted>按每日目标完成比例累计，每天最多 100 点。已解锁的阶段和物种会永久保留。</Label>
        {stages.map((x) => (
          <View key={x.at} style={ui.row}>
            <Ionicons
              name={x.at <= data.peak ? 'checkmark-circle' : 'lock-closed-outline'}
              color={x.at <= data.peak ? c.brand : c.sub}
              size={19}
            />
            <Label style={ui.flex} bold>
              {x.name}
            </Label>
            <Label muted>{x.at} 点</Label>
          </View>
        ))}
      </Card>
      {s && selected !== undefined && (
        <FloatingPanel onDismiss={close}>
          {(dismiss) => (
            <Card
              style={{
                alignItems: 'center',
                maxWidth: 420,
                width: '100%',
                alignSelf: 'center',
              }}
            >
              <Brush seal>{s.name}</Brush>
              <Specimen size={Math.min(205, tile)} index={selected} locked={data.peak < s.at} />
              <Label size={17}>
                {data.peak >= s.at ? s.note : '累计 ' + s.at + ' 点生命力解锁'}
              </Label>
              <ActionButton title="返回图鉴" onPress={dismiss} />
            </Card>
          )}
        </FloatingPanel>
      )}
    </Page>
  );
}
