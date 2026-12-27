import { useEffect, useRef, useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import type { Editorial } from "@shared/organization";
import {
  catalogFields,
  catalogReference,
  describeCatalogResult,
  searchPublicCatalog,
  selectCatalogFields,
  type CatalogField,
  type CatalogResult,
} from "@shared/publicBibliography";

import { Button, Field } from "../../ui/controls";
import { errorText } from "../../ui/toastContext";
import { Cover } from "../Cover";

/** Consulta pública na Open Library. Só o texto digitado aqui é enviado. */
export function BibliographyPicker({
  current,
  onApply,
  onCancel,
}: {
  current: Editorial;
  onApply: (next: Editorial) => void;
  onCancel: () => void;
}) {
  const [query, setQuery] = useState(current.title ?? "");
  const [results, setResults] = useState<CatalogResult[]>();
  const [picked, setPicked] = useState<CatalogResult>();
  const [selected, setSelected] = useState<ReadonlySet<CatalogField>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const request = useRef<AbortController>(undefined);
  useEffect(() => () => request.current?.abort(), []);

  async function run<T>(work: (signal: AbortSignal) => Promise<T>, done: (value: T) => void) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      const value = await work(controller.signal);
      if (!controller.signal.aborted) done(value);
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorText(failure));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const search = () =>
    run((signal) => searchPublicCatalog(query, signal), (found) => {
      setPicked(undefined);
      setResults(found);
    });
  const pick = (result: CatalogResult) =>
    run((signal) => describeCatalogResult(result, signal), (found) => {
      setPicked(found);
      // Por padrão só completa o que falta; substituir é uma escolha do leitor.
      setSelected(new Set(catalogFields.flatMap(([field]) => (found[field] && !current[field] ? [field] : []))));
    });

  return (
    <section aria-label="Buscar dados da obra" className="space-y-4">
      <div className="flex items-end gap-2">
        <Field
          label="Título na Open Library"
          value={query}
          autoFocus
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            void search();
          }}
          className="flex-1"
        />
        <Button variant="primary" icon={Search} busy={busy && !picked} disabled={query.trim().length < 2} onClick={() => void search()} className="h-10">
          Buscar
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {results?.length === 0 && (
        <p className="text-sm text-mute">Nada encontrado. Tente o título original ou uma parte dele.</p>
      )}
      {picked ? (
        <div className="space-y-1">
          <h3 className="mb-2 text-sm font-bold">Escolha o que trazer</h3>
          {catalogFields.map(([field, label]) =>
            picked[field] ? (
              <label key={field} className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-hover">
                <input
                  type="checkbox"
                  checked={selected.has(field)}
                  onChange={() => {
                    const next = new Set(selected);
                    if (!next.delete(field)) next.add(field);
                    setSelected(next);
                  }}
                  className="mt-1 size-4 accent-accent"
                />
                <span className="min-w-0 text-sm">
                  <span className="font-semibold">{label}</span>
                  {field === "cover" ? (
                    <Cover title={picked.title} source={picked.cover} className="mt-1 w-16" />
                  ) : (
                    <span className="mt-0.5 line-clamp-3 block text-mute">{picked[field]}</span>
                  )}
                </span>
              </label>
            ) : null,
          )}
          {catalogReference(picked.reference) && (
            <a
              href={catalogReference(picked.reference)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-2 pt-2 text-sm font-medium text-accent-text hover:underline"
            >
              Ver na Open Library <ExternalLink aria-hidden="true" size={14} />
            </a>
          )}
        </div>
      ) : (
        <ul className="space-y-1">
          {results?.map((result) => (
            <li key={result.reference}>
              <button
                type="button"
                disabled={busy}
                onClick={() => void pick(result)}
                className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-hover"
              >
                <Cover title={result.title} source={result.cover} className="w-10" />
                <span className="min-w-0 text-sm">
                  <span className="line-clamp-1 font-semibold">{result.title}</span>
                  <span className="line-clamp-1 text-mute">
                    {[result.author, result.year].filter(Boolean).join(" · ") || "Sem autoria informada"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="quiet" onClick={picked ? () => setPicked(undefined) : onCancel}>
          {picked ? "Outros resultados" : "Cancelar busca"}
        </Button>
        {picked && (
          <Button variant="primary" disabled={selected.size === 0} onClick={() => onApply(selectCatalogFields(current, picked, selected))}>
            Usar selecionados
          </Button>
        )}
      </div>
    </section>
  );
}
