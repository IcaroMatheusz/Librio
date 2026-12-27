import { useRef, type ReactNode } from "react";
import { ImagePlus } from "lucide-react";

import { Button } from "../../ui/controls";

export function ImagePicker({ label, onPick, children, busy }: { label: string; onPick: (file: File) => void; children?: ReactNode; busy?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button icon={ImagePlus} busy={busy} onClick={() => input.current?.click()}>
        {children ?? label}
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label={label}
        tabIndex={-1}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPick(file);
        }}
      />
    </>
  );
}
