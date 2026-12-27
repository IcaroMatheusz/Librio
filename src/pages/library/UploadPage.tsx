import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { BookUp, Check, ImagePlus, LoaderCircle, Upload } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import sanjiSitting from "../../assets/sanjiwithchopper.png";
import { Button, Field, Notice, ProgressBar } from "../../ui/controls";
import { buttonClass } from "../../ui/styles";
import { useAuth } from "../../contexts/useAuth";
import { useShelf } from "../../shelf/shelfContext";
import { uploadBook } from "../../services/booksService";
import {
  getNativeBookFileInput,
  isNativeBookPickerPending,
  markNativeBookPickerBackgrounded,
  setNativeBookPickerPending,
  subscribeToNativeBookFilePicker,
  wasNativeBookPickerBackgrounded,
} from "../../services/nativeBookFilePicker";
import {
  createBookCoverPreview,
  prepareManualBookCover,
  type CoverPreviewProgress,
} from "../../services/coverPreviewService";

const MAX_FILE_SIZE = 100 * 1024 * 1024;

interface UploadResult {
  type: "success" | "error";
  message: string;
  coverUnavailable?: boolean;
  coverError?: string;
}

interface UploadDiagnostic {
  time: string;
  code: string;
  message: string;
  details?: string;
}

const UPLOAD_DIAGNOSTICS_KEY = "librio-upload-diagnostics-v1";
const MAX_UPLOAD_DIAGNOSTICS = 120;
const UPLOAD_DOCUMENT_INSTANCE_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function readUploadDiagnostics(): UploadDiagnostic[] {
  try {
    const saved = sessionStorage.getItem(UPLOAD_DIAGNOSTICS_KEY);
    if (!saved) return [];
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is UploadDiagnostic =>
            typeof item === "object" &&
            item !== null &&
            "time" in item &&
            typeof item.time === "string" &&
            "code" in item &&
            typeof item.code === "string" &&
            "message" in item &&
            typeof item.message === "string",
        )
      : [];
  } catch {
    return [];
  }
}

function getFileDiagnostic(file: File) {
  return `extensão=${file.name.split(".").pop()?.toLowerCase() || "sem extensão"}; tamanho=${file.size} bytes; MIME=${file.type || "não informado"}`;
}

