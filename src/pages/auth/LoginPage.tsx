import { useState, type FormEvent } from "react";
import { BookOpen } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { authFeedback, invalidEmail, validEmail, type AuthFeedback } from "@shared/authFeedback";

import art from "../../../mobile/assets/login-novo.webp";
import { AuthLayout } from "../../components/auth/AuthLayout";
import { PasswordField } from "../../components/auth/PasswordField";
import { useAuth } from "../../contexts/useAuth";
import { requestPasswordReset } from "../../services/authService";
import { Button, Dialog, Field, Notice } from "../../ui/controls";
import { errorText } from "../../ui/toastContext";

export default function LoginPage() {
  const { signIn, enterAsGuest, initializationError } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [recovering, setRecovering] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await signIn(email.trim().toLowerCase(), password);
      navigate("/library", { replace: true });
    } catch (failure) {
      setError(errorText(failure, "Não foi possível entrar. Tente novamente."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      art={art}
      title="Bem-vindo de volta"
      footer={
        <>
          Ainda não tem uma conta?{" "}
          <Link to="/register" className="rounded font-semibold text-accent-text hover:underline">
            Cadastre-se
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="E-mail" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        <PasswordField label="Senha" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        <button type="button" onClick={() => setRecovering(true)} className="rounded text-sm font-semibold text-accent-text hover:underline">
          Esqueci minha senha
        </button>
        {(error || initializationError) && <Notice tone="error">{error || initializationError}</Notice>}
        <Button type="submit" variant="primary" busy={loading} className="min-h-11! w-full">
          Entrar
        </Button>
        {window.librioDesktop && (
          <div className="pt-1">
            <Button
              icon={BookOpen}
              className="min-h-11! w-full"
              onClick={() => {
                enterAsGuest();
                navigate("/library", { replace: true });
              }}
            >
              Ler sem conta
            </Button>
            <p className="mt-2 text-xs leading-relaxed text-mute">Você lê os arquivos deste computador. Nada vai para a nuvem.</p>
          </div>
        )}
      </form>
      {recovering && <Recovery initial={email} onClose={() => setRecovering(false)} />}
    </AuthLayout>
  );
}

function Recovery({ initial, onClose }: { initial: string; onClose: () => void }) {
  const [email, setEmail] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<AuthFeedback>();

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!validEmail(email)) return setFeedback(invalidEmail);
    setBusy(true);
    setFeedback(undefined);
    try {
      await requestPasswordReset(email.trim().toLowerCase());
      setFeedback({
        title: "Confira seu e-mail",
        detail: "Se houver uma conta com esse endereço, o link para criar outra senha chega em alguns minutos. Veja também o spam.",
        tone: "success",
      });
    } catch (failure) {
      setFeedback(authFeedback("recover", failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="Recuperar o acesso" onClose={onClose}>
      <form noValidate onSubmit={send} className="space-y-4">
        <p className="text-sm leading-relaxed text-soft">Enviamos um link para você criar outra senha.</p>
        <Field label="E-mail da conta" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        {feedback && (
          <Notice tone={feedback.tone ?? "error"}>
            <strong className="block">{feedback.title}</strong>
            {feedback.detail}
          </Notice>
        )}
        <Button type="submit" variant="primary" busy={busy} className="w-full">
          Enviar link
        </Button>
      </form>
    </Dialog>
  );
}
