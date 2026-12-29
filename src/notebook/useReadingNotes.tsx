import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { BookmarkPlus, Copy, MapPinned, NotebookPen, PanelRight, Pencil, StickyNote, TextSearch, Trash2, UserPlus, UsersRound } from "lucide-react";
import { newLibraryId } from "@shared/organization";
import { markColorLabels, markColors, maxPassageWords, putMark, textSupport, type Character, type TextMark, type TextPlace } from "@shared/notebook";
import { bareWord, createTextTools } from "@shared/textTools";

import { Button, Dialog, IconButton } from "../ui/controls";
import { useToast } from "../ui/toastContext";
import { DefinitionCard } from "./DefinitionCard";
import { Avatar, CharacterForm, NoteForm } from "./Forms";
import { MapsPanel, type MapSources } from "./Maps";
import { loadDockWidth, useDockRoom } from "./dockWidth";
import { MapDock } from "./MapDock";
import { swatches } from "./markColors";
import { NotebookPanel, type NotebookTab } from "./NotebookPanel";
import { Popover, type AnchorRect } from "./Popover";
import { useNotebook } from "./useNotebook";

interface Passage {
  place: TextPlace;
  quote: string;
}
type Card =
  | { kind: "tools"; passage: Passage; rect: AnchorRect; mark?: string }
  | { kind: "definition"; passage: Passage; rect: AnchorRect }
  | { kind: "character"; id: string; rect: AnchorRect };
type Window =
  | { kind: "note"; passage: Passage; note?: string }
  | { kind: "character"; character?: Character; name?: string; since?: string }
  | { kind: "notebook"; tab: NotebookTab }
  | { kind: "maps" };

/** O que muda de um leitor para o outro. */
interface Options {
  work: string;
  format: string;
  /** Elemento que contém as partes do texto, marcadas com `attribute`. */
  root: RefObject<HTMLElement | null>;
  attribute: "data-chapter" | "data-text-page";
  /** No PDF, cada linha é um elemento e não há espaço entre elas. */
  spaced?: boolean;
  /** Muda quando o texto na tela é outro e os grifos precisam ser redesenhados. */
  revision: unknown;
  where: (section: number) => string;
  /** Parte aberta agora, para registrar onde um personagem apareceu. */
  section: number;
  onOpen: (place: TextPlace) => void;
  mapSources: () => MapSources;
}