export default function UploadPage() {
  const { user } = useAuth();
  const { refresh } = useShelf();
  const navigate = useNavigate();
  const bookFileInputRef = useRef<HTMLInputElement>(null);
  const diagnosticRecorderRef = useRef<(code: string, message: string, details?: string) => void>(() => {});
  const pickerPendingRef = useRef(false);
  const pickerBlurredRef = useRef(false);
  const pickerReturnTimerRef = useRef<number | null>(null);
  const currentStageRef = useRef("aguardando início");
  const uploadStartedAtRef = useRef(0);
  const uploadProgressRef = useRef<number | null>(null);
  const lastObservedProgressRef = useRef<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [isBookFileDragging, setIsBookFileDragging] = useState(false);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [result, setResult] = useState<UploadResult | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadElapsedSeconds, setUploadElapsedSeconds] = useState(0);
  const [uploadStage, setUploadStage] = useState("");
  const [coverPreparation, setCoverPreparation] = useState<{
    percent: number | null;
    stage: string;
  } | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [manualCoverFile, setManualCoverFile] = useState<File | null>(null);
  const [manualCoverUrl, setManualCoverUrl] = useState<string | null>(null);
  const diagnosticsRef = useRef<UploadDiagnostic[]>(readUploadDiagnostics());
  const [pickerPending, setPickerPending] = useState(isNativeBookPickerPending);
  const [pickerStatus, setPickerStatus] = useState(() =>
    isNativeBookPickerPending() ? "Retomando o seletor de arquivos do dispositivo…" : "",
  );

  const recordDiagnostic = useCallback((code: string, message: string, details?: string) => {
    const entry = { time: new Date().toISOString(), code, message, details };
    const next = [...diagnosticsRef.current, entry].slice(-MAX_UPLOAD_DIAGNOSTICS);
    diagnosticsRef.current = next;
    try {
      sessionStorage.setItem(UPLOAD_DIAGNOSTICS_KEY, JSON.stringify(next));
    } catch {
      // The upload remains usable when session storage is unavailable.
    }
  }, []);

  useEffect(() => {
    diagnosticRecorderRef.current = recordDiagnostic;
  }, [recordDiagnostic]);

  useEffect(() => {
    if (!uploading) return;
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - uploadStartedAtRef.current) / 1000);
      setUploadElapsedSeconds(elapsed);
      if (uploadProgressRef.current === lastObservedProgressRef.current) {
        diagnosticRecorderRef.current(
          "UPLOAD_NO_PROGRESS",
          "A etapa atual continua sem mudança de progresso há pelo menos 15 segundos.",
          `etapa=${currentStageRef.current}; progresso=${uploadProgressRef.current ?? "indeterminado"}%; decorrido=${elapsed}s; online=${navigator.onLine}`,
        );
      }
      lastObservedProgressRef.current = uploadProgressRef.current;
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [uploading]);

  useEffect(() => {
    const browser = navigator as Navigator & {
      connection?: { effectiveType?: string };
      userAgentData?: { platform?: string };
    };
    const navigation = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    recordDiagnostic(
      "PAGE_READY",
      "Tela de envio pronta.",
      `documento=${UPLOAD_DOCUMENT_INSTANCE_ID}; navegação=${navigation?.type ?? "indisponível"}; online=${navigator.onLine}; conexão=${browser.connection?.effectiveType ?? "indisponível"}; plataforma=${browser.userAgentData?.platform ?? navigator.platform}; viewport=${window.innerWidth}x${window.innerHeight}; sessão=${user ? "ativa" : "ausente"}`,
    );
    // Log only safe browser metadata; never include tokens or signed URLs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handlePageHide = (event: PageTransitionEvent) => {
      recordDiagnostic("DOCUMENT_PAGEHIDE", "O navegador ocultou ou descarregou o documento.", `persisted=${event.persisted}; documento=${UPLOAD_DOCUMENT_INSTANCE_ID}`);
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      const navigation = performance.getEntriesByType("navigation")[0] as
        | PerformanceNavigationTiming
        | undefined;
      recordDiagnostic("DOCUMENT_PAGESHOW", "O navegador mostrou o documento.", `persisted=${event.persisted}; navegação=${navigation?.type ?? "indisponível"}; documento=${UPLOAD_DOCUMENT_INSTANCE_ID}`);
    };
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [recordDiagnostic]);

  useEffect(() => {
    const browser = navigator as Navigator & {
      connection?: { effectiveType?: string };
    };
    const handleOnline = () => recordDiagnostic("NETWORK_ONLINE", "O navegador informou que voltou a ficar online.", `tipo=${browser.connection?.effectiveType ?? "indisponível"}`);
    const handleOffline = () => recordDiagnostic("NETWORK_OFFLINE", "O navegador informou que ficou offline.");
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [recordDiagnostic]);

  useEffect(() => {
    if (!coverUrl) return;
    return () => URL.revokeObjectURL(coverUrl);
  }, [coverUrl]);

  useEffect(() => {
    if (!manualCoverUrl) return;
    return () => URL.revokeObjectURL(manualCoverUrl);
  }, [manualCoverUrl]);

  const handleFileChange = useCallback((selectedFile: File | null) => {
    if (!selectedFile) {
      recordDiagnostic(
        "FILE_EVENT_EMPTY",
        "O navegador notificou uma seleção sem entregar um arquivo.",
      );
      setPickerStatus("O navegador voltou sem entregar o arquivo. Tente novamente ou use outro app de arquivos.");
      setResult({
        type: "error",
        message:
          "O navegador não retornou o arquivo selecionado. Tente novamente e confirme a seleção no app de arquivos do dispositivo.",
      });
      return;
    }

    setResult(null);
    setCoverPreparation(null);
    setCoverUrl(null);
    setFile(null);
    setManualCoverFile(null);
    setManualCoverUrl(null);
    setPickerStatus("");

    const extension = selectedFile.name.split(".").pop()?.toLowerCase();
    recordDiagnostic("FILE_RECEIVED", "Arquivo recebido pelo formulário.", getFileDiagnostic(selectedFile));
    if (!["pdf", "epub", "cbr", "cbz"].includes(extension ?? "")) {
      recordDiagnostic("VALIDATION_REJECTED_TYPE", "Arquivo recusado por formato não compatível.", getFileDiagnostic(selectedFile));
      setResult({
        type: "error",
        message:
          "Formato não compatível. Escolha um arquivo PDF, EPUB, CBR ou CBZ.",
      });
      return;
    }
    if (selectedFile.size > MAX_FILE_SIZE) {
      recordDiagnostic("VALIDATION_REJECTED_SIZE", "Arquivo recusado por exceder 100 MB.", getFileDiagnostic(selectedFile));
      setResult({
        type: "error",
        message: "O arquivo deve ter no máximo 100 MB.",
      });
      return;
    }
    if (selectedFile.size === 0) {
      recordDiagnostic("VALIDATION_REJECTED_EMPTY", "Arquivo recusado porque está vazio.", getFileDiagnostic(selectedFile));
      setResult({ type: "error", message: "O arquivo selecionado está vazio. Escolha outra cópia e tente novamente." });
      return;
    }

    setFile(selectedFile);
    recordDiagnostic("FILE_ACCEPTED", "Arquivo validado e pronto para envio.", getFileDiagnostic(selectedFile));
    setTitle((currentTitle) =>
      currentTitle || selectedFile.name.replace(/\.[^.]+$/, ""),
    );
  }, [recordDiagnostic]);

  useEffect(() => {
    // Keep the native input alive across UploadPage remounts while Android's
    // document picker is in the foreground.
    const input = getNativeBookFileInput();
    bookFileInputRef.current = input;
    const pendingAtMount = isNativeBookPickerPending();
    pickerPendingRef.current = pendingAtMount;
    pickerBlurredRef.current = pendingAtMount && wasNativeBookPickerBackgrounded();

    const handleNativePickerEvent = (event: {
      type: "input" | "change" | "cancel";
      file: File | null;
      filesCount: number;
    }) => {
      const eventCode = event.type === "input" ? "NATIVE_INPUT" : event.type === "change" ? "NATIVE_CHANGE" : "PICKER_CANCEL";
      const message = event.type === "cancel"
        ? "O seletor de arquivos foi cancelado pelo usuário."
        : event.type === "input"
          ? event.file
            ? "Evento input do seletor nativo entregou um arquivo."
            : "Evento input do seletor nativo sem arquivo."
          : event.file
            ? "Evento change do seletor nativo entregou um arquivo."
            : "Evento change do seletor nativo chegou sem arquivo.";
      diagnosticRecorderRef.current(
        eventCode,
        message,
        `files.length=${event.filesCount}${event.file ? `; ${getFileDiagnostic(event.file)}` : ""}`,
      );
      if (event.type === "input") return;

      pickerPendingRef.current = false;
      setPickerPending(false);
      setNativeBookPickerPending(false);
      pickerBlurredRef.current = false;
      if (pickerReturnTimerRef.current !== null) {
        window.clearTimeout(pickerReturnTimerRef.current);
        pickerReturnTimerRef.current = null;
      }
      if (event.type === "cancel") {
        setPickerStatus("Seleção cancelada. Nenhum arquivo foi enviado.");
        return;
      }
      if (!event.file) {
        setPickerStatus("O seletor voltou sem arquivo. Se você cancelou, pode escolher novamente quando quiser.");
        return;
      }
      setPickerStatus("");
      handleFileChange(event.file);
    };

    const handleWindowBlur = () => {
      if (isNativeBookPickerPending()) {
        pickerBlurredRef.current = true;
        markNativeBookPickerBackgrounded();
      }
    };
    const handleWindowFocus = () => {
      if (!isNativeBookPickerPending() || !pickerBlurredRef.current) return;
      pickerBlurredRef.current = false;
      if (pickerReturnTimerRef.current !== null) window.clearTimeout(pickerReturnTimerRef.current);
      pickerReturnTimerRef.current = window.setTimeout(() => {
        if (!isNativeBookPickerPending()) return;
        pickerPendingRef.current = false;
        setPickerPending(false);
        setNativeBookPickerPending(false);
        setPickerStatus("O seletor fechou sem retornar um arquivo. Tente novamente e aguarde a confirmação do app de arquivos.");
        diagnosticRecorderRef.current(
          "PICKER_RETURNED_EMPTY",
          "O navegador recuperou o foco, mas não recebeu arquivo nem evento change do seletor.",
          `online=${navigator.onLine}; visibility=${document.visibilityState}`,
        );
      }, 10_000);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden" && isNativeBookPickerPending()) {
        pickerBlurredRef.current = true;
        markNativeBookPickerBackgrounded();
        diagnosticRecorderRef.current("PICKER_HIDDEN", "A página foi para segundo plano enquanto o seletor estava aberto.");
      } else if (document.visibilityState === "visible") {
        handleWindowFocus();
      }
    };

    const unsubscribeFromNativePicker = subscribeToNativeBookFilePicker(handleNativePickerEvent);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    if (pendingAtMount && wasNativeBookPickerBackgrounded() && document.visibilityState === "visible") {
      pickerBlurredRef.current = true;
      handleWindowFocus();
    } else if (pendingAtMount) {
      pickerReturnTimerRef.current = window.setTimeout(() => {
        if (!isNativeBookPickerPending()) return;
        const likelyBlocked = !pickerBlurredRef.current && document.visibilityState === "visible";
        setPickerStatus(
          likelyBlocked
            ? "O seletor ainda não respondeu. O navegador pode ter bloqueado a abertura; tente tocar novamente."
            : "O seletor ainda não retornou um arquivo. Aguarde ou cancele e tente novamente.",
        );
        diagnosticRecorderRef.current(
          "PICKER_TIMEOUT",
          "O seletor continuou pendente após a tela de envio ser retomada.",
          `visibility=${document.visibilityState}; online=${navigator.onLine}`,
        );
      }, 60_000);
    }
    recordDiagnostic(
      "UPLOAD_COMPONENT_MOUNT",
      "Tela de envio montada.",
      `documento=${UPLOAD_DOCUMENT_INSTANCE_ID}; seletorPendente=${pendingAtMount}; visibilidade=${document.visibilityState}`,
    );

    return () => {
      recordDiagnostic(
        "UPLOAD_COMPONENT_UNMOUNT",
        "Tela de envio desmontada.",
        `documento=${UPLOAD_DOCUMENT_INSTANCE_ID}; seletorPendente=${isNativeBookPickerPending()}; visibilidade=${document.visibilityState}`,
      );
      unsubscribeFromNativePicker();
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (pickerReturnTimerRef.current !== null) window.clearTimeout(pickerReturnTimerRef.current);
      if (bookFileInputRef.current === input) bookFileInputRef.current = null;
    };
  }, [handleFileChange, recordDiagnostic]);

  function openBookFilePicker() {
    if (uploading) return;
    const input = bookFileInputRef.current;
    if (!input) {
      setResult({
        type: "error",
        message: "Não foi possível abrir o seletor. Recarregue a página e tente novamente.",
      });
      recordDiagnostic("PICKER_UNAVAILABLE", "O input nativo de arquivos não está disponível.");
      return;
    }
    if (pickerReturnTimerRef.current !== null) window.clearTimeout(pickerReturnTimerRef.current);
    input.value = "";
    pickerPendingRef.current = true;
    setNativeBookPickerPending(true);
    setPickerPending(true);
    pickerBlurredRef.current = false;
    setPickerStatus("Aguardando o seletor de arquivos do dispositivo…");
    setResult(null);
    recordDiagnostic(
      "PICKER_OPEN_REQUESTED",
      "Toque recebido; chamando o seletor nativo de arquivos.",
      `input conectado=${document.body.contains(input)}; protocolo=${location.protocol}`,
    );
    pickerReturnTimerRef.current = window.setTimeout(() => {
      if (!isNativeBookPickerPending()) return;
      const likelyBlocked = !pickerBlurredRef.current && document.visibilityState === "visible";
      setPickerStatus(
        likelyBlocked
          ? "O seletor ainda não respondeu. O navegador pode ter bloqueado a abertura; tente tocar novamente."
          : "O seletor ainda não retornou um arquivo. Aguarde ou cancele e tente novamente.",
      );
      diagnosticRecorderRef.current(
        "PICKER_TIMEOUT",
        likelyBlocked
          ? "O seletor não tirou a página de foco nem retornou evento em 60 segundos."
          : "O seletor permaneceu aberto sem retornar um arquivo por 60 segundos.",
        `visibility=${document.visibilityState}; online=${navigator.onLine}`,
      );
    }, 60_000);
    try {
      input.click();
    } catch (caughtError) {
      pickerPendingRef.current = false;
      setPickerPending(false);
      setNativeBookPickerPending(false);
      if (pickerReturnTimerRef.current !== null) window.clearTimeout(pickerReturnTimerRef.current);
      setPickerStatus("");
      const message = caughtError instanceof Error ? caughtError.message : String(caughtError);
      recordDiagnostic("PICKER_OPEN_FAILED", "O navegador lançou erro ao abrir o seletor.", message);
      setResult({ type: "error", message: `Não foi possível abrir o seletor de arquivos: ${message}` });
    }
  }

  function handleManualCoverChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedCover = event.target.files?.[0] ?? null;
    setResult(null);
    setCoverPreparation(null);
    setManualCoverFile(null);
    setManualCoverUrl(null);
    if (!selectedCover) return;
    recordDiagnostic("COVER_RECEIVED", "Imagem de capa recebida.", `tamanho=${selectedCover.size} bytes; MIME=${selectedCover.type || "não informado"}`);
    if (!selectedCover.type.startsWith("image/")) {
      recordDiagnostic("COVER_REJECTED_TYPE", "Capa recusada por não ser imagem.", `MIME=${selectedCover.type || "não informado"}`);
      setResult({
        type: "error",
        message: "A capa precisa ser um arquivo de imagem.",
      });
      return;
    }
    if (selectedCover.size > 10 * 1024 * 1024) {
      recordDiagnostic("COVER_REJECTED_SIZE", "Capa recusada por exceder 10 MB.", `tamanho=${selectedCover.size} bytes`);
      setResult({
        type: "error",
        message: "A imagem da capa deve ter até 10 MB.",
      });
      return;
    }

    setManualCoverFile(selectedCover);
    setManualCoverUrl(URL.createObjectURL(selectedCover));
    recordDiagnostic("COVER_ACCEPTED", "Imagem de capa validada.");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selectedFile = file ?? bookFileInputRef.current?.files?.[0] ?? null;
    const selectedTitle =
      title.trim() || selectedFile?.name.replace(/\.[^.]+$/, "").trim() || "";
    if (!user) {
      recordDiagnostic("VALIDATION_NO_SESSION", "Envio bloqueado: não há sessão autenticada.");
      setResult({
        type: "error",
        message: "Sua sessão expirou. Entre novamente antes de enviar a obra.",
      });
      return;
    }
    if (!selectedFile) {
      recordDiagnostic("VALIDATION_NO_FILE", "Envio bloqueado: nenhum arquivo selecionado.", `input.files=${bookFileInputRef.current?.files?.length ?? 0}`);
      setResult({
        type: "error",
        message: "Escolha um arquivo antes de enviar.",
      });
      return;
    }
    if (!selectedTitle) {
      recordDiagnostic("VALIDATION_NO_TITLE", "Envio bloqueado: título vazio.");
      setResult({
        type: "error",
        message: "Informe um título para a obra antes de enviar.",
      });
      return;
    }
    if (selectedTitle.length > 200) {
      recordDiagnostic("VALIDATION_TITLE_TOO_LONG", "Envio bloqueado: título excede 200 caracteres.", `caracteres=${selectedTitle.length}`);
      setResult({ type: "error", message: "O título deve ter no máximo 200 caracteres." });
      return;
    }
    if (selectedFile.size === 0 || selectedFile.size > MAX_FILE_SIZE) {
      const tooLarge = selectedFile.size > MAX_FILE_SIZE;
      recordDiagnostic(tooLarge ? "VALIDATION_FILE_TOO_LARGE" : "VALIDATION_EMPTY_FILE", tooLarge ? "Envio bloqueado: arquivo excede 100 MB." : "Envio bloqueado: arquivo vazio.", getFileDiagnostic(selectedFile));
      setResult({ type: "error", message: tooLarge ? "O arquivo deve ter no máximo 100 MB." : "O arquivo selecionado está vazio. Escolha outra cópia." });
      return;
    }
    if (!file) setFile(selectedFile);
    if (!title.trim()) setTitle(selectedTitle);

    setResult(null);
    setCoverUrl(null);
    setUploadProgress(null);
    uploadProgressRef.current = null;
    lastObservedProgressRef.current = null;
    uploadStartedAtRef.current = Date.now();
    setUploadElapsedSeconds(0);
    currentStageRef.current = "Preparando a capa";
    setUploadStage(
      manualCoverFile
        ? "Preparando a capa escolhida..."
        : "Preparando a prévia da capa...",
    );
    setUploading(true);
    recordDiagnostic("UPLOAD_STARTED", "Validações locais concluídas; iniciando preparação do envio.", `${getFileDiagnostic(selectedFile)}; título=${selectedTitle.length} caracteres; sessão=ativa; online=${navigator.onLine}`);

    let generatedCoverUrl: string | null = null;
    let coverPreview: Blob | undefined;
    let coverUnavailable = false;
    let coverError: string | undefined;
    const extension = selectedFile.name.split(".").pop()?.toLowerCase();
    const canGenerateCover = ["pdf", "cbr", "cbz"].includes(extension ?? "");
    const onCoverProgress: CoverPreviewProgress = (percent, stage) => {
      currentStageRef.current = stage;
      setUploadStage(stage);
      setCoverPreparation({ percent, stage });
    };

    try {
      if (manualCoverFile) {
        recordDiagnostic("COVER_PREPARATION_STARTED", "Preparando a capa personalizada.");
        setCoverPreparation({
          percent: 5,
          stage: "Preparando a capa escolhida...",
        });
        coverPreview = await prepareManualBookCover(
          manualCoverFile,
          onCoverProgress,
        );
        generatedCoverUrl = URL.createObjectURL(coverPreview);
      } else if (canGenerateCover) {
        recordDiagnostic("COVER_PREPARATION_STARTED", "Gerando prévia da primeira página.", `tipo=${extension}`);
        setCoverPreparation({
          percent: 5,
          stage: "Lendo a primeira página para gerar a capa...",
        });
        try {
          const cover = await createBookCoverPreview(
            selectedFile,
            onCoverProgress,
          );
          coverPreview = cover;
          generatedCoverUrl = URL.createObjectURL(cover);
        } catch (caughtError) {
          coverUnavailable = true;
          coverError =
            caughtError instanceof Error
              ? caughtError.message
              : "Ocorreu um erro desconhecido ao gerar a capa.";
          recordDiagnostic("COVER_PREPARATION_FAILED", "Não foi possível gerar a prévia; o envio continuará sem capa.", coverError);
        }
      } else {
        coverUnavailable = true;
        coverError =
          "A geração automática da prévia ainda não é compatível com EPUB.";
        recordDiagnostic("COVER_NOT_SUPPORTED", "EPUB não gera prévia automática de capa.");
      }

      setCoverPreparation(null);
      setUploadStage("Enviando arquivo...");
      currentStageRef.current = "Enviando arquivo...";
      recordDiagnostic("UPLOAD_SERVICE_STARTED", "Preparação de armazenamento iniciada.");
      const uploadedBook = await uploadBook(
        user.id,
        selectedFile,
        selectedTitle,
        author,
        (progress) => {
          uploadProgressRef.current = progress;
          setUploadProgress(progress);
        },
        coverPreview,
        (stage, details) => {
          currentStageRef.current = details ?? stage;
          setUploadStage(currentStageRef.current);
          recordDiagnostic(`UPLOAD_${stage.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`, details ?? stage);
        },
      );
      if (uploadedBook.cover_url && generatedCoverUrl) {
        setCoverUrl(generatedCoverUrl);
        generatedCoverUrl = null;
      } else if (coverPreview) {
        coverUnavailable = true;
        coverError ??= "A capa não foi salva junto com a obra.";
      }
      void refresh();
      setResult({
        type: "success",
        message: `${selectedTitle} foi adicionada à sua biblioteca.`,
        coverUnavailable,
        coverError,
      });
      recordDiagnostic("UPLOAD_SUCCEEDED", "Obra salva na biblioteca.", `tipo=${uploadedBook.file_type}; tamanho=${uploadedBook.file_size} bytes; capa=${Boolean(uploadedBook.cover_url)}`);
    } catch (caughtError) {
      const message = caughtError instanceof Error ? caughtError.message : String(caughtError);
      recordDiagnostic("UPLOAD_FAILED", "O envio foi interrompido com erro.", `etapa=${currentStageRef.current}; mensagem=${message}; online=${navigator.onLine}`);
      setResult({
        type: "error",
        message,
      });
    } finally {
      if (generatedCoverUrl) URL.revokeObjectURL(generatedCoverUrl);
      setCoverPreparation(null);
      setUploading(false);
      setUploadStage("");
      currentStageRef.current = "aguardando início";
    }
  }

  const progressText =
    uploadProgress !== null ? `${uploadProgress}%` : coverPreparation?.percent != null ? `Capa: ${coverPreparation.percent}%` : "Preparando…";

  function sendAnother() {
    setResult(null);
    setCoverUrl(null);
    setFile(null);
    setTitle("");
    setAuthor("");
    setManualCoverFile(null);
    setManualCoverUrl(null);
  }

  if (result?.type === "success") {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-16 text-center">
        {coverUrl && <img src={coverUrl} alt="Capa da obra enviada" className="mb-6 h-56 rounded-md object-contain" />}
        <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight">
          <Check aria-hidden="true" size={24} className="text-good" />
          Obra enviada
        </h1>
        <p role="status" className="mt-2 text-sm text-soft">{result.message}</p>
        {result.coverUnavailable && (
          <p className="mt-2 text-sm text-mute">Ela ficou sem capa por enquanto. Você pode escolher uma em Editar, na estante.</p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button variant="primary" onClick={() => navigate("/library", { replace: true })}>Ver na estante</Button>
          <Button onClick={sendAnother}>Enviar outra</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 pt-5 pb-16 sm:px-7 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Enviar para a nuvem</h1>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-mute">
          A obra fica disponível no computador, no celular e no site. Para ler só neste computador, basta adicionar o arquivo à estante.
        </p>
        <form noValidate onSubmit={handleSubmit} className="mt-6 space-y-5">
          <button
            type="button"
            disabled={uploading}
            onClick={openBookFilePicker}
            onDragOver={(event) => {
              event.preventDefault();
              event.stopPropagation();
              if (!uploading) setIsBookFileDragging(true);
            }}
            onDragLeave={() => setIsBookFileDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setIsBookFileDragging(false);
              if (uploading) return;
              recordDiagnostic("FILE_DROP", "Arquivo recebido por arrastar e soltar.", `files=${event.dataTransfer.files?.length ?? 0}`);
              handleFileChange(event.dataTransfer.files?.[0] ?? null);
            }}
            className={`flex min-h-40 w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-4 py-6 text-center transition-colors disabled:opacity-60 ${
              isBookFileDragging || file ? "border-accent bg-tint" : "border-control hover:border-accent hover:bg-hover"
            }`}
          >
            {file ? <Check aria-hidden="true" size={24} className="text-accent-text" /> : <Upload aria-hidden="true" size={24} className="text-accent-text" />}
            <span className="mt-2 max-w-full text-sm font-bold break-all">{file ? file.name : "Escolha um arquivo ou solte aqui"}</span>
            <span className="text-xs text-mute">
              {file ? `${(file.size / (1024 * 1024)).toFixed(1)} MB · clique para trocar` : "PDF, EPUB, CBR ou CBZ de até 100 MB"}
            </span>
          </button>
          {pickerStatus && (
            <p role="status" className="flex items-center gap-2 text-sm text-soft">
              {pickerPending && <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />}
              {pickerStatus}
            </p>
          )}
          <Field label="Título" required maxLength={200} disabled={uploading} value={title} onChange={(event) => setTitle(event.target.value)} />
          <Field label="Autoria (opcional)" maxLength={160} disabled={uploading} value={author} onChange={(event) => setAuthor(event.target.value)} />
          <div className="flex items-center gap-4">
            {manualCoverUrl && <img src={manualCoverUrl} alt="Capa escolhida" className="h-20 w-14 rounded object-cover" />}
            <label className={`${buttonClass()} cursor-pointer has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-accent`}>
              <ImagePlus aria-hidden="true" size={16} />
              {manualCoverFile ? "Trocar capa" : "Escolher capa"}
              <input type="file" accept="image/*" disabled={uploading} onChange={handleManualCoverChange} className="sr-only" />
            </label>
            <span className="text-xs text-mute">Sem escolha, usamos a primeira página.</span>
          </div>
          {uploading && (
            <section aria-label="Progresso do envio" aria-live="polite">
              <p className="mb-2 flex justify-between gap-3 text-sm">
                <span className="truncate font-semibold">{uploadStage}</span>
                <span className="shrink-0 text-mute tabular-nums">{progressText}</span>
              </p>
              <ProgressBar value={uploadProgress ?? 0} label="Progresso do envio do arquivo" />
              {uploadElapsedSeconds > 0 && (
                <p className="mt-2 text-xs text-mute tabular-nums">
                  {Math.floor(uploadElapsedSeconds / 60)} min {uploadElapsedSeconds % 60} s
                </p>
              )}
            </section>
          )}
          {result && <Notice tone="error">{result.message}</Notice>}
          <div className="flex gap-2">
            <Button type="submit" variant="primary" icon={BookUp} busy={uploading}>
              {uploading ? "Enviando…" : "Enviar obra"}
            </Button>
            <Link to="/library" className={buttonClass("quiet")}>Cancelar</Link>
          </div>
        </form>
      </div>
      <aside className="hidden lg:block">
        <img src={sanjiSitting} alt="" className="mt-24 w-full object-contain" />
      </aside>
    </div>
  );
}
