import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { Check, Combine, GripVertical, RotateCcw, Trash2, Undo2 } from "lucide-react";

import { Button, IconButton, Segmented } from "../../ui/controls";
import type { PageSource } from "../pageSource";
import type { ReaderChrome } from "../useReaderChrome";
import type { Balloon, Box } from "./types";

interface Item {
  id: string;
  box: Box;
}

interface BalloonEditorProps {
  source: PageSource;
  /** Páginas à vista no leitor. */
  sheet: readonly number[];
  initialPage: number;
  rtl: boolean;
  chrome: ReaderChrome;
  balloonsOf: (index: number) => readonly Balloon[] | undefined;
  failed: boolean;
  isCorrected: (index: number) => boolean;
  onSave: (index: number, boxes: readonly Box[] | undefined) => void;
  onClose: () => void;
}

const ROW = 76;
const MIN_DRAWN = 0.015;

const union = (boxes: readonly Box[]): Box => {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  };
};

const distance = (a: Box, b: Box) =>
  Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2);

/** Tela para acertar a ordem, remover, juntar e marcar balões de uma página. */
export function BalloonEditor({
  source,
  sheet,
  initialPage,
  rtl,
  chrome,
  balloonsOf,
  failed,
  isCorrected,
  onSave,
  onClose,
}: BalloonEditorProps) {
  const [page, setPage] = useState(initialPage);
  const [draft, setDraft] = useState<readonly Item[]>();
  const [history, setHistory] = useState<readonly (readonly Item[])[]>([]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [picture, setPicture] = useState<{ page: number; bitmap: ImageBitmap }>();
  const [unreadable, setUnreadable] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const created = useRef(0);
  const titleId = useId();

  const found = balloonsOf(page) ?? (failed ? [] : undefined);
  const items = draft ?? found?.map(({ box }, index) => ({ id: `${page}-${index}`, box }));
  const bitmap = picture?.page === page ? picture.bitmap : undefined;

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);

  // A barra do leitor fica à vista, para os botões da janela combinarem com esta tela.
  const { hold } = chrome;
  useEffect(() => {
    hold(true);
    return () => hold(false);
  }, [hold]);

  useEffect(() => {
    let active = true;
    let loaded: ImageBitmap | undefined;
    source.bitmap(page).then(
      (next) => {
        if (!active) return next.close();
        loaded = next;
        setPicture({ page, bitmap: next });
      },
      () => active && setUnreadable(true),
    );
    return () => {
      active = false;
      setUnreadable(false);
      setPicture(undefined);
      loaded?.close();
    };
  }, [page, source]);

  function change(next: readonly Item[], selection: Iterable<string> = []) {
    if (items) setHistory([...history, items]);
    setDraft(next);
    setSelected(new Set(selection));
  }
  function commit() {
    if (draft && history.length > 0) onSave(page, draft.map(({ box }) => box));
  }
  function reset() {
    setDraft(undefined);
    setHistory([]);
    setSelected(new Set());
  }
  function finish() {
    commit();
    onClose();
  }
  function undo() {
    const last = history.at(-1);
    if (!last) return;
    setDraft(last);
    setHistory(history.slice(0, -1));
    setSelected(new Set());
  }
  function toggle(id: string) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  }
  function remove(ids: ReadonlySet<string>) {
    if (items && ids.size > 0) change(items.filter(({ id }) => !ids.has(id)));
  }
  function join() {
    if (!items || selected.size < 2) return;
    const parts = items.filter(({ id }) => selected.has(id));
    const joined = { id: `novo-${++created.current}`, box: union(parts.map(({ box }) => box)) };
    change(
      items.flatMap((item) => (item === parts[0] ? [joined] : selected.has(item.id) ? [] : [item])),
      [joined.id],
    );
  }
  function add(box: Box) {
    if (!items) return;
    // Entra logo depois do balão mais próximo, que costuma ser o vizinho na leitura.
    const nearest = items.reduce(
      (best, item, index) => (best < 0 || distance(item.box, box) < distance(items[best].box, box) ? index : best),
      -1,
    );
    const item = { id: `novo-${++created.current}`, box };
    change([...items.slice(0, nearest + 1), item, ...items.slice(nearest + 1)], [item.id]);
  }
  function moveTo(id: string, target: number, first: boolean) {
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

  function onKeyDown(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") undo();
    else if (event.key === "Delete" || event.key === "Backspace") remove(selected);
    else return;
    event.preventDefault();
  }

  const edited = history.length > 0;
  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        finish();
      }}
      onKeyDown={onKeyDown}
      className="m-0 h-dvh max-h-none w-dvw max-w-none flex-col overflow-hidden bg-canvas p-0 text-ink open:flex"
    >
      <header className="flex min-h-13 flex-wrap items-center gap-2 border-b border-line bg-desk py-1.5 pr-3 pl-5 in-data-desktop:pr-[148px]">
        <h1 id={titleId} className="mr-2 text-sm font-bold">
          Corrigir balões
        </h1>
        {sheet.length > 1 ? (
          <Segmented
            label="Página"
            value={String(page)}
            options={sheet.map((index) => ({ value: String(index), label: `Página ${index + 1}` }))}
            onChange={(value) => {
              if (Number(value) === page) return;
              commit();
              reset();
              setPage(Number(value));
            }}
          />
        ) : (
          <span className="text-sm text-mute">Página {page + 1}</span>
        )}
        <span className="flex-1" />
        <IconButton label="Desfazer" hint="Ctrl + Z" icon={Undo2} disabled={!edited} onClick={undo} />
        <Button
          variant="quiet"
          icon={RotateCcw}
          disabled={!edited && !isCorrected(page)}
          onClick={() => {
            reset();
            if (isCorrected(page)) onSave(page, undefined);
          }}
        >
          Voltar ao automático
        </Button>
        <Button variant="primary" icon={Check} onClick={finish}>
          Concluir
        </Button>
      </header>
      <div className="flex min-h-0 flex-1">
        <PageStage
          source={source}
          page={page}
          bitmap={bitmap}
          unreadable={unreadable}
          items={items}
          selected={selected}
          onToggle={toggle}
          onClear={() => setSelected(new Set())}
          onDraw={add}
        />
        <aside aria-label="Ordem de leitura" className="flex w-80 shrink-0 flex-col border-l border-line bg-surface">
          <div className="border-b border-line px-4 py-3">
            <h2 className="text-sm font-bold">Ordem de leitura</h2>
            <p className="mt-1 text-xs leading-snug text-mute">
              Arraste para mudar a ordem. Clique em dois ou mais para juntar. Para marcar um balão que faltou, desenhe em
              volta dele na página.
            </p>
          </div>
          {!items ? (
            <p role="status" className="p-4 text-sm text-mute">Procurando os balões…</p>
          ) : items.length === 0 ? (
            <p className="p-4 text-sm text-mute">Nenhum balão nesta página. Ao ler, ela será mostrada inteira.</p>
          ) : (
            <OrderList items={items} bitmap={bitmap} selected={selected} onToggle={toggle} onMove={moveTo} onRemove={(id) => remove(new Set([id]))} />
          )}
          {selected.size > 0 ? (
            <div className="flex gap-2 border-t border-line p-3">
              <Button icon={Combine} disabled={selected.size < 2} onClick={join} className="flex-1">
                {selected.size < 2 ? "Juntar" : `Juntar ${selected.size}`}
              </Button>
              <Button icon={Trash2} onClick={() => remove(selected)} className="flex-1">
                Remover
              </Button>
            </div>
          ) : (
            <p className="border-t border-line px-4 py-3 text-xs text-mute">
              Leitura {rtl ? "da direita para a esquerda" : "da esquerda para a direita"}. As mudanças ficam salvas nesta obra.
            </p>
          )}
        </aside>
      </div>
    </dialog>,
    document.body,
  );
}

