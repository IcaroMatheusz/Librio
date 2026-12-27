export type ButtonVariant = "primary" | "outline" | "quiet" | "danger";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent hover:brightness-110 active:brightness-95",
  outline: "border border-control/60 text-ink hover:border-control hover:bg-hover",
  quiet: "text-soft hover:bg-hover hover:text-ink",
  danger: "bg-danger-tint text-danger hover:brightness-110",
};

const buttonBase =
  "inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-semibold whitespace-nowrap transition-[background-color,border-color,color,filter] duration-150 disabled:cursor-not-allowed disabled:opacity-45";

export const buttonClass = (variant: ButtonVariant = "outline") => `${buttonBase} ${variants[variant]}`;

export interface MenuAnchor {
  x: number;
  y: number;
}

export const anchorBelow = (element: Element): MenuAnchor => {
  const { left, bottom } = element.getBoundingClientRect();
  return { x: left, y: bottom + 4 };
};
