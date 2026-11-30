import { useCallback, useMemo, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen, useResponsiveLayout } from '../src/components/atoms';
import { LibraryButton, LibraryProgress, libraryType, useLibraryTheme } from '../src/design/libraryTheme';
import { listActivity, localDate, periodLabels, shiftDate, summarizeActivity, type Activity, type Period } from '../src/lib/readingActivity';
import { getShelfUserId } from '../src/lib/supabase';

const daysInWeek = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const dayOfMonth = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
const monthTitle = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const integer = new Intl.NumberFormat('pt-BR');
function elapsed(milliseconds: number) {
  const seconds = Math.round(milliseconds / 1000);
  if (seconds < 60) return seconds + ' s';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes + ' min';
  return Math.floor(minutes / 60) + ' h' + (minutes % 60 ? ' ' + minutes % 60 + ' min' : '');
}

export default function Statistics() {
  const { offline } = useLocalSearchParams<{ offline?: string }>();
  const { colors } = useLibraryTheme();
  const { contentPadding, maxContentWidth } = useResponsiveLayout();
  const [period, setPeriod] = useState<Period>('month30');
  const [data, setData] = useState<Activity[]>();
  const [today, setToday] = useState(new Date());
  const [failed, setFailed] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    setFailed(false);
    void (async () => {
      const account = offline === '1' ? undefined : await getShelfUserId();
      const recorded = await listActivity(account);
      if (active) { setData(recorded); setToday(new Date()); }
    })().catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [offline]));
  const summary = useMemo(() => summarizeActivity(data ?? [], period, today), [data, period, today]);
  const week = Array.from({ length: 7 }, (_, day) => shiftDate(today, day - 6));
  const heatmap = Array.from({ length: 35 }, (_, day) => shiftDate(today, day - 34));
  const maxWeek = Math.max(1, ...week.map((day) => summary.days.get(localDate(day)) ?? 0));
  const metrics = [
    ['Tempo de leitura', elapsed(summary.duration)], ['Média diária', elapsed(summary.average)],
    ['Páginas únicas', integer.format(summary.pages)], ['Releituras de páginas', integer.format(summary.rereads)],
    ['Livros concluídos', integer.format(summary.books)], ['Quadrinhos e mangás concluídos', integer.format(summary.comics)],
    ['Obras iniciadas', integer.format(summary.started)], ['Dias ativos', integer.format(summary.days.size)],
    ['Sequência atual', integer.format(summary.current) + ' dias'], ['Maior sequência', integer.format(summary.longest) + ' dias'],
  ];
  return <Screen>
    <ScrollView contentContainerStyle={[s.page, { paddingHorizontal: contentPadding, maxWidth: maxContentWidth }]}>
      <View style={s.actions}>
        <LibraryButton label="Biblioteca" icon="arrow-left" variant="quiet" onPress={() => router.canGoBack() ? router.back() : router.replace({ pathname: '/library', params: { offline } })} />
      </View>
      <Text accessibilityRole="header" style={[libraryType.title, { color: colors.text }]}>Estatísticas de leitura</Text>
      <View accessibilityRole="tablist" accessibilityLabel="Período de leitura" style={s.actions}>
        {periodLabels.map(({ key, label }) => <LibraryButton key={key} label={label} variant={period === key ? 'secondary' : 'quiet'} onPress={() => setPeriod(key)} />)}
      </View>
      {failed || !data || !summary.duration ? <View style={[s.block, { backgroundColor: colors.surface }]}>
        <Text style={[libraryType.section, { color: colors.text }]}>{failed ? 'Estatísticas indisponíveis' : !data ? 'Carregando…' : 'Sem leituras no período'}</Text>
        <Text style={[libraryType.body, { color: colors.secondary }]}>{failed ? 'Volte à estante e abra esta tela novamente.' : data?.length
          ? 'Escolha outro período para consultar seu histórico.' : 'O tempo e as páginas aparecem aqui à medida que você lê neste aparelho.'}</Text>
      </View> : <>
        <View style={[s.metrics, { borderColor: colors.border }]}>
          {metrics.map(([label, value]) => <View key={label} style={s.metric}>
            <Text style={[libraryType.section, { color: colors.text }]}>{value}</Text>
            <Text style={[libraryType.caption, { color: colors.secondary }]}>{label}</Text>
          </View>)}
        </View>
        <Text style={[libraryType.caption, { color: colors.secondary }]}>Páginas contabilizadas em PDF, CBR e CBZ. EPUB contribui com tempo, posição e conclusão.</Text>
        <Text accessibilityRole="header" style={[libraryType.section, { color: colors.text }]}>Últimos sete dias</Text>
        <View style={[s.chart, { backgroundColor: colors.surface }]}>
          {week.map((day) => {
            const time = summary.days.get(localDate(day)) ?? 0;
            return <View key={localDate(day)} style={s.day} accessible accessibilityLabel={dayOfMonth.format(day) + ', ' + elapsed(time)}>
              <View style={[s.bar, { height: Math.max(3, time / maxWeek * 76), backgroundColor: time ? colors.accent : colors.controlBorder }]} />
              <Text style={[libraryType.caption, { color: colors.secondary }]}>{daysInWeek.format(day).replace('.', '')}</Text>
            </View>;
          })}
        </View>
        <Text accessibilityRole="header" style={[libraryType.section, { color: colors.text }]}>Calendário de atividade</Text>
        <View style={s.calendar}>
          {heatmap.map((day) => {
            const time = summary.days.get(localDate(day)) ?? 0;
            return <View key={localDate(day)} accessible accessibilityLabel={dayOfMonth.format(day) + ', ' + elapsed(time)}
              style={[s.cell, { backgroundColor: time ? colors.accent : colors.controlBorder, opacity: time ? Math.min(1, 0.42 + time / 3_600_000) : 0.42 }]} />;
          })}
        </View>
        <Text accessibilityRole="header" style={[libraryType.section, { color: colors.text }]}>Histórico mensal</Text>
        <View style={s.history}>
          {[...summary.months.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([month, time]) =>
            <View key={month} style={[s.line, { borderColor: colors.border }]}>
              <Text style={[libraryType.body, { color: colors.text }]}>{monthTitle.format(new Date(month + '-02T12:00:00'))}</Text>
              <Text style={[libraryType.label, { color: colors.secondary }]}>{elapsed(time)}</Text>
            </View>)}
        </View>
        <Text accessibilityRole="header" style={[libraryType.section, { color: colors.text }]}>Tempo por formato</Text>
        <View style={s.history}>
          {summary.formats.map(([format, duration]) => <View key={format} style={s.format}>
            <View style={s.line}>
              <Text style={[libraryType.label, { color: colors.text }]}>{format.toUpperCase()}</Text>
              <Text style={[libraryType.caption, { color: colors.secondary }]}>{elapsed(duration)}</Text>
            </View>
            <LibraryProgress value={duration / summary.duration * 100} label={format.toUpperCase() + ' no período'} />
          </View>)}
        </View>
        <Text accessibilityRole="header" style={[libraryType.section, { color: colors.text }]}>Obras mais lidas</Text>
        <View style={s.history}>
          {summary.mostRead.map(({ title, duration, completed }, index) => <View key={index} style={[s.line, { borderColor: colors.border }]}>
            <Text numberOfLines={2} style={[s.grow, libraryType.body, { color: colors.text }]}>{title}{completed ? ' · Concluída' : ''}</Text>
            <Text style={[libraryType.label, { color: colors.secondary }]}>{elapsed(duration)}</Text>
          </View>)}
        </View>
      </>}
    </ScrollView>
  </Screen>;
}

const s = StyleSheet.create({
  page: { alignSelf: 'center', width: '100%', paddingTop: 12, paddingBottom: 42, gap: 17 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  block: { padding: 18, borderRadius: 12, gap: 9 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 15, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1 },
  metric: { minWidth: 118, flexBasis: '30%', flexGrow: 1, gap: 3 },
  chart: { flexDirection: 'row', gap: 4, height: 118, padding: 10, justifyContent: 'space-around', borderRadius: 12 },
  day: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 5 },
  bar: { width: '70%', maxWidth: 34, borderRadius: 4 },
  calendar: { flexDirection: 'row', flexWrap: 'wrap', width: '100%', maxWidth: 350, gap: 5 },
  cell: { width: '12%', maxWidth: 42, aspectRatio: 1.25, borderRadius: 4 },
  history: { gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  grow: { flex: 1 },
  format: { marginBottom: 9 },
});
