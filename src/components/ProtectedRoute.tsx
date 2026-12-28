import { Navigate, Outlet } from "react-router-dom";

import { useAuth } from "../contexts/useAuth";
import { loginPath } from "../pages/auth/loginPath";
import { Button, EmptyState } from "../ui/controls";
import { errorText, useToast } from "../ui/toastContext";
import { Loading } from "./Loading";

export function ProtectedRoute() {
  const { accountId, isGuest, isLoading, isRecovering, initializationError, signOut } = useAuth();
  const notify = useToast();

  if (isLoading) return <Loading />;
  if (isRecovering) return <Navigate to="/reset-password" replace />;
  if (!accountId && !isGuest) return <Navigate to={loginPath} replace />;
  if (initializationError && !isGuest) {
    return (
      <main className="flex h-[calc(100dvh-var(--titlebar))] items-center justify-center">
        <EmptyState
          wizard="sad"
          title="Não foi possível preparar sua conta"
          actions={
            <>
              <Button variant="primary" onClick={() => window.location.reload()}>
                Tentar novamente
              </Button>
              <Button onClick={() => void signOut().catch((error: unknown) => notify({ text: errorText(error), tone: "error" }))}>
                Sair da conta
              </Button>
            </>
          }
        >
          {initializationError}
        </EmptyState>
      </main>
    );
  }
  return <Outlet />;
}

export function AccountRoute() {
  const { user } = useAuth();
  return user ? <Outlet /> : <Navigate to="/library" replace />;
}

export function PublicOnlyRoute() {
  const { accountId, isGuest, isLoading, isRecovering } = useAuth();
  if (isLoading) return <Loading />;
  if (isRecovering) return <Navigate to="/reset-password" replace />;
  if (accountId || isGuest) return <Navigate to="/library" replace />;
  return <Outlet />;
}
