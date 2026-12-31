import { useCallback, useRef, useState } from 'react';
import { Image, Linking, Pressable, Text, View, StyleSheet } from 'react-native';
import { FormScrollView } from '../src/components/FormScrollView';
import { Lucide } from '@react-native-vector-icons/lucide';
import { LoadingIndicator, Skeleton, SkeletonBlock } from '../src/components/Loading';
import { pageTurnLabels } from '../src/lib/pageNavigation';
import { VERSIONS_URL } from '../src/lib/updates';
import { useReaderSettings } from '../src/components/ReaderSettings';
import { router, useFocusEffect } from 'expo-router';
import { Action, Screen, useResponsiveLayout } from '../src/components/atoms';
import { useFeedback } from '../src/components/AppSheet';
import { ShelfAccess } from '../src/components/ShelfAccess';
import { FormField } from '../src/components/AccountForm';
import { themedStyles, useLibraryTheme, type LibraryIcon } from '../src/design/libraryTheme';
import { MainMenu } from '../src/components/MainMenu';
import { SegmentControl } from '../src/components/SegmentControl';
import { changeAvatar, getProfile, saveProfile } from '../src/lib/account';
import { requireSupabase } from '../src/lib/supabase';

export default function ProfileRoute() {
  return <ShelfAccess><ProfilePage /></ShelfAccess>;
}

