import { useState } from "react";
import { Trash2 } from "lucide-react";
import { newLibraryId } from "@shared/organization";
import { putCharacter, splitAliases, type Character } from "@shared/notebook";

import { ImagePicker } from "../components/shelf/ImagePicker";
import { saveArt, useArt } from "../shelf/art";
import { Button, Dialog, Field, TextArea } from "../ui/controls";
import { errorText } from "../ui/toastContext";
import type { NotebookAccess } from "./useNotebook";

export function NoteForm({ quote, note, onSave, onClose }: { quote: string; note?: string; onSave: (note: string) => Promise<boolean>; onClose: () => void }) {
  const [text, setText] = useState(note ?? "");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title="Nota"
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>Cancelar</Button>
          <Button
            variant="primary"
            busy={busy}
            disabled={!text.trim() && !note}
            onClick={() => {
              setBusy(true);
              void onSave(text).then((done) => (done ? onClose() : setBusy(false)));
            }}
          >
            Salvar
          </Button>
        </>
      }
    >
      <blockquote className="mb-4 line-clamp-5 text-sm leading-relaxed text-soft italic">{quote}</blockquote>
      <TextArea label="O que este trecho significa para você" value={text} maxLength={4000} onChange={setText} />
    </Dialog>
  );
}

export function Avatar({ character, className = "size-11 text-lg" }: { character: Pick<Character, "name" | "avatar">; className?: string }) {
  const url = useArt(character.avatar);
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-tint font-bold text-accent-text ${className}`}>
      {url ? <img src={url} alt="" className="size-full object-cover" /> : [...character.name.trim()][0]?.toLocaleUpperCase("pt-BR")}
    </span>
  );
}

/** Cria ou edita um personagem. `since` é o ponto da leitura em que ele foi registrado. */
export function CharacterForm({
  character,
  name = "",
  since,
  access,
  onClose,
}: {
  character?: Character;
  name?: string;
  since?: string;
  access: NotebookAccess;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState({
    name: character?.name ?? name,
    aliases: character?.aliases.join(", ") ?? "",
    about: character?.about ?? "",
    avatar: character?.avatar,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const set = (change: Partial<typeof draft>) => setDraft((current) => ({ ...current, ...change }));

  async function pick(file: File) {
    setBusy(true);
    setError(undefined);
    try {
      set({ avatar: await saveArt(file, 512) });
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    const done = await access.change((notebook) =>
      putCharacter(notebook, {
        id: character?.id ?? newLibraryId(),
        name: draft.name,
        aliases: splitAliases(draft.aliases),
        about: draft.about,
        avatar: draft.avatar,
        since: character ? character.since : since,
      }),
    );
    if (done) onClose();
    else setBusy(false);
  }

  return (
    <Dialog
      title={character ? "Editar personagem" : "Novo personagem"}
      onClose={onClose}
      footer={
        <>
          {character && (
            <Button
              variant="danger"
              icon={Trash2}
              className="mr-auto"
              onClick={() => {
                onClose();
                void access.remove("characters", character.id, `${character.name} foi removido.`);
              }}
            >
              Remover
            </Button>
          )}
          <Button variant="quiet" onClick={onClose}>Cancelar</Button>
          <Button variant="primary" busy={busy} disabled={!draft.name.trim()} onClick={() => void save()}>Salvar</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Avatar character={draft} className="size-16 text-2xl" />
          <ImagePicker label={draft.avatar ? "Trocar avatar" : "Adicionar avatar"} busy={busy} onPick={(file) => void pick(file)} />
          {draft.avatar && <Button variant="quiet" onClick={() => set({ avatar: undefined })}>Tirar</Button>}
        </div>
        <Field label="Nome" value={draft.name} maxLength={80} onChange={(event) => set({ name: event.target.value })} />
        <Field
          label="Outros nomes"
          hint="Separados por vírgula. Também são reconhecidos no texto."
          value={draft.aliases}
          maxLength={300}
          onChange={(event) => set({ aliases: event.target.value })}
        />
        <TextArea label="Quem é" value={draft.about} maxLength={2000} onChange={(about) => set({ about })} />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </Dialog>
  );
}
