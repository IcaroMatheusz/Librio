import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, ScrollView, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { LibraryButton, LibraryIconButton, libraryType, useLibraryTheme } from '../design/libraryTheme';
import type { Box } from '../lib/balloons';
import type { Picture } from './BalloonFinder';

type Item = { id: string; box: Box };
type Props = {
  page: number; manga: boolean; boxes: readonly Box[] | undefined; corrected: boolean;
  /** False when the work has no identity to keep corrections for. */
  kept: boolean;
  getPicture: (page: number) => Promise<Picture>;
  /** Without boxes the page goes back to automatic. */
  onSave: (boxes: readonly Box[] | undefined) => void; onClose: () => void;
};

// The marks sit on top of the comic, so they do not follow the theme.
const MARK = '#7008E7';
const TILE = 96;
const TILE_HEIGHT = 92;
const THUMB = { width: 78, height: 50 };
const MIN_DRAWN = 18;
const REACH = 10;

function union(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return { x, y, width: Math.max(...boxes.map((box) => box.x + box.width)) - x, height: Math.max(...boxes.map((box) => box.y + box.height)) - y };
}
const distance = (a: Box, b: Box) => Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2);

/** Fixes the order of a page's balloons, and removes, joins or adds them. */
export function BalloonEditor({ page, manga, boxes, corrected, kept, getPicture, onSave, onClose }: Props) {
  const { colors } = useLibraryTheme();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<readonly Item[]>();
  const [history, setHistory] = useState<readonly (readonly Item[])[]>([]);
  const [selected, setSelected] = useState<readonly string[]>([]);
  /** Balloons already tapped while the whole order is being redone. */
  const [sequence, setSequence] = useState<readonly string[]>();
  const [picture, setPicture] = useState<Picture>();
  const [unreadable, setUnreadable] = useState(false);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const created = useRef(0);
  const items = draft ?? boxes?.map((box, index) => ({ id: `${page}-${index}`, box }));
  const edited = history.length > 0;
  const wide = area.width > area.height;

  useEffect(() => {
    let active = true;
    getPicture(page).then((next) => { if (active) setPicture(next); }, () => { if (active) setUnreadable(true); });
    return () => { active = false; };
  }, [getPicture, page]);

  function change(next: readonly Item[], selection: readonly string[] = []) {
    if (!items) return;
    setHistory([...history, items]);
    setDraft(next);
    setSelected(selection);
  }
  function finish() {
    if (draft && edited) onSave(draft.map(({ box }) => box));
    onClose();
  }
  function undo() {
    setDraft(history.at(-1));
    setHistory(history.slice(0, -1));
    setSelected([]);
  }
  function reset() {
    setDraft(undefined);
    setHistory([]);
    setSelected([]);
    if (corrected) onSave(undefined);
  }
  function applySequence(ids: readonly string[]) {
    setSequence(undefined);
    if (!items || !ids.length) return;
    change([...ids.flatMap((id) => items.filter((item) => item.id === id)), ...items.filter(({ id }) => !ids.includes(id))]);
  }
  function toggle(id: string) {
    const list = sequence ?? selected;
    const next = list.includes(id) ? list.filter((other) => other !== id) : [...list, id];
    if (!sequence) setSelected(next);
    else if (next.length === items?.length) applySequence(next);
    else setSequence(next);
  }
  function join() {
    if (!items || selected.length < 2) return;
    const parts = items.filter(({ id }) => selected.includes(id));
    const joined = { id: `novo-${created.current += 1}`, box: union(parts.map(({ box }) => box)) };
    change(items.flatMap((item) => item === parts[0] ? [joined] : selected.includes(item.id) ? [] : [item]), [joined.id]);
  }
  function add(box: Box) {
    if (!items || sequence) return;
    // It goes right after the nearest balloon, which is usually its neighbour in the reading.
    const nearest = items.reduce((best, item, index) => best < 0 || distance(item.box, box) < distance(items[best].box, box) ? index : best, -1);
    const item = { id: `novo-${created.current += 1}`, box };
    change([...items.slice(0, nearest + 1), item, ...items.slice(nearest + 1)], [item.id]);
  }
  function move(id: string, target: number, first: boolean) {
    if (!items) return false;
    const from = items.findIndex((item) => item.id === id);
    const to = Math.max(0, Math.min(items.length - 1, target));
    if (from < 0 || from === to) return false;
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    if (first) setHistory([...history, items]);
    setDraft(next);
    return true;
  }

  const single = selected.length === 1 ? items?.findIndex(({ id }) => id === selected[0]) ?? -1 : -1;
  const text = [libraryType.body, { color: colors.secondary }];
  const back = sequence ? () => setSequence(undefined) : finish;

  return (
    <Modal visible animationType="fade" onRequestClose={back} statusBarTranslucent navigationBarTranslucent={Platform.OS !== 'android'}
      supportedOrientations={['portrait', 'landscape']}>
      <GestureHandlerRootView style={[s.fill, { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom,
        paddingLeft: insets.left, paddingRight: insets.right }]}>
        <View style={[s.header, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={s.fill}>
            <Text accessibilityRole="header" style={[s.title, { color: colors.text }]}>Corrigir balões</Text>
            <Text style={[libraryType.caption, { color: colors.secondary }]}>Página {page}</Text>
          </View>
          {!sequence && <>
            <LibraryIconButton label="Desfazer" icon="undo-2" disabled={!edited} onPress={undo} />
            <LibraryButton label="Concluir" icon="check" onPress={finish} />
          </>}
        </View>
        <View style={[s.fill, wide && s.row]} onLayout={({ nativeEvent: { layout: { width, height } } }) => setArea({ width, height })}>
          <PageStage picture={picture} unreadable={unreadable} items={items} selected={selected} sequence={sequence}
            onToggle={toggle} onClear={() => { if (!sequence) setSelected([]); }} onDraw={add} />
          <View style={[s.panel, { backgroundColor: colors.surface, borderColor: colors.border }, wide ? s.side : s.below]}>
            {!items ? (
              <View style={s.waiting} accessibilityLiveRegion="polite">
                <ActivityIndicator color={colors.accent} />
                <Text style={text}>Procurando os balões…</Text>
              </View>
            ) : sequence ? <>
              <Text accessibilityLiveRegion="polite" style={text}>
                Toque nos balões na ordem em que devem ser lidos. {sequence.length} de {items.length}.
              </Text>
              <View style={s.actions}>
                <LibraryButton label="Cancelar" variant="secondary" style={s.fill} onPress={() => setSequence(undefined)} />
                <LibraryButton label="Pronto" style={s.fill} disabled={!sequence.length} onPress={() => applySequence(sequence)} />
              </View>
            </> : <>
              {items.length ? <OrderStrip items={items} picture={picture} selected={selected} onToggle={toggle} onMove={move} />
                : <Text style={text}>Nenhum balão nesta página. Ao ler, ela será mostrada inteira.</Text>}
              {selected.length ? (
                <View style={s.actions}>
                  {selected.length > 1 ? <LibraryButton label={`Juntar ${selected.length}`} icon="combine" variant="secondary" style={s.fill} onPress={join} /> : <>
                    <LibraryIconButton label="Ler antes" icon="arrow-left" disabled={single <= 0} style={{ backgroundColor: colors.inset }}
                      onPress={() => move(selected[0], single - 1, true)} />
                    <LibraryIconButton label="Ler depois" icon="arrow-right" disabled={single < 0 || single >= items.length - 1} style={{ backgroundColor: colors.inset }}
                      onPress={() => move(selected[0], single + 1, true)} />
                  </>}
                  <LibraryButton label="Remover" icon="trash-2" variant="secondary" style={s.fill}
                    onPress={() => change(items.filter(({ id }) => !selected.includes(id)))} />
                </View>
              ) : <>
                <Text style={[libraryType.caption, { color: colors.secondary }]}>
                  Segure e arraste para mudar a ordem. Toque em um balão para remover, ou em dois para juntar. Faltou um? Desenhe em volta dele na página.
                  {!kept && ' Neste arquivo avulso, a correção vale só até você fechar a leitura.'}
                </Text>
                <View style={s.actions}>
                  <LibraryButton label="Refazer a ordem" icon="list-ordered" variant="secondary" style={s.fill} disabled={items.length < 2}
                    onPress={() => setSequence([])} />
                  <LibraryButton label="Automático" accessibleName="Voltar ao automático" icon="rotate-ccw" variant="secondary" style={s.fill}
                    disabled={!edited && !corrected} onPress={reset} />
                </View>
              </>}
            </>}
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function PageStage({ picture, unreadable, items, selected, sequence, onToggle, onClear, onDraw }: {
  picture: Picture | undefined; unreadable: boolean; items: readonly Item[] | undefined; selected: readonly string[]; sequence: readonly string[] | undefined;
  onToggle: (id: string) => void; onClear: () => void; onDraw: (box: Box) => void;
}) {
  const { colors } = useLibraryTheme();
  const [area, setArea] = useState({ width: 0, height: 0 });
  const ratio = picture?.aspectRatio ?? 0.66;
  const width = Math.min(area.width, area.height * ratio);
  const height = width / ratio;
  const from = useSharedValue({ x: 0, y: 0 });
  const to = useSharedValue({ x: 0, y: 0 });
  const drawing = useSharedValue(false);

  function press(x: number, y: number) {
    const hit = items?.filter(({ box }) => x > box.x * width - REACH && x < (box.x + box.width) * width + REACH
      && y > box.y * height - REACH && y < (box.y + box.height) * height + REACH)
      .sort((a, b) => a.box.width * a.box.height - b.box.width * b.box.height)[0];
    if (hit) onToggle(hit.id);
    else onClear();
  }
  function draw(x: number, y: number, drawnWidth: number, drawnHeight: number) {
    if (drawnWidth >= MIN_DRAWN && drawnHeight >= MIN_DRAWN / 2) onDraw({ x: x / width, y: y / height, width: drawnWidth / width, height: drawnHeight / height });
  }
  const clamp = (value: number, limit: number) => { 'worklet'; return Math.max(0, Math.min(limit, value)); };

  const tap = useTapGesture({ maxDistance: 8, onDeactivate: (event) => { if (!event.canceled) scheduleOnRN(press, event.x, event.y); } });
  const pan = usePanGesture({
    enabled: !!items && !sequence, maxPointers: 1, minDistance: 8,
    onActivate: (event) => {
      const start = { x: clamp(event.x - event.translationX, width), y: clamp(event.y - event.translationY, height) };
      from.set(start);
      to.set({ x: clamp(event.x, width), y: clamp(event.y, height) });
      drawing.set(true);
    },
    onUpdate: (event) => { to.set({ x: clamp(event.x, width), y: clamp(event.y, height) }); },
    onFinalize: (event) => {
      if (!drawing.value) return;
      drawing.set(false);
      if (!event.canceled) {
        scheduleOnRN(draw, Math.min(from.value.x, to.value.x), Math.min(from.value.y, to.value.y),
          Math.abs(to.value.x - from.value.x), Math.abs(to.value.y - from.value.y));
      }
    },
  });
  const gesture = useCompetingGestures(tap, pan);
  const outline = useAnimatedStyle(() => ({
    opacity: drawing.value ? 1 : 0,
    left: Math.min(from.value.x, to.value.x), top: Math.min(from.value.y, to.value.y),
    width: Math.abs(to.value.x - from.value.x), height: Math.abs(to.value.y - from.value.y),
  }));

  return (
    <View style={s.stage}>
      <View style={s.center} onLayout={({ nativeEvent: { layout } }) => setArea({ width: layout.width, height: layout.height })}>
        {unreadable ? <Text accessibilityRole="alert" style={[libraryType.body, { color: colors.secondary }]}>Não foi possível mostrar esta página.</Text>
          : !picture || !width ? <ActivityIndicator color={colors.accent} /> : (
            <GestureDetector gesture={gesture} touchAction="none">
              <View style={{ width, height }} importantForAccessibility="no-hide-descendants">
                <Image source={{ uri: picture.uri }} resizeMode="stretch" resizeMethod="scale" fadeDuration={0} style={StyleSheet.absoluteFill} />
                {items?.map(({ id, box }, index) => {
                  const active = (sequence ?? selected).includes(id);
                  const number = sequence ? sequence.indexOf(id) + 1 : index + 1;
                  return (
                    <View key={id} pointerEvents="none" style={[s.box, { left: box.x * width, top: box.y * height, width: box.width * width, height: box.height * height },
                      active && s.boxActive]}>
                      {number > 0 && <View style={s.badge}><Text style={s.badgeText} allowFontScaling={false}>{number}</Text></View>}
                    </View>
                  );
                })}
                <Animated.View pointerEvents="none" style={[s.box, s.drawn, outline]} />
              </View>
            </GestureDetector>
          )}
      </View>
    </View>
  );
}

function OrderStrip({ items, picture, selected, onToggle, onMove }: {
  items: readonly Item[]; picture: Picture | undefined; selected: readonly string[];
  onToggle: (id: string) => void; onMove: (id: string, target: number, first: boolean) => boolean;
}) {
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const frame = useRef<React.ComponentRef<typeof View>>(null);
  const scroll = useRef(0);
  const bounds = useRef({ left: 0, width: 0 });
  const drag = useRef<{ id: string; origin: number; scroll: number; travel: number; finger: number; saved: boolean }>(undefined);
  // Tiles keep their place in the tree during a drag: a view that moves there loses the finger.
  const [dragging, setDragging] = useState<{ id: string; order: readonly string[] }>();
  const dragPosition = useSharedValue(0);
  const latest = useRef({ items, onMove });
  useEffect(() => { latest.current = { items, onMove }; });

  const follow = useCallback(() => {
    const state = drag.current;
    if (!state) return;
    const last = (latest.current.items.length - 1) * TILE;
    const position = Math.max(0, Math.min(last, state.origin + state.travel + scroll.current - state.scroll));
    dragPosition.set(position);
    if (latest.current.onMove(state.id, Math.round(position / TILE), !state.saved)) state.saved = true;
  }, [dragPosition]);

  // Near the ends the strip scrolls by itself while a balloon is being dragged.
  useEffect(() => {
    if (!dragging) return;
    const timer = setInterval(() => {
      const state = drag.current;
      if (!state) return;
      const place = state.finger - bounds.current.left;
      const speed = place < 44 ? -9 : place > bounds.current.width - 44 ? 9 : 0;
      const limit = Math.max(0, latest.current.items.length * TILE - bounds.current.width);
      const next = Math.max(0, Math.min(limit, scroll.current + speed));
      if (next === scroll.current) return;
      scroll.current = next;
      scroller.current?.scrollTo({ x: next, animated: false });
      follow();
    }, 16);
    return () => clearInterval(timer);
  }, [dragging, follow]);

  function start(id: string, finger: number) {
    const origin = latest.current.items.findIndex((item) => item.id === id) * TILE;
    frame.current?.measureInWindow((left, _top, width) => { bounds.current = { left, width }; });
    drag.current = { id, origin, scroll: scroll.current, travel: 0, finger, saved: false };
    dragPosition.set(origin);
    setDragging({ id, order: latest.current.items.map((item) => item.id) });
  }
  function drive(travel: number, finger: number) {
    if (!drag.current) return;
    drag.current.travel = travel;
    drag.current.finger = finger;
    follow();
  }
  function stop() {
    drag.current = undefined;
    setDragging(undefined);
  }

  return (
    <View ref={frame} collapsable={false}>
      <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} scrollEnabled={!dragging} scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => { if (!drag.current) scroll.current = nativeEvent.contentOffset.x; }}
        contentContainerStyle={{ width: items.length * TILE, height: TILE_HEIGHT }}>
        {(dragging?.order ?? items.map(({ id }) => id)).map((id) => items.findIndex((item) => item.id === id)).map((index) => index >= 0 && (
          <OrderTile key={items[index].id} item={items[index]} index={index} count={items.length} picture={picture} selected={selected.includes(items[index].id)}
            lifted={dragging?.id === items[index].id} dragPosition={dragPosition} onToggle={onToggle} onMove={onMove} onStart={start} onDrive={drive} onStop={stop} />
        ))}
      </ScrollView>
    </View>
  );
}

function OrderTile({ item: { id, box }, index, count, picture, selected, lifted, dragPosition, onToggle, onMove, onStart, onDrive, onStop }: {
  item: Item; index: number; count: number; picture: Picture | undefined; selected: boolean; lifted: boolean; dragPosition: SharedValue<number>;
  onToggle: (id: string) => void; onMove: (id: string, target: number, first: boolean) => boolean;
  onStart: (id: string, finger: number) => void; onDrive: (travel: number, finger: number) => void; onStop: () => void;
}) {
  const { colors } = useLibraryTheme();
  const position = useSharedValue(index * TILE);
  useEffect(() => { position.set(withTiming(index * TILE, { duration: 150 })); }, [index, lifted, position]);
  const pan = usePanGesture({
    activateAfterLongPress: 220, maxPointers: 1,
    onActivate: (event) => { scheduleOnRN(onStart, id, event.absoluteX); },
    onUpdate: (event) => { scheduleOnRN(onDrive, event.translationX, event.absoluteX); },
    onFinalize: () => { scheduleOnRN(onStop); },
  });
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: lifted ? dragPosition.value : position.value }, { scale: lifted ? 1.02 : 1 }] }));
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[s.tilePlace, { zIndex: lifted ? 1 : 0 }, style]}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`Balão ${index + 1} de ${count}`}
          accessibilityActions={[{ name: 'activate' }, { name: 'before', label: 'Ler antes' }, { name: 'after', label: 'Ler depois' }]}
          onAccessibilityAction={({ nativeEvent: { actionName } }) => {
            if (actionName === 'activate') onToggle(id);
            else onMove(id, index + (actionName === 'before' ? -1 : 1), true);
          }}
          onPress={() => onToggle(id)}
          style={[s.tile, { backgroundColor: selected || lifted ? colors.accentSoft : colors.inset, borderColor: selected || lifted ? colors.accent : 'transparent' },
            lifted && { backgroundColor: colors.raised }]}>
          <View style={s.thumb}>{picture && <Crop picture={picture} box={box} />}</View>
          <Text style={[s.tileNumber, { color: selected ? colors.accent : colors.text }]}>{index + 1}</Text>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