function ProfilePage() {
  const s = useStyles();
  const { colors, preference, setPreference } = useLibraryTheme();
  const notify = useFeedback();
  const { isLargeTablet: isTablet, contentPadding, maxContentWidth } = useResponsiveLayout(undefined, true);
  const { turn, open: openPreferences } = useReaderSettings();
  const [avatar, setAvatar] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const revision = useRef(0);

  const load = useCallback(async () => {
    const request = ++revision.current;
    setLoadError('');
    try {
      const account = await getProfile();
      if (request !== revision.current) return;
      setUsername(account.profile.username);
      setAvatar(account.avatarUrl);
      setEmail(account.email);
      setLoaded(true);
    } catch {
      if (request === revision.current) setLoadError('Confira a conexão e tente carregar o perfil novamente.');
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { revision.current += 1; };
  }, [load]));

  async function save() {
    setBusy(true);
    try {
      await saveProfile(username, email, password);
      setPassword('');
      notify('Perfil atualizado', 'Se você alterou o e-mail, confirme a mudança pelo link enviado ao novo endereço.');
      await load();
    } catch (error) {
      notify('Não foi possível salvar', error instanceof Error ? error.message : 'Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  async function onAvatar() {
    setBusy(true);
    try {
      await changeAvatar();
      await load();
    } catch (error) {
      notify('Não foi possível alterar a foto', error instanceof Error ? error.message : 'Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    const { error } = await requireSupabase().auth.signOut();
    if (error) notify('Não foi possível sair', error.message);
    else router.replace('/');
  }

  return (
    <Screen>
      <MainMenu current="profile">
        <FormScrollView contentContainerStyle={[s.content, { maxWidth: Math.min(maxContentWidth, isTablet ? 1080 : 680), paddingHorizontal: contentPadding }]}>
          {!loaded ? (
            <View style={s.identity}>
              <SkeletonBlock width={84} height={84} radius={42} />
              <View style={s.identityCopy}><SkeletonBlock width="66%" height={26} /><SkeletonBlock width="48%" height={14} /></View>
            </View>
          ) : <View style={s.identity}>
            <Pressable accessibilityRole="button" accessibilityLabel="Alterar foto de perfil" disabled={busy}
              onPress={() => void onAvatar()} style={({ pressed }) => pressed && s.pressed}>
              <View style={s.avatar}>
                {avatar ? <Image source={{ uri: avatar }} style={s.photo} /> : <Text style={s.initial}>{(username || 'L').slice(0, 1).toUpperCase()}</Text>}
              </View>
              <View style={s.camera}><Lucide name="camera" color={colors.onAccent} size={16} accessible={false} /></View>
            </Pressable>
            <View style={s.identityCopy}>
              <Text accessibilityRole="header" style={s.name} numberOfLines={2}>{username.trim() || 'Seu perfil'}</Text>
              {!!email && <Text numberOfLines={1} style={s.body}>{email}</Text>}
            </View>
          </View>}

          {!!loadError && (
            <View style={[s.card, s.loadingCard]} accessibilityLiveRegion="polite">
              <Text style={s.sectionTitle}>Perfil indisponível</Text>
              <Text style={s.body}>{loadError}</Text>
              <Action title="Tentar novamente" quiet onPress={() => void load()} />
            </View>
          )}
          {/* Settings stay reachable even when the account cannot be loaded. */}
          <View style={[s.sections, isTablet && s.wideSections]}>
            <View style={[s.card, s.settings, isTablet && s.flex]}>
              <View style={s.appearance}>
                <Text style={s.sectionTitle}>Aparência</Text>
                <SegmentControl label="Aparência do aplicativo" stretch value={preference} onChange={setPreference}
                  options={[{ value: 'dark', label: 'Escuro' }, { value: 'light', label: 'Claro' }]} />
              </View>
              <SettingRow icon="book-open" label="Preferências de leitura" detail={'Troca de página: ' + pageTurnLabels[turn]} onPress={openPreferences} />
              <SettingRow icon="hard-drive" label="Armazenamento e sincronização" detail="Espaço usado, cópias e nuvem"
                onPress={() => router.dismissTo({ pathname: '/library', params: { settings: 'storage' } })} />
              <SettingRow icon="external-link" label="Novidades das versões" detail="Abre o site do Librio"
                onPress={() => void Linking.openURL(VERSIONS_URL).catch(() => notify('Página indisponível', 'Confira sua conexão e tente novamente.'))} />
              <SettingRow icon="log-out" label="Sair da conta" danger
                onPress={() => notify('Sair da conta?', 'Você poderá continuar lendo seus arquivos locais.', { label: 'Sair', run: () => void signOut() })} />
            </View>
            {loaded && <View style={[s.card, s.fields, isTablet && s.mainCard]}>
              <Text accessibilityRole="header" style={s.cardTitle}>Dados da conta</Text>
              <FormField label="Nome de exibição" value={username} onChangeText={setUsername} autoComplete="name" />
              <FormField label="E-mail" value={email} onChangeText={setEmail} autoComplete="email"
                keyboardType="email-address" autoCapitalize="none" />
              <FormField label="Nova senha (opcional)" accessibilityLabel="Nova senha" value={password} onChangeText={setPassword} autoComplete="new-password"
                placeholder="Deixe em branco para manter" secureTextEntry />
              <Action style={s.save} title="Salvar alterações" disabled={busy} onPress={() => void save()} />
              {busy && <LoadingIndicator label="Atualizando o perfil…" />}
            </View>}
            {!loaded && !loadError && <View style={[s.card, isTablet && s.mainCard]}><Skeleton>
              <LoadingIndicator label="Carregando perfil…" />
              <SkeletonBlock width="55%" height={19} /><SkeletonBlock height={50} radius={14} /><SkeletonBlock height={50} radius={14} />
            </Skeleton></View>}
          </View>
        </FormScrollView>
      </MainMenu>
    </Screen>
  );
}

function SettingRow({ icon, label, detail, danger, onPress }: { icon: LibraryIcon; label: string; detail?: string; danger?: boolean; onPress: () => void }) {
  const s = useStyles();
  const { colors } = useLibraryTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={detail} onPress={onPress}
    android_ripple={{ color: colors.border }} style={({ pressed }) => [s.setting, pressed && s.pressed]}>
    <Lucide name={icon} color={danger ? colors.danger : colors.accent} size={21} accessible={false} />
    <View style={s.identityCopy}>
      <Text style={[s.sectionTitle, danger && { color: colors.danger }]}>{label}</Text>
      {!!detail && <Text style={s.body}>{detail}</Text>}
    </View>
    {!danger && <Lucide name="chevron-right" color={colors.muted} size={18} accessible={false} />}
  </Pressable>;
}

const useStyles = themedStyles(colors => StyleSheet.create({
  flex: { flex: 1 },
  content: { width: '100%', alignSelf: 'center', paddingTop: 24, paddingBottom: 34, gap: 24 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  identityCopy: { flex: 1, gap: 3 },
  pressed: { opacity: 0.78 },
  avatar: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  initial: { color: colors.accent, fontSize: 36, fontWeight: '900' },
  camera: { position: 'absolute', right: -4, bottom: -2, borderRadius: 17, width: 34, height: 34, borderWidth: 3, borderColor: colors.background,
    backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.text, fontSize: 28, fontWeight: '900', lineHeight: 33, letterSpacing: -0.8 },
  sections: { gap: 16 },
  wideSections: { flexDirection: 'row', alignItems: 'flex-start' },
  mainCard: { flex: 1.2 },
  card: { padding: 18, borderRadius: 16, backgroundColor: colors.surface },
  settings: { padding: 0, overflow: 'hidden' },
  appearance: { padding: 18, gap: 12 },
  setting: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  loadingCard: { gap: 9 },
  cardTitle: { fontSize: 20, lineHeight: 25, fontWeight: '800', letterSpacing: -0.4, color: colors.text },
  sectionTitle: { flexShrink: 1, fontSize: 15, lineHeight: 20, fontWeight: '700', color: colors.text },
  body: { color: colors.secondary, fontSize: 13, lineHeight: 19 },
  fields: { gap: 14 },
  save: { marginTop: 4 },
}));
