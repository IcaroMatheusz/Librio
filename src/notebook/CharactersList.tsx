import { useState } from "react";
import { UserPlus } from "lucide-react";
import type { Character } from "@shared/notebook";

import { Button } from "../ui/controls";
import { Avatar, CharacterForm } from "./Forms";
import type { NotebookAccess } from "./useNotebook";

export function CharactersList({ access, since, underlined }: { access: NotebookAccess; since?: string; underlined: boolean }) {
  const [form, setForm] = useState<{ character?: Character }>();
  const { characters } = access.notebook;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose flex-1 basis-60 text-sm leading-relaxed text-mute">
          {underlined
            ? "Os nomes registrados aparecem sublinhados no texto. Clique em um deles para lembrar quem é."
            : "Registre quem é quem para consultar durante a leitura."}
        </p>
        <Button icon={UserPlus} onClick={() => setForm({})}>Novo personagem</Button>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {characters.map((character) => (
          <li key={character.id}>
            <button type="button" onClick={() => setForm({ character })} className="flex h-full w-full items-start gap-3 rounded-lg bg-canvas p-3 text-left hover:bg-hover">
              <Avatar character={character} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{character.name}</span>
                {character.aliases.length > 0 && <span className="block truncate text-xs text-mute">Também: {character.aliases.join(", ")}</span>}
                {character.about && <span className="mt-1 line-clamp-3 block text-[13px] leading-snug whitespace-pre-line text-soft">{character.about}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {form && <CharacterForm character={form.character} since={since} access={access} onClose={() => setForm(undefined)} />}
    </>
  );
}
