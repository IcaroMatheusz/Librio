import { useEffect, useRef, useState, type FormEvent } from "react";
import { ImagePlus, RefreshCw, UserRound, X } from "lucide-react";

import { StorageMeter } from "../../components/StorageMeter";
import { useDesktopUpdates } from "../../contexts/DesktopUpdateContext";
import { useAuth } from "../../contexts/useAuth";
import {
  deleteProfilePhoto,
  getProfile,
  getProfilePhotoUrl,
  updateAuthAccount,
  updateProfile,
  uploadProfilePhoto,
  type Profile,
} from "../../services/profileService";
import { VERSIONS_URL } from "../../services/releases";
import { useShelf } from "../../shelf/shelfContext";
import { Button, Field, IconButton, Notice, Switch } from "../../ui/controls";
import { buttonClass } from "../../ui/styles";
import { formatBytes } from "../../utils/formatBytes";

function formatMemberSince(isoDate: string | undefined): string | null {
  if (!isoDate) return null;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export default function ProfilePage() {
  const { user } = useAuth();
  const shelf = useShelf();
  const updates = useDesktopUpdates();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [username, setUsername] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [email, setEmail] = useState(user?.email ?? "");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAccount, setSavingAccount] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountSuccess, setAccountSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        if (!user) return;
        const result = await getProfile(user.id);
        const photoUrl = await getProfilePhotoUrl(result.avatar_url);
        if (!active) return;

        setProfile(result);
        setUsername(result.username);
        setAvatarUrl(photoUrl);
        setEmail(user.email ?? "");
      } catch (caughtError) {
        if (!active) return;
        setError(
          caughtError instanceof Error
            ? caughtError.message
            : "Não foi possível carregar o perfil.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(
    () => () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    },
    [photoPreviewUrl],
  );

  function handleDiscardStagedPhoto() {
    setPhoto(null);
    setPhotoPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !profile) return;

    setError(null);
    setSuccess(null);
    setSavingProfile(true);
    let uploadedPath: string | null = null;

    try {
      let nextAvatarPath = profile.avatar_url;
      if (photo) {
        uploadedPath = await uploadProfilePhoto(user.id, photo);
        nextAvatarPath = uploadedPath;
      }

      try {
        await updateProfile(user.id, username.trim(), nextAvatarPath);
      } catch (caughtError) {
        if (uploadedPath) {
          try {
            await deleteProfilePhoto(uploadedPath);
          } catch (cleanupError) {
            const cleanupMessage =
              cleanupError instanceof Error
                ? cleanupError.message
                : "Não foi possível remover a foto enviada.";
            const saveMessage =
              caughtError instanceof Error
                ? caughtError.message
                : "Não foi possível salvar o perfil.";
            setError(`${saveMessage} ${cleanupMessage}`);
            return;
          }
        }
        throw caughtError;
      }

      const updatedProfile = {
        ...profile,
        username: username.trim(),
        avatar_url: nextAvatarPath,
      };
      setProfile(updatedProfile);
      setPhoto(null);
      setPhotoPreviewUrl(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setSuccess("Seu nome e sua foto de perfil foram atualizados.");
      try {
        setAvatarUrl(await getProfilePhotoUrl(nextAvatarPath));
      } catch (caughtError) {
        setError(
          caughtError instanceof Error
            ? `Perfil atualizado, mas ${caughtError.message.toLowerCase()}`
            : "Perfil atualizado, mas não foi possível carregar a foto.",
        );
      }

      if (
        profile.avatar_url &&
        profile.avatar_url !== nextAvatarPath &&
        !profile.avatar_url.startsWith("http://") &&
        !profile.avatar_url.startsWith("https://")
      ) {
        try {
          await deleteProfilePhoto(profile.avatar_url);
        } catch (cleanupError) {
          setError(
            cleanupError instanceof Error
              ? `Perfil atualizado, mas ${cleanupError.message.toLowerCase()}`
              : "Perfil atualizado, mas não foi possível remover a foto anterior.",
          );
        }
      }
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Não foi possível salvar seu perfil.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAccountSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;

    const nextEmail = email.trim().toLowerCase();
    const changes: { email?: string; password?: string } = {};
    if (nextEmail && nextEmail !== user.email) changes.email = nextEmail;
    if (newPassword) changes.password = newPassword;

    if (!changes.email && !changes.password) {
      setAccountError("Informe um novo e-mail ou uma nova senha.");
      return;
    }
    if (changes.password && changes.password.length < 8) {
      setAccountError("A nova senha precisa ter pelo menos 8 caracteres.");
      return;
    }

    setAccountError(null);
    setAccountSuccess(null);
    setSavingAccount(true);

    try {
      const result = await updateAuthAccount(changes);
      setNewPassword("");
      setAccountSuccess(
        result.emailConfirmationRequired
          ? "Alteração solicitada. Confirme o novo e-mail pelo link enviado para sua caixa de entrada."
          : "Os dados da sua conta foram atualizados.",
      );
    } catch (caughtError) {
      setAccountError(
        caughtError instanceof Error
          ? caughtError.message
          : "Não foi possível atualizar sua conta.",
      );
    } finally {
      setSavingAccount(false);
    }
  }

  const displayedPhoto = photoPreviewUrl ?? avatarUrl;
  const memberSince = formatMemberSince(profile?.created_at);
  const hasProfileChanges =
    Boolean(photo) ||
    (profile !== null && username.trim() !== profile.username);
  const emailChanged =
    Boolean(user?.email) &&
    email.trim().toLowerCase() !== "" &&
    email.trim().toLowerCase() !== user?.email?.toLowerCase();

  return (
    <div className="mx-auto max-w-3xl px-4 pt-5 pb-16 sm:px-7">
      <h1 className="text-2xl font-extrabold tracking-tight">Perfil e segurança</h1>
      {loading ? (
        <p role="status" className="mt-8 text-sm text-mute">Carregando perfil…</p>
      ) : !profile ? (
        <div className="mt-6">
          <Notice tone="error">{error ?? "Não foi possível carregar seu perfil. Confira a conexão e tente de novo."}</Notice>
        </div>
      ) : (
        <div className="mt-7 space-y-12">
          <form onSubmit={handleProfileSubmit} aria-labelledby="public-title" className="space-y-5">
            <h2 id="public-title" className="text-lg font-bold">Como você aparece</h2>
            <div className="flex items-center gap-5">
              <span className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-tint text-accent-text">
                {displayedPhoto ? (
                  <img src={displayedPhoto} alt="Sua foto de perfil" className="size-full object-cover" />
                ) : (
                  <UserRound aria-hidden="true" size={32} />
                )}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="profile-photo"
                    className={`${buttonClass()} cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-accent`}
                  >
                    <ImagePlus aria-hidden="true" size={16} />
                    {displayedPhoto ? "Trocar foto" : "Escolher foto"}
                    <input
                      ref={fileInputRef}
                      id="profile-photo"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="sr-only"
                      onChange={(event) => {
                        const selectedPhoto = event.target.files?.[0] ?? null;
                        setPhoto(selectedPhoto);
                        setPhotoPreviewUrl(selectedPhoto ? URL.createObjectURL(selectedPhoto) : null);
                      }}
                    />
                  </label>
                  {photo && <IconButton label="Descartar foto escolhida" icon={X} onClick={handleDiscardStagedPhoto} />}
                </div>
                <p className="mt-2 truncate text-xs text-mute">
                  {photo ? `${photo.name} · ${formatBytes(photo.size)}` : "PNG, JPG, WEBP ou GIF de até 5 MB"}
                </p>
              </div>
            </div>
            <Field
              label="Nome de usuário"
              hint="Entre 3 e 40 caracteres. Ninguém mais no Librio pode ter o mesmo."
              autoComplete="nickname"
              minLength={3}
              maxLength={40}
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
            {error && <Notice tone="error">{error}</Notice>}
            {success && <Notice tone="success">{success}</Notice>}
            <Button type="submit" variant="primary" busy={savingProfile} disabled={!hasProfileChanges}>
              Salvar perfil
            </Button>
          </form>

          <form onSubmit={handleAccountSubmit} aria-labelledby="access-title" className="space-y-5">
            <h2 id="access-title" className="text-lg font-bold">Dados de acesso</h2>
            <Field
              label="E-mail"
              hint={emailChanged ? "Vamos enviar um link de confirmação para o novo endereço." : undefined}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <Field
              label="Nova senha"
              hint="Pelo menos 8 caracteres. Deixe em branco para manter a atual."
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
            {newPassword && <Switch label="Mostrar a senha" checked={showPassword} onChange={setShowPassword} />}
            {accountError && <Notice tone="error">{accountError}</Notice>}
            {accountSuccess && <Notice tone="success">{accountSuccess}</Notice>}
            <Button type="submit" variant="primary" busy={savingAccount} disabled={!emailChanged && !newPassword}>
              Atualizar acesso
            </Button>
          </form>

          <section aria-labelledby="device-title">
            <h2 id="device-title" className="text-lg font-bold">Leitura e armazenamento</h2>
            <div className="mt-3 space-y-5">
              <Switch
                label="Sincronizar a leitura"
                detail="Compartilha a posição de cada obra entre este computador e o celular."
                checked={shelf.sync}
                onChange={(enabled) => void shelf.setSync(enabled)}
              />
              <StorageMeter />
            </div>
          </section>

          <p className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-sm text-mute">
            {memberSince ? `No Librio desde ${memberSince}` : ""}
            {window.librioDesktop && (
              <span className="flex flex-wrap items-center gap-3">
                <a href={VERSIONS_URL} target="_blank" rel="noreferrer" className={buttonClass("quiet")}>
                  Novidades das versões
                </a>
                <Button icon={RefreshCw} onClick={() => void updates.checkForUpdates()}>
                  Versão {updates.version}: procurar atualização
                </Button>
              </span>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