function PageStage({
  source,
  page,
  bitmap,
  unreadable,
  items,
  selected,
  onToggle,
  onClear,
  onDraw,
}: {
  source: PageSource;
  page: number;
  bitmap: ImageBitmap | undefined;
  unreadable: boolean;
  items: readonly Item[] | undefined;
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onClear: () => void;
  onDraw: (box: Box) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ x: number; y: number }>(undefined);
  const [drawing, setDrawing] = useState<Box>();
  const { width, height } = source.sizes[page];
  const ratio = width / height;

  useEffect(() => {
    const element = canvas.current;
    if (!element || !bitmap) return;
    element.width = bitmap.width;
    element.height = bitmap.height;
    element.getContext("2d")!.drawImage(bitmap, 0, 0);
  }, [bitmap]);

  const at = (event: PointerEvent<HTMLElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const limit = (value: number) => Math.min(1, Math.max(0, value));
    return { x: limit((event.clientX - bounds.left) / bounds.width), y: limit((event.clientY - bounds.top) / bounds.height) };
  };
  function cancel() {
    start.current = undefined;
    setDrawing(undefined);
  }

  return (
    <div className="grid min-w-0 flex-1 place-items-center overflow-hidden p-5 select-none">
      <div className="@container-size grid size-full place-items-center">
        <div
          onPointerDown={(event) => {
            if (event.button !== 0 || !items || (event.target as HTMLElement).closest("button")) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            start.current = at(event);
          }}
          onPointerMove={(event) => {
            if (!start.current) return;
            const point = at(event);
            setDrawing({
              x: Math.min(start.current.x, point.x),
              y: Math.min(start.current.y, point.y),
              width: Math.abs(point.x - start.current.x),
              height: Math.abs(point.y - start.current.y),
            });
          }}
          onPointerUp={() => {
            if (!start.current) return;
            if (drawing && drawing.width > MIN_DRAWN && drawing.height > MIN_DRAWN / 2) onDraw(drawing);
            else onClear();
            cancel();
          }}
          onPointerCancel={cancel}
          style={{ width: `min(100cqw, ${100 * ratio}cqh)`, aspectRatio: ratio }}
          className="relative cursor-crosshair touch-none bg-hover"
        >
          {unreadable ? (
            <p role="alert" className="grid size-full place-items-center p-6 text-center text-sm text-mute">
              Não foi possível mostrar esta página.
            </p>
          ) : (
            <canvas ref={canvas} role="img" aria-label={`Página ${page + 1}`} className="block size-full" />
          )}
          {items?.map(({ id, box }, index) => {
            const active = selected.has(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                aria-label={`Balão ${index + 1}`}
                onClick={() => onToggle(id)}
                style={place(box)}
                className={`absolute cursor-pointer rounded-md border-2 border-[#7008e7] ring-1 ring-white ${
                  active ? "bg-[#7008e7]/35" : "bg-[#7008e7]/5 hover:bg-[#7008e7]/20"
                }`}
              >
                <span className="absolute -top-2.5 -left-2.5 grid h-5.5 min-w-5.5 place-items-center rounded-full bg-[#7008e7] px-1 text-xs font-bold text-white tabular-nums ring-1 ring-white">
                  {index + 1}
                </span>
              </button>
            );
          })}
          {drawing && (
            <div style={place(drawing)} className="pointer-events-none absolute rounded-md border-2 border-dashed border-[#7008e7] bg-[#7008e7]/15 ring-1 ring-white" />
          )}
        </div>
      </div>
    </div>
  );
}

