import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDrinkingData } from '../../hooks/DrinkingProvider';
import { growth, species, stages, vitality } from '../../utils/ecology';
import { Card, Label, Page, ui, usePalette } from '../../components/UI';

export default function Guide() {
  const data = useDrinkingData();
  const c = usePalette();
  const { collected, label } = growth(data.peak);
  return (
    <Page
      menu
      focus={0.21}
      title="生态图鉴"
      sub={label + '   ·   已发现 ' + collected + ' / ' + species.length + ' 种'}
    >
      <Card title={'生命力  ' + Number(vitality(data).toFixed(2))}>
        <Label muted>按每日目标完成比例累计，每天最多 100 点。已解锁的阶段和物种会永久保留。</Label>
        {stages.map((s) => (
          <View key={s.at} style={ui.row}>
            <Ionicons
              name={s.at <= data.peak ? 'checkmark-circle' : 'lock-closed-outline'}
              color={s.at <= data.peak ? c.brand : c.sub}
              size={19}
            />
            <Label style={ui.flex} bold>
              {s.name}
            </Label>
            <Label muted>{s.at} 点</Label>
          </View>
        ))}
      </Card>
      <Label size={18} bold>
        岛上的动植物
      </Label>
      {species.map((s, i) => {
        const found = s.at <= data.peak;
        return (
          <Card key={s.name} style={ui.row}>
            <View
              style={{
                width: 58,
                height: 60,
                borderRadius: 18,
                backgroundColor: found ? c.tint : c.bg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {found ? (
                <Label size={30}>{s.icon}</Label>
              ) : (
                <Ionicons name="lock-closed-outline" size={22} color={c.sub} />
              )}
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Label bold size={16}>
                {String(i + 1).padStart(2, '0')} {s.name}
              </Label>
              <Label muted>{found ? s.note : '累计 ' + s.at + ' 点生命力解锁'}</Label>
            </View>
          </Card>
        );
      })}
    </Page>
  );
}