/** Definir, grifar, anotar, personagens e mapas dentro de um leitor. */
export function useReadingNotes({ work, format, root, attribute, spaced = false, revision, where, section, onOpen, mapSources }: Options) {
  const access = useNotebook(work);
  const { notebook, change, remove } = access;
  const { marks, characters } = notebook;
  const notify = useToast();
  const [tools] = useState(() =>
    createTextTools(function* () {
      for (const element of root.current?.querySelectorAll(`[${attribute}]`) ?? []) yield [Number(element.getAttribute(attribute)), element];
    }, spaced),
  );
  const [card, setCard] = useState<Card>();
  const [open, setOpen] = useState<Window>();
  const swallow = useRef(false);
  const [dockWidth, setDockWidth] = useState(loadDockWidth);
  const [docked, setDocked] = useState(false);
  const [map, setMap] = useState<string>();
  const room = useDockRoom();
  const beside = docked && room;

  useEffect(() => {
    // Depois da pintura: indexar um livro inteiro não atrasa a troca de página.
    const timer = window.setTimeout(() => tools.paint(marks, characters), 30);
    return () => window.clearTimeout(timer);
  }, [characters, marks, revision, tools]);
  useEffect(() => () => tools.clear(), [tools]);

  // A barra aparece quando a seleção para de mudar e o botão do mouse já foi solto.
  useEffect(() => {
    let pressed = false;
    let timer = 0;
    const check = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (pressed || document.querySelector("dialog[open]")) return;
        const found = tools.selection();
        if (found) setCard({ kind: "tools", passage: { place: found.place, quote: found.quote }, rect: found.rect });
      }, 160);
    };
    let onCard = false;
    const down = (event: PointerEvent) => {
      // Um botão da própria barra não a reabre: a seleção continua lá, mas nada mudou nela.
      onCard = event.target instanceof Element && event.target.closest("[data-reader-layer]") !== null;
      pressed = event.button === 0;
      swallow.current = false;
    };
    const up = () => {
      pressed = false;
      if (!onCard && window.getSelection()?.isCollapsed === false) check();
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    document.addEventListener("selectionchange", check);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      document.removeEventListener("selectionchange", check);
    };
  }, [tools]);

  const closeCard = useCallback((outside: boolean) => {
    // Fechar a barra é tudo o que esse clique faz: ele não troca de página.
    if (outside) swallow.current = true;
    else window.getSelection()?.removeAllRanges();
    setCard(undefined);
  }, []);
  const finish = () => closeCard(false);

  /** O clique era das anotações, e não do leitor. */
  function tap(x: number, y: number): boolean {
    if (swallow.current) {
      swallow.current = false;
      return true;
    }
    if (window.getSelection()?.toString()) return true;
    const hit = tools.hit(x, y);
    if (!hit) return false;
    if (hit.kind === "character") setCard({ kind: "character", id: hit.id, rect: hit.rect });
    else {
      const mark = marks.find(({ id }) => id === hit.id);
      if (!mark) return false;
      setCard({ kind: "tools", passage: mark, rect: hit.rect, mark: mark.id });
    }
    return true;
  }

  function keep(passage: Passage, fields: Partial<TextMark>) {
    return change((current) =>
      putMark(current, { id: newLibraryId(), place: passage.place, quote: passage.quote, where: where(passage.place.section), ...fields }),
    );
  }

  const markAt = (passage: Passage) =>
    marks.find(({ place }) => place.section === passage.place.section && place.word === passage.place.word && place.count === passage.place.count);
  const character = card?.kind === "character" ? characters.find(({ id }) => id === card.id) : undefined;

  let popover: ReactNode;
  if (card?.kind === "tools" && card.passage.place.count > maxPassageWords) {
    popover = (
      <Popover anchor={card.rect} above label="Ferramentas do trecho" onClose={closeCard}>
        <p className="px-3.5 py-2.5 text-sm">Este trecho é longo demais. Escolha até {maxPassageWords} palavras.</p>
      </Popover>
    );
  } else if (card?.kind === "tools") {
    const { passage, rect } = card;
    const mark = marks.find(({ id }) => id === card.mark) ?? markAt(passage);
    const act = (run: () => void) => () => {
      finish();
      run();
    };
    popover = (
      <Popover anchor={rect} above label="Ferramentas do trecho" onClose={closeCard}>
        {mark?.note && <p className="max-w-sm border-b border-line px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line">{mark.note}</p>}
        <div className="flex w-max max-w-full flex-wrap items-center gap-0.5 p-1.5">
          <span role="group" aria-label="Grifar" className="mr-1 flex items-center gap-1 px-1">
            {markColors.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Grifar de ${markColorLabels[color].toLowerCase()}`}
                title={markColorLabels[color]}
                aria-pressed={mark?.color === color}
                onClick={act(() => void keep(mark ?? passage, { ...mark, color: mark?.color === color ? undefined : color }))}
                style={{ background: swatches[color] }}
                className={`size-6 rounded-full ring-1 ring-black/20 hover:brightness-110 ${mark?.color === color ? "outline-2 outline-offset-2 outline-accent" : ""}`}
              />
            ))}
          </span>
          <Button variant="quiet" className="px-2.5" icon={TextSearch} onClick={() => setCard({ kind: "definition", passage, rect })}>Definir</Button>
          <Button variant="quiet" className="px-2.5" icon={StickyNote} onClick={act(() => setOpen({ kind: "note", passage: mark ?? passage, note: mark?.note }))}>
            Nota
          </Button>
          <Button
            variant="quiet"
            className="px-2.5"
            icon={BookmarkPlus}
            aria-pressed={!!mark?.sentence}
            onClick={act(() => {
              if (mark) return void keep(mark, { ...mark, sentence: !mark.sentence });
              // De uma ou duas palavras, salva a frase inteira em volta.
              const whole = passage.place.count <= 3 ? tools.sentence(passage) : passage;
              void keep(whole, { sentence: true }).then((done) => done && notify({ text: "Frase salva nas anotações da obra." }));
            })}
          >
            {mark?.sentence ? "Tirar dos salvos" : "Salvar frase"}
          </Button>
          <IconButton
            label="Copiar"
            icon={Copy}
            onClick={act(() => void navigator.clipboard.writeText(passage.quote).then(() => notify({ text: "Copiado." }), () => notify({ text: "Não foi possível copiar.", tone: "error" })))}
          />
          {passage.place.count <= 5 && (
            <IconButton
              label="Registrar como personagem"
              icon={UserPlus}
              onClick={act(() => setOpen({ kind: "character", name: passage.quote.split(" ").map(bareWord).join(" ").trim(), since: where(passage.place.section) }))}
            />
          )}
          {mark && <IconButton label="Remover" icon={Trash2} onClick={act(() => void remove("marks", mark.id, "Trecho removido."))} />}
        </div>
      </Popover>
    );
  } else if (card?.kind === "definition") {
    const { passage, rect } = card;
    popover = (
      <Popover anchor={rect} label="Definição" onClose={closeCard}>
        <DefinitionCard
          text={passage.quote}
          onKeep={(meaning) => {
            finish();
            const mark = markAt(passage);
            void keep(passage, { ...mark, sentence: true, note: mark?.note ?? meaning }).then((done) => done && notify({ text: "Palavra guardada nas anotações da obra." }));
          }}
        />
      </Popover>
    );
  } else if (card && character) {
    popover = (
      <Popover anchor={card.rect} label={character.name} onClose={closeCard}>
        <div className="w-[min(22rem,calc(100vw-2rem))] p-4">
          <div className="flex items-center gap-3">
            <Avatar character={character} className="size-14 text-xl" />
            <div className="min-w-0">
              <h2 className="text-base font-bold break-words">{character.name}</h2>
              <p className="mt-0.5 text-xs text-mute">
                {[character.aliases.length > 0 && `Também: ${character.aliases.join(", ")}`, character.since && `Desde: ${character.since}`].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          {character.about && <p className="mt-3 max-h-48 overflow-y-auto text-sm leading-relaxed whitespace-pre-line text-soft">{character.about}</p>}
          <div className="mt-3 -mb-2 -ml-2 flex gap-1">
            <Button variant="quiet" icon={UsersRound} onClick={() => { finish(); setOpen({ kind: "notebook", tab: "characters" }); }}>Personagens</Button>
            <Button variant="quiet" icon={Pencil} onClick={() => { finish(); setOpen({ kind: "character", character }); }}>Editar</Button>
          </div>
        </div>
      </Popover>
    );
  }

  const close = () => setOpen(undefined);
  const layer = (
    // A roda do mouse sobre um cartão ou diálogo não troca a página por baixo.
    <div className="contents" onWheel={(event) => event.stopPropagation()}>
      {popover}
      {open?.kind === "note" && <NoteForm quote={open.passage.quote} note={open.note} onClose={close} onSave={(note) => keep(open.passage, { ...markAt(open.passage), note })} />}
      {open?.kind === "character" && <CharacterForm character={open.character} name={open.name} since={open.since} access={access} onClose={close} />}
      {open?.kind === "notebook" && (
        <Dialog wide title="Anotações da obra" onClose={close}>
          <NotebookPanel
            access={access}
            format={format}
            initial={open.tab}
            since={where(section)}
            onOpen={(mark) => {
              close();
              onOpen(mark.place);
            }}
          />
        </Dialog>
      )}
      {beside && (
        <MapDock
          width={dockWidth}
          onWidth={setDockWidth}
          onExpand={() => {
            setDocked(false);
            setOpen({ kind: "maps" });
          }}
          onClose={() => setDocked(false)}
        >
          <MapsPanel large access={access} sources={mapSources()} shown={map} onShow={setMap} />
        </MapDock>
      )}
      {open?.kind === "maps" && (
        <Dialog full title="Mapas salvos" onClose={close}>
          <MapsPanel
            large
            access={access}
            sources={mapSources()}
            shown={map}
            onShow={setMap}
            action={
              room && (
                <Button variant="quiet" icon={PanelRight} onClick={() => { close(); setDocked(true); }}>
                  Pôr ao lado do livro
                </Button>
              )
            }
          />
        </Dialog>
      )}
    </div>
  );
  const buttons = (
    <>
      <IconButton label="Anotações e personagens" icon={NotebookPen} onClick={() => setOpen({ kind: "notebook", tab: textSupport(format).selectable ? "marks" : "characters" })} />
      <IconButton label="Mapas salvos" icon={MapPinned} pressed={beside} onClick={() => (room ? setDocked(!docked) : setOpen({ kind: "maps" }))} />
    </>
  );
  /** Largura que os mapas ocupam à direita; o leitor encolhe na mesma medida. */
  return { buttons, layer, tap, dock: beside ? dockWidth : 0 };
}
