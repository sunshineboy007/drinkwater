import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  Image,
  Text,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { File, Directory, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { requireOptionalNativeModule } from 'expo';
import { Skia, SkiaPictureView, type SkImage } from '@shopify/react-native-skia';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { useDrinkingData } from '../hooks/DrinkingProvider';
import { useMotion } from '../hooks/Motion';
import type { Postcard, PostcardStyle } from '../types';
import { dateRange, weekEnd, weekFacts, themes, totals } from '../utils/postcards';
import { Brush } from './Journal';
import { ActionButton, Card, Label, ui, usePalette } from './UI';
import { letterArt, letterPng, loadLetterArt, paintLetter } from './LetterArt';

export function Envelope({ width = 48 }: { width?: number }) {
  return (
    <Svg width={width} height={width * 0.81} viewBox="0 0 120 97">
      <Path
        d="M62 23 Q75 -1 101 4 Q89 29 62 23M64 24 Q42 26 35 6 Q57 5 64 24"
        fill="#73a976"
        stroke="#f5e6bd"
        strokeWidth="2"
      />
      <Rect
        x="5"
        y="21"
        width="110"
        height="71"
        rx="9"
        fill="#ead0a1"
        stroke="#674531"
        strokeWidth="2"
      />
      <Path
        d="M8 88 L52 49 H69 L112 88 Q111 92 105 92 H14Z"
        fill="#fff2d2"
        stroke="#dcb87a"
        strokeWidth="2"
      />
      <Path
        d="M6 28 Q7 20 14 20 H106 Q113 20 114 28 L67 61 Q60 65 53 61Z"
        fill="#fff8e7"
        stroke="#d6b072"
        strokeWidth="2"
      />
      <Circle cx="60" cy="57" r="15" fill="#9a3c28" stroke="#eac08a" strokeWidth="2" />
      <Circle cx="60" cy="55" r="12" fill="#c55634" />
      <Path d="M59 62 Q50 56 60 47 Q68 57 62 62Z" fill="#ffda98" />
    </Svg>
  );
}

function Picture({
  card,
  image,
  back,
  width,
}: {
  card: Postcard;
  image: SkImage;
  back: boolean;
  width: number;
}) {
  const picture = useMemo(() => {
    const recorder = Skia.PictureRecorder();
    const c = recorder.beginRecording();
    c.scale(width / 1080, width / 1080);
    paintLetter(c, card, back, image);
    return recorder.finishRecordingAsPicture();
  }, [card, back, width, image]);
  return (
    <SkiaPictureView
      pointerEvents="none"
      picture={picture}
      style={{ width, height: (width * 4) / 3 }}
    />
  );
}

async function output(card: Postcard, back: boolean, image: SkImage, share: boolean) {
  const bytes = letterPng(card, back, image);
  const name = 'oasis-' + card.week + '-' + (back ? 'back' : 'front') + '-' + Date.now() + '.png';
  const album =
    Platform.OS === 'android' && Number(Platform.Version) >= 29 && !share
      ? requireOptionalNativeModule<{ save: (name: string) => Promise<void> }>('PostcardAlbum')
      : null;
  if (!share && !album && Platform.OS === 'android') {
    const dir = await Directory.pickDirectoryAsync();
    dir.createFile(name, 'image/png').write(bytes);
    Alert.alert('已保存到所选文件夹');
    return;
  }
  const file = new File(
    Paths.cache,
    share ? 'oasis-share-' + card.week + (back ? '-back' : '-front') + '.png' : name,
  );
  file.create({ overwrite: true });
  file.write(bytes);
  if (album) {
    try {
      await album.save(name);
      Alert.alert('已保存到相册', '图片位于「饮山」相册。');
    } finally {
      file.delete();
    }
  } else {
    if (!(await Sharing.isAvailableAsync())) throw Error('分享不可用');
    await Sharing.shareAsync(file.uri, {
      mimeType: 'image/png',
      UTI: 'public.png',
      dialogTitle: '饮山 · 山间来信',
    });
  }
}

function Reader({
  card,
  close,
  fromHome,
}: {
  card: Postcard;
  close: () => void;
  fromHome: boolean;
}) {
  const full = useDrinkingData();
  const { dispatch, touch } = full;
  const motion = useMotion();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const c = usePalette();
  const animate = motion.mode === 'natural' || motion.mode === 'soft';
  const [intro] = useState(() => fromHome && !card.read && animate);
  const [progress] = useState(() => new Animated.Value(intro ? 0 : 1));
  const [angle] = useState(() => new Animated.Value(0));
  const [opened, setOpened] = useState(!intro);
  const [back, setBack] = useState(false);
  const [turning, setTurning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState<{
    style: PostcardStyle;
    front: SkImage;
    reverse: SkImage;
  }>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const attempted = useRef(false);
  const active = useRef(true);
  const w = Math.floor(
    Math.min(470, width - 34, Math.max(248, (height - insets.top - insets.bottom - 255) * 0.75)),
  );
  const style = card.style;
  const image = loaded?.style === style ? (back ? loaded.reverse : loaded.front) : undefined;
  const { days } = full;
  const changed = useMemo(
    () => JSON.stringify(weekFacts({ days }, card.week)) !== JSON.stringify(card.facts),
    [days, card.week, card.facts],
  );
  const stamp = useRef<{ night: boolean; image: SkImage } | null>(null);
  const locked = busy || turning || !opened;
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      angle.stopAnimation();
      progress.stopAnimation();
    };
  }, [progress, angle]);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    // Changing the front illustration does not change the fox portrait on the back.
    const reverse =
      stamp.current?.night === card.scene.night ? stamp.current.image : loadLetterArt(card, true);
    Promise.all([loadLetterArt(card, false), reverse])
      .then(([front, reverse]) => {
        if (!alive) return;
        if (!front || !reverse) {
          setFailed(true);
          return;
        }
        stamp.current = { night: card.scene.night, image: reverse };
        setLoaded({ style, front, reverse });
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [style, card.scene.night, retry]);
  useEffect(() => {
    if (!loaded || opened) return;
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: animate ? 1620 : 0,
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished) setOpened(true);
    });
    return () => anim.stop();
  }, [loaded, opened, animate, progress]);
  useEffect(() => {
    if (!opened || !image || card.read || attempted.current) return;
    attempted.current = true;
    void dispatch({ type: 'letter', week: card.week, op: 'read' });
  }, [opened, image, card.read, card.week, dispatch]);
  function flip() {
    if (locked || !image) return;
    touch();
    if (!animate) {
      setBack(!back);
      return;
    }
    setTurning(true);
    Animated.timing(angle, { toValue: 90, duration: 185, useNativeDriver: true }).start(
      ({ finished }) => {
        if (!finished || !active.current) return;
        angle.setValue(-90);
        setBack(!back);
        Animated.timing(angle, { toValue: 0, duration: 210, useNativeDriver: true }).start(() => {
          if (active.current) setTurning(false);
        });
      },
    );
  }
  async function save(share: boolean) {
    if (!image || locked) return;
    setBusy(true);
    try {
      await output(card, back, image, share);
    } catch (e) {
      if (!/cancel/i.test(String(e)))
        Alert.alert('图片未导出', '请检查可用空间和系统分享功能后重试。');
    } finally {
      if (active.current) setBusy(false);
    }
  }
  function refresh() {
    Alert.alert(
      '用最新记录重新生成？',
      '更新这周的饮水统计和来信，保留当时的狐狸名字、成长阶段和所选画面。',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '重新生成',
          onPress: () => void dispatch({ type: 'letter', week: card.week, op: 'refresh' }),
        },
      ],
    );
  }
  const info = totals(card.facts);
  const reveal = (outputRange: number[]) =>
    progress.interpolate({ inputRange: [0, 0.4, 0.73, 1], outputRange });
  return (
    <Modal
      transparent
      animationType={animate ? 'fade' : 'none'}
      onRequestClose={close}
      statusBarTranslucent
    >
      <View style={{ flex: 1, backgroundColor: '#00191dee', paddingTop: insets.top + 10 }}>
        <View style={[ui.row, { paddingHorizontal: 18 }]}>
          <Label bold color="#fff4dc">
            {card.week.slice(0, 4)} · {dateRange(card.week)}
          </Label>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="关闭山间来信"
            onPress={close}
            style={{ padding: 12 }}
          >
            <Label color="#fff" bold>
              关闭
            </Label>
          </Pressable>
        </View>
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            alignItems: 'center',
            paddingBottom: insets.bottom + 14,
            gap: 12,
          }}
        >
          {failed ? (
            <ActionButton title="图片加载失败，点此重试" onPress={() => setRetry((r) => r + 1)} />
          ) : !image ? (
            <ActivityIndicator color="white" />
          ) : (
            <View
              style={{
                width: w,
                height: (w * 4) / 3,
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <Animated.View
                style={{
                  opacity: reveal([0, 0, 1, 1]),
                  transform: [
                    { perspective: 1100 },
                    { translateY: reveal([46, 50, -26, 0]) },
                    { scale: reveal([0.18, 0.24, 0.78, 1]) },
                    {
                      rotateY: angle.interpolate({
                        inputRange: [-90, 90],
                        outputRange: ['-90deg', '90deg'],
                      }),
                    },
                  ],
                }}
              >
                <Pressable
                  onPress={flip}
                  accessibilityRole="button"
                  accessibilityLabel={
                    back
                      ? card.body + '，来自' + card.scene.name + '，轻点翻回正面'
                      : '本周饮水 ' + info.ml + ' 毫升，达标 ' + info.met + ' 天，轻点读信'
                  }
                  style={{ borderRadius: 9, overflow: 'hidden' }}
                >
                  <Picture card={card} image={image} back={back} width={w} />
                </Pressable>
              </Animated.View>
              {!opened && (
                <Animated.View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    opacity: reveal([1, 1, 0.5, 0]),
                    transform: [
                      { translateY: reveal([54, -14, 53, 120]) },
                      { scale: reveal([0.48, 1, 1, 1.1]) },
                      {
                        rotate: progress.interpolate({
                          inputRange: [0, 0.4, 1],
                          outputRange: ['-9deg', '0deg', '2deg'],
                        }),
                      },
                    ],
                  }}
                >
                  <Envelope width={w * 0.68} />
                </Animated.View>
              )}
            </View>
          )}
          {opened && image && (
            <>
              <Pressable accessibilityRole="button" style={{ padding: 6 }} onPress={flip}>
                <Label color="#d6e5df">{back ? '轻点翻回正面' : '轻点翻面，读狐狸的信'}</Label>
              </Pressable>
              <View
                style={{
                  backgroundColor: c.bg,
                  borderRadius: 22,
                  padding: 12,
                  width: Math.min(width - 24, 494),
                  gap: 9,
                }}
              >
                {!back && (
                  <View style={ui.row}>
                    {(Object.keys(themes) as PostcardStyle[]).map((key) => (
                      <Pressable
                        key={key}
                        disabled={locked}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: style === key }}
                        onPress={() =>
                          void dispatch({
                            type: 'letter',
                            week: card.week,
                            op: 'style',
                            style: key,
                          })
                        }
                        style={{
                          flex: 1,
                          paddingVertical: 11,
                          alignItems: 'center',
                          backgroundColor: style === key ? c.tint : c.bg,
                          borderRadius: 14,
                        }}
                      >
                        <Label bold={style === key} color={style === key ? c.brand : c.sub}>
                          {themes[key]}
                        </Label>
                      </Pressable>
                    ))}
                  </View>
                )}
                <View style={ui.row}>
                  {Platform.OS === 'android' && (
                    <ActionButton
                      style={ui.flex}
                      title="保存图片"
                      disabled={locked}
                      onPress={() => save(false)}
                    />
                  )}
                  <ActionButton
                    style={ui.flex}
                    title="分享"
                    disabled={locked}
                    onPress={() => save(true)}
                  />
                  <ActionButton style={ui.flex} kind="main" title="收好" onPress={close} />
                </View>
                {changed && (
                  <ActionButton
                    kind="link"
                    title="本周记录有变化 · 重新生成"
                    disabled={locked}
                    onPress={refresh}
                  />
                )}
              </View>
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

