import { useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";

import { getSupabaseClient } from "../lib/supabase";
import {
  ensureAccountRecords,
  signInWithEmail,
  signOutFromSupabase,
  signUpWithEmail,
  type SignUpResult,
} from "../services/authService";
import { AuthContext } from "./authContextDefinition";

const ACCOUNT_KEY = "librio:last-account";
const GUEST_KEY = "librio:guest";

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Não foi possível inicializar a autenticação.";
}

function isConnectionError(error: unknown): boolean {
  if (!navigator.onLine) return true;
  const { name, status, message } = (error ?? {}) as {
    name?: string;
    status?: number;
    message?: string;
  };
  return (
    name === "AuthRetryableFetchError" ||
    status === 0 ||
    /failed to fetch|networkerror|load failed/i.test(message ?? "")
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [offlineAccount, setOfflineAccount] = useState<string>();
  const [connectionLost, setConnectionLost] = useState(false);
  const [isGuest, setIsGuest] = useState(
    () => Boolean(window.librioDesktop) && localStorage.getItem(GUEST_KEY) === "1",
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isRecovering, setIsRecovering] = useState(false);
  const [initializationError, setInitializationError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    async function start() {
      const client = await getSupabaseClient();
      if (!active) return;

      const { data } = client.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        if (event === "PASSWORD_RECOVERY") setIsRecovering(true);

        if (event === "SIGNED_OUT") {
          localStorage.removeItem(ACCOUNT_KEY);
          setUser(null);
          setOfflineAccount(undefined);
          setInitializationError(null);
          setIsLoading(false);
          return;
        }

        if (!session) {
          // Uma falha de rede não encerra a conta: o último leitor deste aparelho
          // mantém o acervo local, e toda operação online ainda exige a sessão.
          void client.auth
            .getSession()
            .catch((error: unknown) => ({ error }))
            .then(({ error }) => {
              if (!active) return;
              if (error && isConnectionError(error)) {
                setOfflineAccount(localStorage.getItem(ACCOUNT_KEY) ?? undefined);
              }
              setIsLoading(false);
            });
          return;
        }

        localStorage.setItem(ACCOUNT_KEY, session.user.id);
        setOfflineAccount(undefined);
        // Renovações de token entregam outro objeto para a mesma pessoa.
        setUser((current) =>
          current?.id === session.user.id && event === "TOKEN_REFRESHED"
            ? current
            : session.user,
        );

        if (event === "INITIAL_SESSION" || event === "SIGNED_IN") {
          void Promise.resolve()
            .then(() => ensureAccountRecords(session.user))
            .then(() => {
              if (!active) return;
              setConnectionLost(false);
              setInitializationError(null);
            })
            .catch((error: unknown) => {
              if (!active) return;
              if (isConnectionError(error)) setConnectionLost(true);
              else setInitializationError(getErrorMessage(error));
            })
            .finally(() => {
              if (active) setIsLoading(false);
            });
        } else {
          setConnectionLost(false);
          setIsLoading(false);
        }
      });

      unsubscribe = () => data.subscription.unsubscribe();
    }

    void start().catch((error: unknown) => {
      if (!active) return;
      setInitializationError(getErrorMessage(error));
      setIsLoading(false);
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  function setGuest(value: boolean) {
    if (value) localStorage.setItem(GUEST_KEY, "1");
    else localStorage.removeItem(GUEST_KEY);
    setIsGuest(value);
  }

  async function signIn(email: string, password: string): Promise<void> {
    const signedInUser = await signInWithEmail(email, password);
    setGuest(false);
    setUser(signedInUser);
    setInitializationError(null);
  }

  async function signUp(
    username: string,
    email: string,
    password: string,
  ): Promise<SignUpResult> {
    const result = await signUpWithEmail(username, email, password);
    if (!result.requiresEmailConfirmation) setGuest(false);
    setInitializationError(null);
    return result;
  }

  async function signOut(): Promise<void> {
    await signOutFromSupabase();
    localStorage.removeItem(ACCOUNT_KEY);
    setUser(null);
    setOfflineAccount(undefined);
  }

  const accountId = user?.id ?? offlineAccount;

  return (
    <AuthContext.Provider
      value={{
        user,
        accountId,
        isGuest: isGuest && !accountId,
        isOffline: Boolean(offlineAccount) || connectionLost,
        isLoading,
        isRecovering,
        initializationError,
        signIn,
        signUp,
        signOut,
        enterAsGuest: () => setGuest(true),
        leaveGuest: () => setGuest(false),
        finishRecovery: () => setIsRecovering(false),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
