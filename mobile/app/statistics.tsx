import { useCallback, useMemo, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen, useResponsiveLayout } from '../src/components/atoms';
import { Wizard } from '../src/components/Wizard';
import { AppSheet } from '../src/components/AppSheet';
import { ShelfAccess } from '../src/components/ShelfAccess';
import { LibraryButton, LibraryProgress, libraryGradients, libraryInk, libraryType, useLibraryTheme } from '../src/design/libraryTheme';
import { listActivity, localDate, periodLabels, shiftDate, summarizeActivity, type Activity, type Period } from '../src/lib/readingActivity';
import { getShelfUserId } from '../src/lib/supabase';

const daysInWeek = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const dayOfMonth = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
const monthTitle = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const integer = new Intl.NumberFormat('pt-BR');
const daysLabel = (count: number) => integer.format(count) + (count === 1 ? ' dia' : ' dias');
function elapsed(milliseconds: number) {
  const seconds = Math.round(milliseconds / 1000);
  if (seconds < 60) return seconds + ' s';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes + ' min';
  return Math.floor(minutes / 60) + ' h' + (minutes % 60 ? ' ' + minutes % 60 + ' min' : '');
}

export default function StatisticsRoute() {
  const { offline } = useLocalSearchParams<{ offline?: string }>();
  return <ShelfAccess guest={offline === '1'}><Statistics /></ShelfAccess>;
}

