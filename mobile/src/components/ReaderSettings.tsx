import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useLibraryTheme } from '../design/libraryTheme';
import { AppearancePreferences } from './AppearancePreferences';
import { AppSheet, useFeedback } from './AppSheet';
import { normalizeLook, type ReaderLook } from '../lib/readerLook';
import { normalizeRsvp, type RsvpSettings } from '../lib/rsvpSettings';
import { pageTurnOf, type PageTurn } from '../lib/pageNavigation';

const preferenceKey = 'librio:page-fade';
const slideKey = 'librio:page-slide';
const flipKey = 'librio:page-flip';
const rsvpKey = 'librio:rsvp-settings';
const lookKey = 'librio:reader-look';
const Preferences = createContext<{
  fade: boolean; slide: boolean; flip: boolean; reducedMotion: boolean;
  /** The one page turn choice; fade, slide and flip are its parts. */
  turn: PageTurn; setTurn: (value: PageTurn, onStorageError?: () => void) => void;
  setFade: (value: boolean, onStorageError?: () => void) => void;
  setSlide: (value: boolean, onStorageError?: () => void) => void; open: () => void;
  rsvp: RsvpSettings; setRsvp: (value: Partial<RsvpSettings>) => void;
  look: ReaderLook; setLook: (value: Partial<ReaderLook>) => void;
}>({
  fade: false, slide: true, flip: false, reducedMotion: false, turn: 'slide', setTurn: () => {}, setFade: () => {}, setSlide: () => {}, open: () => {}, rsvp: normalizeRsvp(), setRsvp: () => {},
  look: normalizeLook(), setLook: () => {},
});

export function useReaderSettings() { return useContext(Preferences); }

export function ReaderSettingsProvider({ children }: PropsWithChildren) {
  const notify = useFeedback();
  const { colors } = useLibraryTheme();
  const [writeError, setWriteError] = useState(false);
  const [open, setOpen] = useState(false);
  const [fade, setFade] = useState(false);
  const [slide, setSlide] = useState(true);
  const [flip, setFlip] = useState(false);
  const [rsvp, setRsvp] = useState(normalizeRsvp());
  const [look, setLook] = useState(normalizeLook());
  const lookChanged = useRef(false);
  const lookWrite = useRef(Promise.resolve());
  const [reducedMotion, setReducedMotion] = useState(useReducedMotion());
  const revisions = useRef(new Map<string, number>());
  const saved = useRef(Promise.resolve());
  const rsvpChanged = useRef(false);
  const rsvpWrite = useRef(Promise.resolve());

  useEffect(() => {
    let active = true;
    void AsyncStorage.multiGet([preferenceKey, slideKey, flipKey]).then((values) => {
      if (!active) return;
      const preferences = new Map(values);
      if (!revisions.current.has(preferenceKey)) setFade(preferences.get(preferenceKey) === 'true');
      if (!revisions.current.has(slideKey)) setSlide(preferences.get(slideKey) !== 'false');
      if (!revisions.current.has(flipKey)) setFlip(preferences.get(flipKey) === 'true');
    }).catch(() => {});
    void AsyncStorage.getItem(rsvpKey).then((value) => {
      if (active && !rsvpChanged.current && value) setRsvp(normalizeRsvp(JSON.parse(value)));
    }).catch(() => {});
    void AsyncStorage.getItem(lookKey).then((value) => {
      if (active && !lookChanged.current && value) setLook(normalizeLook(JSON.parse(value)));
    }).catch(() => {});
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    return () => { active = false; motion.remove(); };
  }, []);

  function storeMotion(key: string, value: boolean, update: (value: boolean) => void, onStorageError?: () => void) {
    const revision = (revisions.current.get(key) ?? 0) + 1;
    revisions.current.set(key, revision);
    setWriteError(false);
    update(value);
    saved.current = saved.current.then(() => AsyncStorage.setItem(key, String(value))).catch(() => {
      if (revisions.current.get(key) !== revision) return;
      if (onStorageError) onStorageError();
      else setWriteError(true);
    });
  }
  const changeFade = (value: boolean, onError?: () => void) => storeMotion(preferenceKey, value, setFade, onError);
  const changeSlide = (value: boolean, onError?: () => void) => storeMotion(slideKey, value, setSlide, onError);
  const changeFlip = (value: boolean, onError?: () => void) => storeMotion(flipKey, value, setFlip, onError);
  function changeTurn(value: PageTurn, onError?: () => void) {
    changeFade(value === 'fade', onError);
    changeSlide(value === 'slide', onError);
    changeFlip(value === 'flip', onError);
  }

  function changeRsvp(value: Partial<RsvpSettings>) {
    rsvpChanged.current = true;
    const next = normalizeRsvp(value);
    setRsvp(next);
    rsvpWrite.current = rsvpWrite.current.then(() => AsyncStorage.setItem(rsvpKey, JSON.stringify(next))).catch(() => {
      notify('Preferência não salva', 'Tente alterar a fonte ou a velocidade novamente.');
    });
  }

  function changeLook(value: Partial<ReaderLook>) {
    lookChanged.current = true;
    const next = normalizeLook({ ...look, ...value });
    setLook(next);
    lookWrite.current = lookWrite.current.then(() => AsyncStorage.setItem(lookKey, JSON.stringify(next))).catch(() => {
      notify('Preferência não salva', 'A mudança vale até você fechar o Librio. Tente escolher novamente.');
    });
  }

  return (
    <Preferences.Provider value={{ fade: fade && !flip, slide: slide && !flip, flip, reducedMotion, turn: pageTurnOf(fade, slide, flip), setTurn: changeTurn,
      setFade: changeFade, setSlide: changeSlide,
      open: () => { setWriteError(false); setOpen(true); }, rsvp, setRsvp: changeRsvp, look, setLook: changeLook }}>
      {children}
      <AppSheet title="Preferências de leitura" visible={open} onClose={() => setOpen(false)}>
        <AppearancePreferences turn={pageTurnOf(fade, slide, flip)} onTurn={changeTurn} reduced={reducedMotion} />
        {writeError && <Text accessibilityLiveRegion="polite" style={{ color: colors.danger }}>Não foi possível salvar a preferência. Tente novamente.</Text>}
      </AppSheet>
    </Preferences.Provider>
  );
}
