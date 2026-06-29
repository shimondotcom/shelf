import { Suspense, lazy } from 'react';
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import Home from './pages/Home';

// Lazy-load the rest so first-time visitors only download the landing page bundle.
const PublicLibrary = lazy(() => import('./pages/PublicLibrary'));
const ShelfPage = lazy(() => import('./pages/ShelfPage'));
const BookPage = lazy(() => import('./pages/BookPage'));
const ScanQR = lazy(() => import('./pages/ScanQR'));
const SearchResults = lazy(() => import('./pages/SearchResults'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Profile = lazy(() => import('./pages/Profile'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Admin = lazy(() => import('./pages/Admin'));
const Friends = lazy(() => import('./pages/Friends'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const ExtensionResponse = lazy(() => import('./pages/ExtensionResponse'));
const Welcome = lazy(() => import('./pages/Welcome'));
const MakeAvailable = lazy(() => import('./pages/MakeAvailable'));

const PageLoader = () => (
  <div className="fixed inset-0 flex items-center justify-center">
    <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
  </div>
);

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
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

  // Render the main app
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/library/:libraryId" element={<PublicLibrary />} />
        <Route path="/shelf/:username/:locationSlug" element={<ShelfPage />} />
        <Route path="/shelf/:username" element={<ShelfPage />} />
        <Route path="/book/:bookId" element={<BookPage />} />
        <Route path="/scan/:qrId" element={<ScanQR />} />
        <Route path="/search" element={<SearchResults />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/friends" element={<Friends />} />
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="/welcome" element={<Welcome />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/extension/:extensionId/:action" element={<ExtensionResponse />} />
        <Route path="/make-available/:bookId" element={<MakeAvailable />} />
        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </Suspense>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App