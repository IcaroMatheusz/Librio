import { useEffect, useRef, useState } from "react";
import {
  ChartNoAxesColumn,
  CloudOff,
  Layers,
  LibraryBig,
  LogIn,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Smartphone,
  Sun,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../contexts/useAuth";
import { getProfile, getProfilePhotoUrl } from "../services/profileService";
import { isDesktopApp } from "../services/localBooksService";
import { useShelfActions } from "../shelf/actionsContext";
import { ShelfActionsProvider } from "../shelf/ShelfActionsProvider";
import { useShelf } from "../shelf/shelfContext";
import { IconButton, Menu } from "../ui/controls";
import { type MenuAnchor } from "../ui/styles";
import { useAppTheme } from "../ui/theme";
import { errorText, useToast } from "../ui/toastContext";
import { BrandLogo, BrandSymbol } from "./Brand";
import { StorageMeter } from "./StorageMeter";
import { Wizard } from "./Wizard";

export function AppShell() {
  return (
    <ShelfActionsProvider>
      <Frame />
    </ShelfActionsProvider>
  );
}

const destinations: { to: string; label: string; icon: LucideIcon; also?: RegExp }[] = [
  { to: "/library", label: "Estante", icon: LibraryBig, also: /^\/(work|series)\// },
  { to: "/volumes", label: "Volumes", icon: Layers, also: /^\/volume\// },
  { to: "/statistics", label: "Estatísticas", icon: ChartNoAxesColumn },
];

function Frame() {
  const { pathname } = useLocation();
  const actions = useShelfActions();
  const main = useRef<HTMLElement>(null);
  const [dropping, setDropping] = useState(false);
  const depth = useRef(0);
  const desktop = isDesktopApp();

  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
  }, [pathname]);

  const hasFiles = (event: React.DragEvent) => desktop && event.dataTransfer.types.includes("Files");

  return (
    <div
      className="flex h-[calc(100dvh-var(--titlebar))] flex-col md:flex-row"
      onDragEnter={(event) => {
        if (!hasFiles(event)) return;
        depth.current += 1;
        setDropping(true);
      }}
      onDragOver={(event) => hasFiles(event) && event.preventDefault()}
      onDragLeave={(event) => {
        if (!hasFiles(event)) return;
        depth.current -= 1;
        if (depth.current <= 0) setDropping(false);
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        depth.current = 0;
        setDropping(false);
        void actions.addDropped([...event.dataTransfer.files]);
      }}
    >
      <Sidebar />
      <main ref={main} className="min-h-0 min-w-0 flex-1 overflow-y-auto" id="conteudo">
        <Outlet />
      </main>
      {dropping && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-canvas/90 p-8">
          <p className="rounded-2xl border-2 border-dashed border-accent px-12 py-14 text-center text-lg font-bold">
            Solte para colocar na estante
            <span className="mt-1 block text-sm font-normal text-mute">PDF, EPUB, CBR, CBZ ou pastas inteiras</span>
          </p>
        </div>
      )}
    </div>
  );
}

