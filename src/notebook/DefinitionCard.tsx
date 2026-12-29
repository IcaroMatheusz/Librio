import { useEffect, useState } from "react";
import { BookmarkPlus, ExternalLink, Languages } from "lucide-react";
import { defineWord, dictionaryTerm, translateLink, type Definition } from "@shared/dictionary";

import { Button } from "../ui/controls";
import { buttonClass } from "../ui/styles";
import { errorText } from "../ui/toastContext";

type Result = { term: string; value?: Definition; error?: string };

/** Significado no Wikcionário e atalho para o Google Tradutor. Só o texto escolhido sai do computador. */
export function DefinitionCard({ text, onKeep }: { text: string; onKeep?: (meaning: string | undefined) => void }) {
  const [followed, setFollowed] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result>();
  const [all, setAll] = useState(false);
  const term = followed ?? dictionaryTerm(text);
  const current = result?.term === term ? result : undefined;
  const value = current?.value;

  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    defineWord(term, controller.signal).then(
      (found) => !controller.signal.aborted && setResult({ term, value: found }),
      (error: unknown) => !controller.signal.aborted && setResult({ term, error: errorText(error) }),
    );
    return () => controller.abort();
  }, [attempt, term]);

  const limit = all ? Number.POSITIVE_INFINITY : 3;
  const portuguese = value?.languages.some(({ name }) => name === "Português");
  // Uma palavra portuguesa que também existe em outra língua mostra só o português até pedirem mais.
  const languages = value?.languages.filter(({ name }) => all || !portuguese || name === "Português");
  const more = value && languages && (all || languages.length < value.languages.length || languages.some(({ meanings }) => meanings.some(({ senses }) => senses.length > 3)));
  return (
    <div className="w-[min(24rem,calc(100vw-2rem))]">
      <div className="max-h-[min(22rem,50dvh)] overflow-y-auto px-4 pt-3.5 pb-3">
        <h2 className="line-clamp-3 text-base font-bold break-words">{value?.word ?? term ?? text}</h2>
        {!term && <p className="mt-2 text-sm text-soft">O dicionário procura palavras e expressões curtas. Para um trecho maior, use a tradução.</p>}
        {term && !current && <p role="status" className="mt-2 text-sm text-mute">Procurando no Wikcionário…</p>}
        {current?.error && (
          <div role="alert" className="mt-2 text-sm text-danger">
            {current.error}
            <button type="button" className="mt-1 block rounded font-semibold underline" onClick={() => { setResult(undefined); setAttempt((count) => count + 1); }}>
              Tentar de novo
            </button>
          </div>
        )}
        {current && !current.error && !value && <p className="mt-2 text-sm text-soft">O Wikcionário não tem “{term}”. Você ainda pode abrir a tradução.</p>}
        {languages?.map(({ name, meanings }) => (
          <section key={name} className="mt-2.5">
            {name !== "Português" && <h3 className="text-xs font-bold text-accent-text">{name}</h3>}
            {meanings.map(({ kind, detail, senses }, index) => (
              <div key={index} className="mt-1.5">
                <p className="text-xs text-mute">{[kind, detail].filter(Boolean).join(" · ")}</p>
                <ol className="mt-1 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-soft">
                  {senses.slice(0, limit).map((sense, position) => (
                    <li key={position}>
                      {sense.text}
                      {all && sense.example && <span className="mt-0.5 block text-[13px] text-mute italic">{sense.example}</span>}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </section>
        ))}
        {value?.base && (
          <button type="button" className="mt-2 rounded text-sm font-semibold text-accent-text hover:underline" onClick={() => setFollowed(value.base)}>
            Ver “{value.base}”
          </button>
        )}
        {more && (
          <button type="button" className="mt-2 block rounded text-sm font-semibold text-accent-text hover:underline" onClick={() => setAll(!all)}>
            {all ? "Mostrar menos" : "Todos os significados"}
          </button>
        )}
        {value && value.translations.length > 0 && (
          <dl className="mt-3 space-y-1 border-t border-line pt-2.5 text-sm">
            {value.translations.map(({ language, words }) => (
              <div key={language} className="flex gap-2">
                <dt className="w-16 shrink-0 text-mute">{language}</dt>
                <dd className="font-medium">{words.join(", ")}</dd>
              </div>
            ))}
          </dl>
        )}
        {value && (
          <a href={value.page} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 rounded text-xs text-mute hover:underline">
            Wikcionário, CC BY-SA <ExternalLink aria-hidden="true" size={12} />
          </a>
        )}
      </div>
      <div className="flex flex-wrap gap-1 border-t border-line p-1.5">
        <a href={translateLink(followed ?? term ?? text, portuguese)} target="_blank" rel="noreferrer" className={buttonClass("quiet")}>
          <Languages aria-hidden="true" size={16} />
          Abrir no Google Tradutor
        </a>
        {onKeep && term && (
          <Button variant="quiet" icon={BookmarkPlus} onClick={() => onKeep(value?.languages[0].meanings[0].senses[0].text)}>
            Guardar palavra
          </Button>
        )}
      </div>
    </div>
  );
}
