import { Suspense, lazy, useEffect } from 'react';
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import PageTransition from '@/components/PageTransition';
import { ConfirmDialogProvider } from '@/components/ConfirmDialogProvider';
import Home from './pages/Home';
import LanguageToggle from "@/components/LanguageToggle";
import AppShell from '@/components/AppShell';
import { loadDashboard, preloadDashboard } from '@/lib/preload';
import { onWaitlist } from '@/lib/waitlist';

preloadDashboard();

// Lazy-load the rest so first-time visitors only download the landing page bundle.
const PublicLibrary = lazy(() => import('./pages/PublicLibrary'));
const ShelfPage = lazy(() => import('./pages/ShelfPage'));
const BookPage = lazy(() => import('./pages/BookPage'));
const StickerPage = lazy(() => import('./pages/StickerPage'));
const TelAviv = lazy(() => import('./pages/TelAviv'));
const ScanQR = lazy(() => import('./pages/ScanQR'));
const Analytics = lazy(() => import('./pages/Analytics'));
const loadProfile = () => import('./pages/Profile');
const Profile = lazy(loadProfile);
const AgentSim = lazy(() => import('./pages/AgentSim'));
const AuthLink = lazy(() => import('./pages/AuthLink'));
const Borrow = lazy(() => import('./pages/Borrow'));
const ConnectWhatsApp = lazy(() => import('./pages/ConnectWhatsApp'));
const Dashboard = lazy(loadDashboard);
const Admin = lazy(() => import('./pages/Admin'));
const loadFriends = () => import('./pages/Friends');
const Friends = lazy(loadFriends);
const ExtensionResponse = lazy(() => import('./pages/ExtensionResponse'));
const Welcome = lazy(() => import('./pages/Welcome'));
const MakeAvailable = lazy(() => import('./pages/MakeAvailable'));
const Unsubscribe = lazy(() => import('./pages/Unsubscribe'));
const GuestLoanResponse = lazy(() => import('./pages/GuestLoanResponse'));
const loadGroups = () => import('./pages/Groups');
const Groups = lazy(loadGroups);
const GroupPage = lazy(() => import('./pages/GroupPage'));
const GroupQr = lazy(() => import('./pages/GroupQr'));
const GroupInvite = lazy(() => import('./pages/GroupInvite'));
const Login = lazy(() => import('./pages/Login'));
const Privacy = lazy(() => import('./pages/Privacy'));
const HowItWorks = lazy(() => import('./pages/HowItWorks'));
const Watch = lazy(() => import('./pages/Watch'));
const Bookcases = lazy(() => import('./pages/Bookcases'));
const Terms = lazy(() => import('./pages/Terms'));
const Plan = lazy(() => import('./pages/Plan'));
const Deposit = lazy(() => import('./pages/Deposit'));
const ActivateStickers = lazy(() => import('./components/admin/ActivateStickers'));
const ConnectAssistant = lazy(() => import('./components/admin/ConnectAssistant'));
const Waitlist = lazy(() => import('./pages/Waitlist'));

// The pages someone on the waitlist can still open. Everything else shows the waitlist.
const OPEN_TO_ALL = /^\/(?:how|watch|bookcases|privacy|terms|plan|pricing|login|auth|connect-whatsapp|unsubscribe|guest-loan|group-invite|shelf|s|b|tlv)(?:\/|$)/i;

const PageLoader = () => (
  <div className="fixed inset-0 flex items-center justify-center">
    <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin"></div>
  </div>
);

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, isAuthenticated, user } = useAuth();
  const { pathname } = useLocation();

  // The other pages in the menu, once this one has had time to load, so they open at once.
  useEffect(() => {
    if (!isAuthenticated) return;
    const timer = setTimeout(() => {
      [loadDashboard, loadFriends, loadGroups, loadProfile].forEach((load) => load().catch(() => {}));
    }, 3000);
    return () => clearTimeout(timer);
  }, [isAuthenticated]);

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors.
  // Note: we do NOT auto-redirect to login on 'auth_required' — this app has a
  // public landing page (and other public routes) that must render for logged-out
  // visitors. Protected pages (e.g. Dashboard) handle their own login redirect.
  if (authError && authError.type === 'user_not_registered') {
    return <UserNotRegisteredError />;
  }

  if (onWaitlist(user) && !OPEN_TO_ALL.test(pathname)) return <Suspense fallback={<PageLoader />}><Waitlist /></Suspense>;

  // Render the main app
  return (
    <div className="safe-top">
      <AppShell>
        <Suspense fallback={<PageLoader />}>
          <AnimatedRoutes />
        </Suspense>
      </AppShell>
    </div>
  );
};

