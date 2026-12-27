import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

import { Field, IconButton } from "../../ui/controls";

export function PasswordField(props: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Field {...props} type={visible ? "text" : "password"} style={{ paddingRight: "2.75rem" }} />
      <IconButton
        label={visible ? "Ocultar senha" : "Mostrar senha"}
        icon={visible ? EyeOff : Eye}
        className="absolute top-[1.72rem] right-0.5"
        onClick={() => setVisible(!visible)}
      />
    </div>
  );
}
