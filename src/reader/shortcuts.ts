/** Atalhos não interferem em campos de texto, menus e diálogos. */
export function isTyping(event: KeyboardEvent): boolean {
  const target = event.target;
  if (document.querySelector("dialog[open]")) return true;
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest("input:not([type=range]):not([type=checkbox]), textarea, select, [contenteditable=true], [role=menu]"),
  );
}

/** Espaço e Enter já acionam o botão em foco. */
export function activatesControl(event: KeyboardEvent): boolean {
  return (
    (event.key === " " || event.key === "Enter") &&
    event.target instanceof HTMLElement &&
    Boolean(event.target.closest("button, a, [role=switch]"))
  );
}
