import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";

import { Button, Dialog, Notice, ProgressBar } from "../ui/controls";
import type { DesktopUpdateStatus } from "../../shared/desktop";

interface DesktopUpdateContextValue {
  status: DesktopUpdateStatus;
  dialogOpen: boolean;
  version: string;
  checkForUpdates: () => Promise<void>;
  closeDialog: () => void;
  installUpdate: () => Promise<void>;
}

const DesktopUpdateContext = createContext<DesktopUpdateContextValue | null>(null);

const INITIAL_STATUS: DesktopUpdateStatus = {
  status: "idle",
  currentVersion: __LIBRIO_VERSION__,
};

export function DesktopUpdateProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState(INITIAL_STATUS);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const desktop = window.librioDesktop;

  useEffect(() => {
    if (!desktop) return;
    let active = true;
    let receivedUpdateEvent = false;
    const unsubscribe = desktop.onUpdateStatus((nextStatus) => {
      if (!active) return;
      receivedUpdateEvent = true;
      setStatus(nextStatus);
      if (nextStatus.status === "downloaded") setDialogOpen(true);
    });

    void desktop
      .getUpdateStatus()
      .then((initialStatus) => {
        if (!active || receivedUpdateEvent) return;
        setStatus(initialStatus);
        if (initialStatus.status === "downloaded") setDialogOpen(true);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setStatus({
          status: "error",
          currentVersion: __LIBRIO_VERSION__,
          message:
            error instanceof Error
              ? error.message
              : "Não foi possível carregar o estado das atualizações.",
        });
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [desktop]);

  const checkForUpdates = useCallback(async () => {
    if (!desktop) return;
    setDialogOpen(true);
    setActionError(null);
    if (["available", "downloading", "downloaded"].includes(status.status)) {
      return;
    }
    setStatus((current) => ({ ...current, status: "checking", message: undefined }));
    try {
      const nextStatus = await desktop.checkForUpdates();
      setStatus((current) =>
        current.status === "checking" ? nextStatus : current,
      );
    } catch (error) {
      setStatus({
        status: "error",
        currentVersion: status.currentVersion,
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível verificar atualizações.",
      });
    }
  }, [desktop, status.currentVersion, status.status]);

  const closeDialog = useCallback(() => setDialogOpen(false), []);

  const installUpdate = useCallback(async () => {
    if (!desktop) return;
    setActionError(null);
    try {
      await desktop.installUpdate();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Não foi possível iniciar a instalação.",
      );
    }
  }, [desktop]);

  const version = status.currentVersion || __LIBRIO_VERSION__;
  const value = useMemo(
    () => ({ status, dialogOpen, version, checkForUpdates, closeDialog, installUpdate }),
    [status, dialogOpen, version, checkForUpdates, closeDialog, installUpdate],
  );

  return (
    <DesktopUpdateContext.Provider value={value}>
      {children}
      {dialogOpen && (
        <UpdateDialog
          status={status}
          actionError={actionError}
          onCheck={() => void checkForUpdates()}
          onClose={closeDialog}
          onInstall={() => void installUpdate()}
        />
      )}
    </DesktopUpdateContext.Provider>
  );
}

export function useDesktopUpdates(): DesktopUpdateContextValue {
  const context = useContext(DesktopUpdateContext);
  if (!context) {
    throw new Error("useDesktopUpdates precisa estar dentro de DesktopUpdateProvider.");
  }
  return context;
}

function UpdateDialog({
  status,
  actionError,
  onCheck,
  onClose,
  onInstall,
}: {
  status: DesktopUpdateStatus;
  actionError: string | null;
  onCheck: () => void;
  onClose: () => void;
  onInstall: () => void;
}) {
  const checking = status.status === "checking" || status.status === "idle";
  const downloading = status.status === "downloading";
  const upToDate = status.status === "up-to-date";
  const downloaded = status.status === "downloaded";
  const error = status.status === "error";
  const unsupported = status.status === "unsupported";
  const title = checking
    ? "Procurando novidades"
    : upToDate
      ? "Seu Librio está atualizado"
      : downloaded
        ? "Atualização pronta para instalar"
        : error
          ? "Não foi possível verificar agora"
          : unsupported
            ? "Verificação disponível no app instalado"
            : "Uma nova versão está chegando";
  const description = checking
    ? "Estamos consultando a versão mais recente do Librio."
    : upToDate
      ? `Você já está usando a versão ${status.currentVersion}. Boas leituras!`
      : downloaded
        ? `A versão ${status.nextVersion ?? "mais recente"} foi baixada e está pronta.`
        : downloading
          ? `Baixando a versão ${status.nextVersion ?? "mais recente"} em segundo plano.`
          : status.message ??
            (unsupported
              ? "A verificação funciona depois de instalar o Librio Desktop."
              : "Confira sua conexão e tente verificar novamente em instantes.");

  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        downloaded ? (
          <>
            <Button onClick={onClose}>Mais tarde</Button>
            <Button variant="primary" icon={RefreshCw} onClick={onInstall}>
              Reiniciar e atualizar
            </Button>
          </>
        ) : upToDate || error || unsupported ? (
          <>
            <Button onClick={onClose}>Fechar</Button>
            <Button variant="primary" icon={RefreshCw} onClick={onCheck}>
              {upToDate ? "Verificar novamente" : "Tentar novamente"}
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>Continuar lendo</Button>
        )
      }
    >
      <p className="flex items-center gap-3 text-sm leading-relaxed text-soft">
        {checking && <LoaderCircle aria-hidden="true" size={18} className="shrink-0 animate-spin text-accent-text" />}
        {description}
      </p>
      {downloading && (
        <div className="mt-4">
          <ProgressBar value={status.percent ?? 0} label="Progresso do download da atualização" />
          <p className="mt-1.5 text-xs text-mute tabular-nums">{status.percent ?? 0}%</p>
        </div>
      )}
      {actionError && (
        <div className="mt-4">
          <Notice tone="error">{actionError}</Notice>
        </div>
      )}
    </Dialog>
  );
}
