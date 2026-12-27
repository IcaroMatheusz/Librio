import type { PropsWithChildren } from 'react';
import { Redirect } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useLibraryTheme } from '../design/libraryTheme';
import { useShelfSession } from '../lib/useShelfSession';
import { LoadingIndicator } from './Loading';
import { Wizard } from './Wizard';

export function ShelfLoading() {
  const { colors } = useLibraryTheme();
  return <View style={[s.loader, { backgroundColor: colors.background }]}>
    <Wizard mood="reading" size={104} />
    <LoadingIndicator label="Preparando o Librio…" />
  </View>;
}

export function ShelfAccess({ guest = false, children }: PropsWithChildren<{ guest?: boolean }>) {
  const session = useShelfSession();
  if (guest) return children;
  if (session.status === 'loading') return <ShelfLoading />;
  if (session.status === 'guest') return <Redirect href="/" />;
  return <View key={session.userId} style={s.content}>{children}</View>;
}

const s = StyleSheet.create({
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  content: { flex: 1 },
});
