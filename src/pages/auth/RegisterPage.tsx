import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import naruto from "../../../mobile/assets/cadastro-novo.webp";
import bakuman from "../../assets/site/bakuman.webp";
import { AuthLayout } from "../../components/auth/AuthLayout";
import { PasswordField } from "../../components/auth/PasswordField";
import { useAuth } from "../../contexts/useAuth";
import { Button, Field, Notice } from "../../ui/controls";
import { errorText } from "../../ui/toastContext";
import { loginPath } from "./loginPath";

// Site e desktop têm artes próprias.
const artwork = window.librioDesktop ? { art: naruto } : { art: bakuman, artPosition: "40% center" };

export default function RegisterPage() {
  const { signUp, initializationError } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [awaitingEmail, setAwaitingEmail] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await signUp(username.trim(), email.trim().toLowerCase(), password);
      if (result.requiresEmailConfirmation) setAwaitingEmail(true);
      else navigate("/library", { replace: true });
    } catch (failure) {
      setError(errorText(failure, "Não foi possível criar sua conta. Tente novamente."));
    } finally {
      setLoading(false);
    }
  }

  const footer = (
    <>
      Já tem uma conta?{" "}
      <Link to={loginPath} className="rounded font-semibold text-accent-text hover:underline">
        Entre aqui
      </Link>
    </>
  );

  if (awaitingEmail) {
    return (
      <AuthLayout {...artwork} title="Confirme seu e-mail" footer={footer}>
        <Notice tone="success">Sua conta foi criada. Abra o link que enviamos para {email.trim()} e depois entre com sua senha.</Notice>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout {...artwork} title="Crie sua conta" intro="Sua estante e a página em que você parou, no computador e no celular." footer={footer}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Nome de usuário" autoComplete="nickname" minLength={3} maxLength={40} required value={username} onChange={(event) => setUsername(event.target.value)} />
        <Field label="E-mail" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        <PasswordField label="Senha" hint="Pelo menos 8 caracteres." autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
        {(error || initializationError) && <Notice tone="error">{error || initializationError}</Notice>}
        <Button type="submit" variant="primary" busy={loading} className="min-h-11! w-full">
          Criar conta
        </Button>
      </form>
    </AuthLayout>
  );
}