const place = ({ x, y, width, height }: Box) => ({
  left: `${x * 100}%`,
  top: `${y * 100}%`,
  width: `${width * 100}%`,
  height: `${height * 100}%`,
});

function OrderList({
  items,
  bitmap,
  selected,
  onToggle,
  onMove,
  onRemove,
}: {
  items: readonly Item[];
  bitmap: ImageBitmap | undefined;
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onMove: (id: string, target: number, first: boolean) => boolean;
  onRemove: (id: string) => void;
}) {
  const list = useRef<HTMLOListElement>(null);
  const drag = useRef<{ id: string; startY: number; y: number; moved: boolean; saved: boolean }>(undefined);
  const [dragging, setDragging] = useState<string>();
  const move = useRef(onMove);
  useEffect(() => {
    move.current = onMove;
  }, [onMove]);

  const follow = useCallback(() => {
    const element = list.current;
    const state = drag.current;
    if (!element || !state?.moved) return;
    const offset = state.y - element.getBoundingClientRect().top + element.scrollTop;
    if (move.current(state.id, Math.floor(offset / ROW), !state.saved)) state.saved = true;
  }, []);

  // Perto das pontas, a lista rola sozinha enquanto o balão é arrastado.
  useEffect(() => {
    if (!dragging) return;
    const timer = window.setInterval(() => {
      const element = list.current;
      const state = drag.current;
      if (!element || !state) return;
      const { top, bottom } = element.getBoundingClientRect();
      const speed = state.y < top + 40 ? -10 : state.y > bottom - 40 ? 10 : 0;
      if (!speed) return;
      element.scrollTop += speed;
      follow();
    }, 16);
    return () => window.clearInterval(timer);
  }, [dragging, follow]);

  // Os eventos vêm da janela: a linha arrastada muda de lugar e perderia o ponteiro.
  const release = useRef<() => void>(undefined);
  useEffect(() => () => release.current?.(), []);
  function start(id: string, startY: number) {
    release.current?.();
    drag.current = { id, startY, y: startY, moved: false, saved: false };
    const onMovePointer = (event: globalThis.PointerEvent) => {
      const state = drag.current;
      if (!state) return;
      state.y = event.clientY;
      if (!state.moved && Math.abs(event.clientY - state.startY) > 5) {
        state.moved = true;
        setDragging(id);
      }
      follow();
    };
    const stop = () => {
      release.current?.();
      setDragging(undefined);
      // O clique que vem depois de arrastar não seleciona o balão.
      window.setTimeout(() => (drag.current = undefined));
    };
    window.addEventListener("pointermove", onMovePointer);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    release.current = () => {
      window.removeEventListener("pointermove", onMovePointer);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }

  return (
    <ol ref={list} className="relative min-h-0 flex-1 overflow-y-auto select-none">
      {items.map(({ id, box }, index) => (
        <li
          key={id}
          style={{ height: ROW }}
          className={`group relative flex items-center border-b border-line pr-2 ${
            dragging === id ? "z-10 bg-raised shadow-lg shadow-black/30" : selected.has(id) ? "bg-tint" : "hover:bg-hover"
          }`}
        >
          <button
            type="button"
            aria-pressed={selected.has(id)}
            aria-label={`Balão ${index + 1} de ${items.length}`}
            aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
            title="Arraste para mudar a ordem (Alt + ↑ ou ↓)"
            onPointerDown={(event) => {
              if (event.button === 0) start(id, event.clientY);
            }}
            onClick={() => !drag.current?.moved && onToggle(id)}
            onKeyDown={(event) => {
              if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
              event.preventDefault();
              onMove(id, index + (event.key === "ArrowUp" ? -1 : 1), true);
            }}
            className={`flex h-full min-w-0 flex-1 touch-none items-center gap-3 pl-2 ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
          >
            <GripVertical aria-hidden="true" size={16} className="shrink-0 text-mute" />
            <span className="w-6 shrink-0 text-center text-sm font-bold text-accent-text tabular-nums">{index + 1}</span>
            <BalloonThumb bitmap={bitmap} box={box} />
          </button>
          <IconButton label={`Remover o balão ${index + 1}`} icon={Trash2} onClick={() => onRemove(id)} />
        </li>
      ))}
    </ol>
  );
}

const THUMB = { width: 168, height: 60 };

function BalloonThumb({ bitmap, box }: { bitmap: ImageBitmap | undefined; box: Box }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !bitmap) return;
    const width = Math.max(1, box.width * bitmap.width);
    const height = Math.max(1, box.height * bitmap.height);
    const scale = Math.min(THUMB.width / width, THUMB.height / height);
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * scale * density));
    canvas.height = Math.max(1, Math.round(height * scale * density));
    canvas.style.width = `${width * scale}px`;
    canvas.style.height = `${height * scale}px`;
    const context = canvas.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, box.x * bitmap.width, box.y * bitmap.height, width, height, 0, 0, canvas.width, canvas.height);
  }, [bitmap, box]);
  return (
    <span className="grid min-w-0 flex-1 place-items-center">
      <canvas ref={ref} aria-hidden="true" className="rounded" />
    </span>
  );
}