const wrap = (el) => <PageTransition>{el}</PageTransition>;

// These used to be sections of the homepage. Old links to them still work.
const MOVED_SECTIONS = {
  "#how": "/how", "#dewey": "/how#dewey", "#features": "/how", "#faq": "/how#faq", "#open-source": "/how#faq", "#pricing": "/plan",
};

const AnimatedRoutes = () => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  return (
    <Routes location={location} key={/^\/bookcases(\/|$)/i.test(location.pathname) ? "/bookcases" : location.pathname}>
      {/* Signed-in people go straight to their books, without the landing page showing first. */}
      <Route path="/" element={
        MOVED_SECTIONS[location.hash] ? <Navigate to={MOVED_SECTIONS[location.hash]} replace />
          : isAuthenticated ? <Navigate to="/dashboard" replace />
            : wrap(<Home />)
      } />
      <Route path="/how" element={wrap(<HowItWorks />)} />
      <Route path="/watch/:lang?" element={wrap(<Watch />)} />
      {/* Printed on signs at the bookcases, so this address can't change. One element for both, so the
          map stays when someone opens a bookcase. */}
      <Route path="/bookcases/:id?" element={wrap(<Bookcases />)} />
      <Route path="/login" element={wrap(<Login />)} />
      <Route path="/privacy" element={wrap(<Privacy />)} />
      <Route path="/terms" element={wrap(<Terms />)} />
      <Route path="/plan" element={wrap(<Plan />)} />
      <Route path="/pricing" element={wrap(<Plan />)} />
      <Route path="/dashboard" element={wrap(<Dashboard />)} />
      <Route path="/library/:libraryId" element={wrap(<PublicLibrary />)} />
      <Route path="/shelf/:username/:locationSlug" element={wrap(<ShelfPage />)} />
      <Route path="/shelf/:username" element={wrap(<ShelfPage />)} />
      <Route path="/book/:bookId" element={wrap(<BookPage />)} />
      <Route path="/scan/:qrId" element={wrap(<><LanguageToggle className="absolute top-3 end-3 z-10" /><ScanQR /></>)} />
      <Route path="/b/:code" element={wrap(<StickerPage />)} />
      <Route path="/tlv" element={wrap(<TelAviv />)} />
      <Route path="/analytics" element={wrap(<Analytics />)} />
      <Route path="/admin" element={wrap(<Admin />)} />
      <Route path="/admin/stickers" element={wrap(<ActivateStickers />)} />
      <Route path="/friends" element={wrap(<Friends />)} />
      <Route path="/welcome" element={wrap(<Welcome />)} />
      <Route path="/profile" element={wrap(<Profile />)} />
      <Route path="/agent-sim" element={wrap(<AgentSim />)} />
      <Route path="/s/:id" element={wrap(<Borrow />)} />
      <Route path="/auth/link" element={wrap(<AuthLink />)} />
      <Route path="/oauth/authorize" element={wrap(<ConnectAssistant />)} />
      <Route path="/connect-whatsapp" element={wrap(<ConnectWhatsApp />)} />
      <Route path="/extension/:extensionId/:action" element={wrap(<ExtensionResponse />)} />
      <Route path="/make-available/:bookId" element={wrap(<MakeAvailable />)} />
      <Route path="/unsubscribe/:token" element={wrap(<Unsubscribe />)} />
      <Route path="/guest-loan/:token" element={wrap(<GuestLoanResponse />)} />
      <Route path="/deposit/:depositId" element={wrap(<Deposit />)} />
      <Route path="/groups" element={wrap(<Groups />)} />
      <Route path="/groups/:groupId" element={wrap(<GroupPage />)} />
      <Route path="/groups/:groupId/qr" element={wrap(<GroupQr />)} />
      <Route path="/group-invite/:token" element={wrap(<GroupInvite />)} />
      <Route path="*" element={wrap(<PageNotFound />)} />
    </Routes>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <ConfirmDialogProvider>
          <Router>
            <AuthenticatedApp />
          </Router>
          <Toaster />
        </ConfirmDialogProvider>
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App