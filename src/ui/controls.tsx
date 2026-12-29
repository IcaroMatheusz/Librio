import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, LoaderCircle, X, type LucideIcon } from "lucide-react";

import { Wizard, type WizardMood } from "../components/Wizard";
import { buttonClass, type ButtonVariant, type MenuAnchor } from "./styles";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  icon?: LucideIcon;
  busy?: boolean;
}

export function Button({ variant = "outline", icon: Icon, busy, className = "", children, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || busy}
      aria-busy={busy || undefined}
      className={`${buttonClass(variant)} ${className}`}
    >
      {busy ? (
        <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />
      ) : (
        Icon && <Icon aria-hidden="true" size={16} />
      )}
      {children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  icon: LucideIcon;
  pressed?: boolean;
  hint?: string;
}

export function IconButton({ label, icon: Icon, pressed, hint, className = "", ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={hint ? `${label} (${hint})` : label}
      {...props}
      className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
        pressed ? "bg-tint text-accent-text" : "text-soft hover:bg-hover hover:text-ink"
      } ${className}`}
    >
      <Icon aria-hidden="true" size={18} />
    </button>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className = "",
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; icon?: LucideIcon }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`inline-flex rounded-lg bg-hover p-0.5 ${className}`}>
      {options.map(({ value: option, label: name, icon: Icon }) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className={`inline-flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-semibold whitespace-nowrap transition-colors duration-150 ${
            option === value ? "bg-raised text-ink shadow-sm" : "text-mute hover:text-ink"
          }`}
        >
          {Icon && <Icon aria-hidden="true" size={15} />}
          {name}
        </button>
      ))}
    </div>
  );
}

export function Switch({
  label,
  detail,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-1.5 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-50">
      <span>
        <span className="font-medium text-ink">{label}</span>
        {detail && <span className="mt-0.5 block text-[13px] leading-snug text-mute">{detail}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative h-5.5 w-9.5 shrink-0 rounded-full bg-control/60 transition-colors duration-150 peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:top-0.75 after:left-0.75 after:size-4 after:rounded-full after:bg-white after:transition-transform after:duration-150 peer-checked:after:translate-x-4"
      />
    </label>
  );
}

const fieldClass =
  "w-full rounded-lg border border-control/60 bg-canvas px-3 text-sm text-ink transition-colors placeholder:text-mute hover:border-control focus-visible:border-accent focus-visible:outline-1 focus-visible:outline-offset-0 disabled:opacity-60";

export function Field({
  label,
  hint,
  className = "",
  ...props
}: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-soft">
        {label}
      </label>
      <input id={id} type="text" {...props} aria-describedby={hint ? `${id}-hint` : undefined} className={`${fieldClass} h-10`} />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-mute">
          {hint}
        </p>
      )}
    </div>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-soft">
        {label}
      </label>
      <textarea
        id={id}
        rows={4}
        value={value}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        className={`${fieldClass} resize-y py-2.5 leading-relaxed`}
      />
    </div>
  );
}

export function Select({
  label,
  hideLabel,
  children,
  className = "",
  ...props
}: { label: string; hideLabel?: boolean } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1.5 block text-[13px] font-semibold text-soft"}>
        {label}
      </label>
      <span className="relative block">
        <select id={id} {...props} className={`${fieldClass} h-9.5 appearance-none pr-9 *:bg-surface *:text-ink`}>
          {children}
        </select>
        <ChevronDown aria-hidden="true" size={15} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-mute" />
      </span>
    </div>
  );
}

export function ProgressBar({ value, label, className = "" }: { value: number; label?: string; className?: string }) {
  const percent = Math.max(0, Math.min(100, value));
  return (
    <span
      role={label ? "progressbar" : undefined}
      aria-label={label}
      aria-valuenow={label ? percent : undefined}
      aria-hidden={label ? undefined : true}
      className={`block h-1 overflow-hidden rounded-full bg-track ${className}`}
    >
      <span className="block h-full rounded-full bg-gold" style={{ width: `${percent}%` }} />
    </span>
  );
}

export function Dialog({
  title,
  onClose,
  children,
  footer,
  wide,
  full,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** Ocupa quase toda a janela, para imagens. */
  full?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // O seletor de arquivos também emite "cancel"; só o do diálogo interessa.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      className={`enter mx-auto w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-line bg-surface p-0 text-ink open:flex ${
        full
          ? "mt-[calc(1rem+var(--window-controls))] mb-4 h-[calc(100dvh-2rem-var(--window-controls))] max-h-none max-w-none"
          : `my-auto max-h-[min(88dvh,860px)] ${wide ? "max-w-3xl" : "max-w-md"}`
      }`}
    >
      <header className="flex items-center justify-between gap-4 border-b border-line py-3 pr-3 pl-5">
        <h2 id={titleId} className="min-w-0 truncate text-base font-bold">
          {title}
        </h2>
        <IconButton label="Fechar" icon={X} onClick={onClose} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
      {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</footer>}
    </dialog>,
    document.body,
  );
}

export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  danger?: boolean;
  disabled?: boolean;
  /** Abre um novo grupo visual antes deste item. */
  separated?: boolean;
  onSelect: () => void;
}

/** Menu de ações, tanto do botão "…" quanto do clique direito. */
export function Menu({ anchor, label, items, onClose }: { anchor: MenuAnchor; label: string; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(anchor);

  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const { width, height } = menu.getBoundingClientRect();
    setPosition({
      x: Math.max(8, Math.min(anchor.x, window.innerWidth - width - 8)),
      y: Math.max(8, Math.min(anchor.y, window.innerHeight - height - 8)),
    });
    const previous = document.activeElement;
    menu.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [anchor]);

  useEffect(() => {
    const outside = (event: Event) => {
      if (!(event.target instanceof Node) || !ref.current?.contains(event.target)) onClose();
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("resize", onClose);
    window.addEventListener("wheel", outside, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("wheel", outside);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      style={{ left: position.x, top: position.y }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape" || event.key === "Tab") {
          event.preventDefault();
          onClose();
          return;
        }
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[(index + step + buttons.length) % buttons.length]?.focus();
      }}
      className="enter fixed z-50 max-h-[calc(100dvh-16px)] w-max max-w-[calc(100vw-16px)] min-w-56 overflow-y-auto rounded-xl border border-line bg-raised p-1.5 shadow-lg shadow-black/25"
    >
      {items.map(({ label: name, icon: Icon, danger, disabled, separated, onSelect }) => (
        <div key={name} className={separated ? "mt-1.5 border-t border-line pt-1.5" : undefined}>
          <button
            type="button"
            role="menuitem"
            disabled={disabled}
            onClick={() => {
              onClose();
              onSelect();
            }}
            className={`flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium outline-none disabled:opacity-45 ${
              danger ? "text-danger hover:bg-danger-tint focus-visible:bg-danger-tint" : "text-ink hover:bg-hover focus-visible:bg-hover"
            }`}
          >
            {Icon && <Icon aria-hidden="true" size={16} className={danger ? "" : "text-mute"} />}
            {name}
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}

export function EmptyState({ art, wizard, title, children, actions }: { art?: string; wizard?: WizardMood; title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="mx-auto flex max-w-md flex-col items-center py-14 text-center">
      {art && <img src={art} alt="" className="mb-5 max-h-44 object-contain" />}
      {wizard && <Wizard mood={wizard} className="mb-4 w-36" />}
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-pretty text-mute">{children}</p>
      {actions && <div className="mt-5 flex flex-wrap justify-center gap-2">{actions}</div>}
    </section>
  );
}

export function Notice({ tone = "info", children, action }: { tone?: "info" | "error" | "success"; children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl px-4 py-2.5 text-sm ${
        tone === "error" ? "bg-danger-tint text-danger" : tone === "success" ? "bg-tint text-good" : "bg-tint text-soft"
      }`}
    >
      <span className="min-w-0">{children}</span>
      {action}
    </div>
  );
}