function Statistics() {
  const { offline } = useLocalSearchParams<{ offline?: string }>();
  const { colors } = useLibraryTheme();
  const { contentPadding, maxContentWidth, isTablet } = useResponsiveLayout();
  const [period, setPeriod] = useState<Period>('month30');
  const [choosingPeriod, setChoosingPeriod] = useState(false);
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
  const recent = useMemo(() => summarizeActivity(data ?? [], 'all', today), [data, today]);
  const periodName = periodLabels.find(({ key }) => key === period)?.label ?? '30 dias';
  const week = Array.from({ length: 7 }, (_, day) => shiftDate(today, day - 6));
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const start = (first.getDay() + 6) % 7;
  const monthDays = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const calendarWeeks = Array.from({ length: Math.ceil((start + monthDays) / 7) }, (_, row) =>
    Array.from({ length: 7 }, (_, col) => row * 7 + col - start + 1));
  const maxWeek = Math.max(1, ...week.map((day) => recent.days.get(localDate(day)) ?? 0));
  const metrics = [
    ['Média diária', elapsed(summary.average)], ['Releituras de páginas', integer.format(summary.rereads)],
    ['Livros concluídos', integer.format(summary.books)], ['Quadrinhos e mangás concluídos', integer.format(summary.comics)],
    ['Obras iniciadas', integer.format(summary.started)],
    ['Sequência atual', daysLabel(summary.current)], ['Maior sequência', daysLabel(summary.longest)],
  ];
  return <Screen>
    <ScrollView contentContainerStyle={[s.page, { paddingHorizontal: contentPadding, maxWidth: maxContentWidth }]}>
      <View style={s.toolbar}>
        <LibraryButton label="Biblioteca" icon="arrow-left" variant="quiet" onPress={() => router.canGoBack() ? router.back() : router.replace({ pathname: '/library', params: { offline } })} />
        <LibraryButton label={periodName} icon="chevron-down" variant="secondary" onPress={() => setChoosingPeriod(true)} />
      </View>
      <Text accessibilityRole="header" style={[libraryType.title, { color: colors.text }]}>Estatísticas de leitura</Text>
      {failed || !data || !summary.duration ? <View style={[s.block, { backgroundColor: colors.surface }]}>
        <Wizard mood={failed ? 'sad' : data?.length ? 'sleeping' : 'reading'} />
        <Text style={[libraryType.section, { color: colors.text }]}>{failed ? 'Estatísticas indisponíveis' : !data ? 'Carregando…'
          : data.length ? 'Sem leituras no período' : 'Sua próxima leitura começa aqui'}</Text>
        <Text style={[libraryType.body, { color: colors.secondary }]}>{failed ? 'Volte à estante e abra esta tela novamente.' : data?.length
          ? 'Escolha outro período para consultar seu histórico.' : 'Abra uma obra para começar. O Librio registra o tempo ativo e as páginas lidas neste aparelho, mesmo offline.'}</Text>
      </View> : <>
        <View style={s.summary}>
          <View style={s.summaryLead}>
            <Text style={[libraryType.caption, { color: libraryInk.yellow }]}>Tempo de leitura</Text>
            <Text style={[libraryType.title, { color: libraryInk.white, fontSize: 40, lineHeight: 48 }]}>{elapsed(summary.duration)}</Text>
          </View>
          <View style={s.summarySide}>
            <Text style={[libraryType.section, { color: libraryInk.white }]}>{integer.format(summary.pages)}</Text>
            <Text style={[libraryType.caption, { color: libraryInk.softOnHero }]}>Páginas únicas</Text>
          </View>
          <View style={s.summarySide}>
            <Text style={[libraryType.section, { color: libraryInk.white }]}>{integer.format(summary.days.size)}</Text>
            <Text style={[libraryType.caption, { color: libraryInk.softOnHero }]}>Dias ativos</Text>
          </View>
        </View>
        <View style={[s.metrics, { borderColor: colors.border }]}>
          {metrics.map(([label, value]) => <View key={label} style={s.metric}>
            <Text style={[libraryType.section, { color: colors.text }]}>{value}</Text>
            <Text style={[libraryType.caption, { color: colors.secondary }]}>{label}</Text>
          </View>)}
        </View>
        <Text style={[libraryType.caption, { color: colors.secondary }]}>Páginas contabilizadas em PDF, CBR e CBZ. EPUB contribui com tempo, posição e conclusão.</Text>
        <View style={[s.visuals, isTablet && s.wide]}>
          <View style={[s.panel, { backgroundColor: colors.surface }]}>
          <Text accessibilityRole="header" style={[libraryType.section, { color: colors.text }]}>Últimos sete dias</Text>
          <View style={s.chart}>
          {week.map((day) => {
            const time = recent.days.get(localDate(day)) ?? 0;
            return <View key={localDate(day)} style={s.day} accessible accessibilityLabel={dayOfMonth.format(day) + ', ' + elapsed(time)}>
              <View style={[s.bar, { height: Math.max(3, time / maxWeek * 76), backgroundColor: time ? colors.accent : colors.controlBorder }]} />
              <Text style={[libraryType.caption, { color: colors.secondary }]}>{daysInWeek.format(day).replace('.', '')}</Text>
            </View>;
          })}
          </View>
          </View>
          <View style={[s.panel, { backgroundColor: colors.surface }]}>
            <Text accessibilityRole="header" style={[libraryType.section, { color: colors.text }]}>Calendário de atividade</Text>
            <Text style={[libraryType.caption, { color: colors.secondary }]}>{monthTitle.format(today)}</Text>
            <View style={s.calendar}>
              <View style={s.calendarRow}>
                {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((label, index) =>
                  <Text key={index} style={[s.weekday, libraryType.caption, { color: colors.muted }]}>{label}</Text>)}
              </View>
              {calendarWeeks.map((row, index) => <View key={index} style={s.calendarRow}>
                {row.map((day) => {
                  if (day < 1 || day > monthDays) return <View key={day} style={s.cell} />;
                  const date = new Date(today.getFullYear(), today.getMonth(), day);
                  const time = recent.days.get(localDate(date)) ?? 0;
                  return <View key={day} accessible accessibilityLabel={dayOfMonth.format(date) + ', ' + elapsed(time)}
                    style={[s.cell, { backgroundColor: time ? colors.accent : colors.inset }]}>
                    <Text style={[libraryType.caption, { color: time ? colors.onAccent : colors.muted }]}>{day}</Text>
                  </View>;
                })}
              </View>)}
            </View>
          </View>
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
    {choosingPeriod && <AppSheet title="Período de leitura" visible onClose={() => setChoosingPeriod(false)}>
      {periodLabels.map(({ key, label }) => <LibraryButton key={key} label={label} variant={period === key ? 'secondary' : 'quiet'}
        onPress={() => { setPeriod(key); setChoosingPeriod(false); }} />)}
    </AppSheet>}
  </Screen>;
}

const s = StyleSheet.create({
  page: { alignSelf: 'center', width: '100%', paddingTop: 12, paddingBottom: 42, gap: 17 },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  block: { padding: 18, borderRadius: 12, gap: 9 },
  summary: { backgroundColor: libraryInk.hero, backgroundImage: libraryGradients.feature, flexDirection: 'row', flexWrap: 'wrap',
    gap: 14, alignItems: 'flex-end', padding: 18, borderRadius: 14 },
  summaryLead: { minWidth: 120, flexGrow: 1 },
  summarySide: { minWidth: 66, flexGrow: 1 },
  visuals: { gap: 12 },
  wide: { flexDirection: 'row', alignItems: 'stretch' },
  panel: { flex: 1, gap: 7, padding: 15, borderRadius: 12, minWidth: 0 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 15, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1 },
  metric: { minWidth: 118, flexBasis: '30%', flexGrow: 1, gap: 3 },
  chart: { flexDirection: 'row', gap: 4, height: 118, padding: 10, justifyContent: 'space-around', borderRadius: 12 },
  day: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 5 },
  bar: { width: '70%', maxWidth: 34, borderRadius: 4 },
  calendar: { maxWidth: 380, gap: 4 },
  calendarRow: { flexDirection: 'row', gap: 4 },
  weekday: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, minHeight: 25, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  history: { gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  grow: { flex: 1 },
  format: { marginBottom: 9 },
});