function Sidebar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const notify = useToast();
  const { user, isGuest, isOffline, signOut, leaveGuest } = useAuth();
  const { theme, setTheme } = useAppTheme();
  const shelf = useShelf();
  const [profile, setProfile] = useState<{ id: string; name: string; photo: string | null }>();
  const [menu, setMenu] = useState<MenuAnchor>();
  const desktop = isDesktopApp();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void getProfile(userId)
      .then(async ({ username, avatar_url }) => {
        const photo = await getProfilePhotoUrl(avatar_url).catch(() => null);
        if (active) setProfile({ id: userId, name: username, photo });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // A página de perfil pode ter mudado nome ou foto.
  }, [userId, pathname]);

  const known = profile?.id === userId ? profile : undefined;
  const name = known?.name ?? user?.email?.split("@")[0] ?? (isGuest ? "Sem conta" : "Minha conta");
  const link = (active: boolean) =>
    `flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors duration-150 max-md:justify-center max-md:px-3 lg:justify-start md:max-lg:justify-center ${
      active ? "bg-tint text-accent-text" : "text-soft hover:bg-hover hover:text-ink"
    }`;

  return (
    <aside className="flex shrink-0 items-center gap-1 bg-desk px-3 py-2 md:w-[4.5rem] md:flex-col md:items-stretch md:py-4 lg:w-56">
      {!desktop && (
        <NavLink to="/library" aria-label="Librio" className="mr-2 flex items-center gap-2.5 md:mx-0 md:mb-5 md:justify-center lg:justify-start lg:px-2">
          <BrandSymbol className="size-9.5 lg:hidden" />
          <BrandLogo className="h-10 w-auto max-lg:hidden" />
        </NavLink>
      )}
      <nav aria-label="Principal" className="flex flex-1 gap-1 md:flex-none md:flex-col">
        {destinations.map(({ to, label, icon: Icon, also }) => (
          <NavLink key={to} to={to} title={label} className={({ isActive }) => link(isActive || Boolean(also?.test(pathname)))}>
            <Icon aria-hidden="true" size={19} />
            <span className="md:max-lg:sr-only max-sm:sr-only">{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="flex items-center gap-1 md:mt-auto md:flex-col md:items-stretch">
        {isOffline && (
          <div className="mb-3 hidden px-3 lg:block [@media(max-height:620px)]:[&>svg]:hidden">
            <Wizard mood="sleeping" className="mb-2 w-24" />
            <p className="text-xs leading-snug text-mute">Sem conexão. Você pode ler o que está neste computador.</p>
          </div>
        )}
        <div className="hidden px-3 pb-3 lg:block">{shelf.account && !isOffline && <StorageMeter key={shelf.entries.length} />}</div>
        <NavLink to="/download" title="Librio no celular" className={({ isActive }) => `${link(isActive)} max-md:hidden`}>
          <Smartphone aria-hidden="true" size={19} />
          <span className="max-lg:sr-only">No celular</span>
        </NavLink>
        <div className="flex items-center gap-1 md:max-lg:flex-col">
          <button
            type="button"
            aria-haspopup="menu"
            title="Conta e preferências"
            onClick={(event) => {
              const { left, top } = event.currentTarget.getBoundingClientRect();
              setMenu({ x: left, y: top - 8 });
            }}
            className={`${link(pathname === "/profile")} min-w-0 flex-1 md:max-lg:w-full`}
          >
            {known?.photo ? (
              <img src={known.photo} alt="" className="size-6 shrink-0 rounded-full object-cover" />
            ) : (
              <UserRound aria-hidden="true" size={19} className="shrink-0" />
            )}
            <span className="truncate max-lg:sr-only">{name}</span>
          </button>
          <IconButton
            label={theme === "dark" ? "Usar tema claro" : "Usar tema escuro"}
            icon={theme === "dark" ? Sun : Moon}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          />
        </div>
      </div>
      {menu && (
        <Menu
          label="Conta e preferências"
          anchor={menu}
          onClose={() => setMenu(undefined)}
          items={
            isGuest
              ? [
                  {
                    label: "Entrar ou criar conta",
                    icon: LogIn,
                    onSelect: () => {
                      leaveGuest();
                      navigate("/");
                    },
                  },
                ]
              : [
                  { label: "Perfil e segurança", icon: Settings, onSelect: () => navigate("/profile") },
                  {
                    label: shelf.refreshing ? "Atualizando…" : "Atualizar da nuvem",
                    icon: RefreshCw,
                    disabled: shelf.refreshing,
                    onSelect: () => void shelf.refresh(),
                  },
                  {
                    label: shelf.sync ? "Parar de sincronizar a leitura" : "Sincronizar a leitura",
                    icon: shelf.sync ? CloudOff : Plus,
                    onSelect: () =>
                      void shelf.setSync(!shelf.sync).then(() =>
                        notify({
                          text: shelf.sync
                            ? "Sua posição passa a ficar só neste aparelho."
                            : "Sua posição será compartilhada com o celular.",
                        }),
                      ),
                  },
                  {
                    label: "Sair da conta",
                    icon: LogOut,
                    danger: true,
                    separated: true,
                    onSelect: () =>
                      void signOut().catch((error: unknown) => notify({ text: errorText(error), tone: "error" })),
                  },
                ]
          }
        />
      )}
    </aside>
  );
}