export function OpenLetter({
  week,
  close,
  fromHome = false,
}: {
  week: string;
  close: () => void;
  fromHome?: boolean;
}) {
  const { postcards } = useDrinkingData();
  const card = postcards?.[week];
  useEffect(() => {
    if (!card) close();
  }, [card, close]);
  return card ? <Reader key={week} card={card} close={close} fromHome={fromHome} /> : null;
}

export function Album() {
  const { postcards, date, readLetter } = useDrinkingData();
  const [expanded, expand] = useState(false);
  const [unreadOnly, filter] = useState(false);
  const [page, go] = useState(0);
  const c = usePalette();
  const all = useMemo(
    () =>
      Object.values(postcards ?? {})
        .filter((x) => weekEnd(x.week) < date)
        .sort((a, b) => b.week.localeCompare(a.week)),
    [postcards, date],
  );
  const unread = all.filter((x) => !x.read);
  const list = expanded && unreadOnly ? unread : all;
  const pages = Math.max(1, Math.ceil(list.length / 6));
  const current = Math.min(page, pages - 1);
  const first = unread[0] ?? all[0];
  return (
    <Card
      style={{
        borderWidth: 0,
        borderRadius: 0,
        borderTopWidth: 0.7,
        padding: 0,
        paddingTop: 9,
        gap: 6,
        backgroundColor: 'transparent',
      }}
    >
      <View style={ui.row}>
        <Brush size={25} seal>
          山间来信
        </Brush>
        {!!first && (
          <ActionButton
            title={expanded ? '收起相册' : '全部 ' + all.length + ' 封'}
            kind="link"
            onPress={() => {
              expand(!expanded);
              filter(false);
              go(0);
            }}
          />
        )}
      </View>
      {!expanded ? (
        <Pressable
          disabled={!first}
          accessibilityRole={first ? 'button' : 'text'}
          accessibilityLabel={first ? '查看来信 ' + first.week : '每周一收到山间来信'}
          onPress={() => first && readLetter({ week: first.week })}
          style={{
            borderRadius: 14,
            padding: 5,
            borderColor: '#B68E55',
            borderWidth: 1,
            borderStyle: 'dashed',
            backgroundColor: '#F8E6C3',
          }}
        >
          <View style={{ width: '100%', aspectRatio: 2, borderRadius: 9, overflow: 'hidden' }}>
            <Image
              source={require('../assets/journal/post.png')}
              resizeMode="cover"
              style={{ width: '100%', height: '100%' }}
            />
            <View
              style={{
                position: 'absolute',
                right: '3%',
                bottom: '7%',
                width: '52%',
                alignItems: 'flex-end',
              }}
            >
              <Text
                maxFontSizeMultiplier={1.18}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ fontSize: 17, fontWeight: '700', textAlign: 'right', color: '#392310' }}
              >
                {first ? first.scene.name + '的来信' : '每周一寄达'}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ fontSize: 12, color: '#653E18' }}
              >
                {first
                  ? dateRange(first.week) +
                    ' · ' +
                    (unread.length ? unread.length + ' 封未读' : '重温回忆')
                  : '静候第一封信'}
              </Text>
            </View>
          </View>
        </Pressable>
      ) : (
        <>
          <View style={ui.row}>
            <ActionButton
              style={ui.flex}
              kind={!unreadOnly ? 'main' : 'soft'}
              title="所有来信"
              onPress={() => {
                filter(false);
                go(0);
              }}
            />
            <ActionButton
              style={ui.flex}
              kind={unreadOnly ? 'main' : 'soft'}
              title={'未读 ' + unread.length}
              onPress={() => {
                filter(true);
                go(0);
              }}
            />
          </View>
          {!list.length && <Label muted>每封信都读过了。</Label>}
          <View style={[ui.wrap, { justifyContent: 'space-between' }]}>
            {list.slice(current * 6, current * 6 + 6).map((card) => (
              <Pressable
                key={card.week}
                accessibilityRole="button"
                accessibilityLabel={(card.read ? '重读' : '拆开') + card.week + ' 来信'}
                onPress={() => readLetter({ week: card.week })}
                style={{ width: '48%', gap: 5, paddingBottom: 10 }}
              >
                <View style={{ overflow: 'hidden', borderRadius: 11 }}>
                  <Image
                    source={letterArt[card.style]}
                    resizeMode="cover"
                    style={{ width: '100%', height: 'auto', aspectRatio: 0.75 }}
                  />
                  <View style={{ position: 'absolute', bottom: '8%', alignSelf: 'center' }}>
                    <Label bold size={15} color={card.style === 'moon' ? '#ffe6a5' : '#174536'}>
                      {totals(card.facts).ml} ml
                    </Label>
                  </View>
                </View>
                <Label size={12} bold>
                  {card.week.slice(0, 4)} · {dateRange(card.week)}
                </Label>
                <Label muted size={13}>
                  {themes[card.style]}
                  {card.read ? '' : ' · 未读'}
                </Label>
              </Pressable>
            ))}
          </View>
          {pages > 1 && (
            <View style={ui.row}>
              <ActionButton
                disabled={current === 0}
                title="上一页"
                onPress={() => go(current - 1)}
              />
              <Label muted>
                {current + 1} / {pages}
              </Label>
              <ActionButton
                disabled={current + 1 === pages}
                title="下一页"
                onPress={() => go(current + 1)}
              />
            </View>
          )}
        </>
      )}
    </Card>
  );
}