function Crop({ picture, box }: { picture: Picture; box: Box }) {
  const pageHeight = Math.min(THUMB.width / (box.width * picture.aspectRatio), THUMB.height / box.height);
  const pageWidth = pageHeight * picture.aspectRatio;
  return (
    <View style={[s.crop, { width: box.width * pageWidth, height: box.height * pageHeight }]}>
      <Image accessible={false} source={{ uri: picture.uri }} resizeMode="stretch" resizeMethod="scale" fadeDuration={0}
        style={{ position: 'absolute', left: -box.x * pageWidth, top: -box.y * pageHeight, width: pageWidth, height: pageHeight }} />
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 }, row: { flexDirection: 'row' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 18, paddingRight: 12, paddingVertical: 8, minHeight: 65, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 18, lineHeight: 23, fontWeight: '800', letterSpacing: -0.3 },
  stage: { flex: 1, padding: 14 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  box: { position: 'absolute', borderWidth: 2, borderRadius: 6, borderColor: MARK, backgroundColor: 'rgba(112,8,231,0.06)' },
  boxActive: { backgroundColor: 'rgba(112,8,231,0.38)' },
  drawn: { borderStyle: 'dashed', backgroundColor: 'rgba(112,8,231,0.18)' },
  badge: { position: 'absolute', left: -15, top: -15, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center',
    backgroundColor: MARK, borderWidth: 1, borderColor: '#FFFFFF' },
  badgeText: { color: '#FFFFFF', fontSize: 11, lineHeight: 14, fontWeight: '800' },
  panel: { gap: 10, padding: 14 },
  below: { borderTopWidth: StyleSheet.hairlineWidth, minHeight: 240 }, side: { width: 340, borderLeftWidth: StyleSheet.hairlineWidth, justifyContent: 'center' },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  actions: { flexDirection: 'row', gap: 8 },
  tilePlace: { position: 'absolute', left: 0, top: 0, width: TILE, height: TILE_HEIGHT, paddingRight: 8 },
  tile: { flex: 1, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'space-between', paddingTop: 5, paddingBottom: 3 },
  tileNumber: { fontSize: 14, lineHeight: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },
  thumb: { width: THUMB.width, height: THUMB.height, alignItems: 'center', justifyContent: 'center' },
  crop: { overflow: 'hidden', borderRadius: 4 },
});
