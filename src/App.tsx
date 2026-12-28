import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";

import { AppShell } from "./components/AppShell";
import { DesktopTitleBar } from "./components/DesktopTitleBar";
import { Loading } from "./components/Loading";
import { AccountRoute, ProtectedRoute, PublicOnlyRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./contexts/AuthContext";
import { DesktopUpdateProvider } from "./contexts/DesktopUpdateContext";
import { useAuth } from "./contexts/useAuth";
import Login from "./pages/auth/LoginPage";
import Register from "./pages/auth/RegisterPage";
import ResetPassword from "./pages/auth/ResetPasswordPage";
import { loginPath } from "./pages/auth/loginPath";
import ErrorScreen from "./pages/error/ErrorScreen";
import Details from "./pages/library/DetailsPage";
import Library from "./pages/library/LibraryPage";
import Volumes from "./pages/library/VolumesPage";
import { VERSIONS_PATH } from "./services/releases";
import { ShelfProvider } from "./shelf/ShelfProvider";
import { useShelf } from "./shelf/shelfContext";
import { ToastProvider } from "./ui/Toasts";

const Read = lazy(() => import("./pages/reader/ReadPage"));
const Statistics = lazy(() => import("./pages/stats/StatisticsPage"));
const Profile = lazy(() => import("./pages/profile/ProfilePage"));
const Upload = lazy(() => import("./pages/library/UploadPage"));
// A apresentação é só do site: o app instalado abre direto na entrada e nem leva esses arquivos.
const Download =
  import.meta.env.VITE_ELECTRON_BUILD || window.librioDesktop
    ? lazy(() => import("./pages/download/DownloadPage"))
    : lazy(() => import("./pages/download/SiteDownload"));
const Landing = import.meta.env.VITE_ELECTRON_BUILD ? undefined : lazy(() => import("./pages/landing/LandingPage"));
const Versions = import.meta.env.VITE_ELECTRON_BUILD ? undefined : lazy(() => import("./pages/versions/VersionsPage"));

function LegacyReader({ prefix }: { prefix: "cloud" | "device" }) {
  const { bookId = "" } = useParams();
  return <Navigate to={`/read/${encodeURIComponent(`${prefix}:${bookId}`)}`} replace />;
}

/** Arquivo aberto pelo Explorador do Windows ("Abrir com Librio"). */
function OpenRequests() {
  const navigate = useNavigate();
  const { reload } = useShelf();
  const { accountId, isGuest, isLoading, enterAsGuest } = useAuth();
  const waiting = isLoading;
  const signedOut = !accountId && !isGuest;

  useEffect(() => {
    const desktop = window.librioDesktop;
    if (!desktop || waiting) return;
    const open = (id: string) => {
      if (signedOut) enterAsGuest();
      const replace = window.location.hash.startsWith("#/read/");
      void reload().then(() => navigate(`/read/${encodeURIComponent(`device:${id}`)}`, { replace }));
    };
    void desktop.takeOpenRequest().then((id) => id && open(id));
    return desktop.onOpenBook(open);
  }, [enterAsGuest, navigate, reload, signedOut, waiting]);
  return null;
}

export default function App() {
  const Router = window.librioDesktop ? HashRouter : BrowserRouter;
  const landing = Landing && !window.librioDesktop;
  const versions = Versions && !window.librioDesktop;
  return (
    <DesktopUpdateProvider>
      <AuthProvider>
        <ToastProvider>
          <ShelfProvider>
            <Router>
              <DesktopTitleBar />
              <OpenRequests />
              <Suspense fallback={<Loading />}>
                <Routes>
                  {landing && <Route path="/" element={<Landing />} />}
                  {versions && <Route path={VERSIONS_PATH} element={<Versions />} />}
                  <Route element={<PublicOnlyRoute />}>
                    <Route path={loginPath} element={<Login />} />
                    <Route path="/register" element={<Register />} />
                  </Route>
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route element={<ProtectedRoute />}>
                    <Route element={<AppShell />}>
                      <Route path="/library" element={<Library />} />
                      <Route path="/volumes" element={<Volumes />} />
                      <Route path="/series/:id" element={<Details kind="series" />} />
                      <Route path="/volume/:id" element={<Details kind="volume" />} />
                      <Route path="/work/:id" element={<Details kind="work" />} />
                      <Route path="/statistics" element={<Statistics />} />
                      <Route path="/download" element={<Download />} />
                      <Route element={<AccountRoute />}>
                        <Route path="/profile" element={<Profile />} />
                        <Route path="/upload" element={<Upload />} />
                      </Route>
                    </Route>
                    <Route path="/read/:key" element={<Read />} />
                    {/* Endereços de versões anteriores */}
                    <Route path="/dashboard" element={<Navigate to="/library" replace />} />
                    <Route path="/volumes/new" element={<Navigate to="/volumes" replace />} />
                    <Route path="/reader/:bookId" element={<LegacyReader prefix="cloud" />} />
                    <Route path="/local-reader/:bookId" element={<LegacyReader prefix="device" />} />
                  </Route>
                  <Route path="*" element={<ErrorScreen />} />
                </Routes>
              </Suspense>
            </Router>
          </ShelfProvider>
        </ToastProvider>
      </AuthProvider>
    </DesktopUpdateProvider>
  );
}
