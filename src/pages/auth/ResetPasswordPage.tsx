import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { authFeedback, type AuthFeedback } from "@shared/authFeedback";

import art from "../../../mobile/assets/login-novo.webp";
import { AuthLayout } from "../../components/auth/AuthLayout";
import { PasswordField } from "../../components/auth/PasswordField";
import { useAuth } from "../../contexts/useAuth";
import { updatePassword } from "../../services/authService";
import { Button, Notice } from "../../ui/controls";
import { buttonClass } from "../../ui/styles";
import { loginPath } from "./loginPath";

export default function ResetPasswordPage() {
  const { isLoading, isRecovering, finishRecovery } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [feedback, setFeedback] = useState<AuthFeedback>();

  async function save(event: FormEvent) {
    event.preventDefault();
    if (password !== confirmation) {
      setFeedback({ title: "As senhas estão diferentes", detail: "Repita a nova senha no campo de confirmação." });
      return;
    }
    setBusy(true);
    setFeedback(undefined);
    try {
      await updatePassword(password);
      setDone(true);
      finishRecovery();
    } catch (failure) {
      setFeedback(authFeedback("reset", failure));
    } finally {
      setBusy(false);
    }
  }

  if (done || (!isLoading && !isRecovering)) {
    return (
      <AuthLayout art={art} title={done ? "Senha atualizada" : "Este link não vale mais"}>
        <p className="text-sm leading-relaxed text-soft">
          {done ? "Entre com a nova senha neste e nos seus outros aparelhos." : "Ele pode ter expirado ou já ter sido usado. Peça outro em “Esqueci minha senha”."}
        </p>
        <Link to={loginPath} className={`${buttonClass("primary")} mt-6`}>
          Ir para a entrada
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout art={art} title="Crie outra senha">
      {isLoading ? (
        <p role="status" className="text-sm text-mute">Validando o link…</p>
      ) : (
        <form onSubmit={save} className="space-y-4">
          <PasswordField label="Nova senha" hint="Pelo menos 8 caracteres." autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
          <PasswordField label="Repita a nova senha" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
          {feedback && (
            <Notice tone="error">
              <strong className="block">{feedback.title}</strong>
              {feedback.detail}
            </Notice>
          )}
          <Button type="submit" variant="primary" busy={busy} className="min-h-11! w-full">
            Salvar senha
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
