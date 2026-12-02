import { lazy, Suspense } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Heart } from 'lucide-react';
import Index from './pages/Index';
import ErrorBoundary from './components/ErrorBoundary';

const AuthCallback = lazy(() => import('./pages/AuthCallback'));
const KakaoCallbackPage = lazy(() => import('./pages/KakaoCallbackPage'));
const AuthError = lazy(() => import('./pages/AuthError'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const DiagnosisPage = lazy(() => import('./pages/DiagnosisPage'));
const ResultPage = lazy(() => import('./pages/ResultPage'));
const ChatbotPage = lazy(() => import('./pages/ChatbotPage'));
const MyPage = lazy(() => import('./pages/MyPage'));
const ComparePage = lazy(() => import('./pages/ComparePage'));
const PricingPage = lazy(() => import('./pages/PricingPage'));
const PaymentSuccessPage = lazy(() => import('./pages/PaymentSuccessPage'));
const PaymentHistoryPage = lazy(() => import('./pages/PaymentHistoryPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const GiftTicketPage = lazy(() => import('./pages/GiftTicketPage'));
const NotFound = lazy(() => import('./pages/NotFound'));
const ServiceDetailPage = lazy(() => import('./pages/ServiceDetailPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const PromoPage = lazy(() => import('./pages/PromoPage'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminUserActivityPage = lazy(() => import('./pages/admin/AdminUserActivityPage'));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'));

const queryClient = new QueryClient();

const RouteFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-white via-pink-50/30 to-white">
    <div className="text-center">
      <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-pink-500 to-rose-400 flex items-center justify-center mx-auto mb-2.5 shadow-sm animate-pulse">
        <Heart className="w-5 h-5 text-white fill-white" />
      </div>
      <p className="text-xs font-semibold text-gray-400">화면을 불러오는 중...</p>
    </div>
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ErrorBoundary>
      <TooltipProvider>
        <Toaster />
        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/auth/kakao/callback" element={<KakaoCallbackPage />} />
              <Route path="/auth/error" element={<AuthError />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/diagnosis" element={<DiagnosisPage />} />
              <Route path="/result/:id" element={<ResultPage />} />
              <Route path="/chatbot" element={<ChatbotPage />} />
              <Route path="/my" element={<MyPage />} />
              <Route path="/mypage" element={<MyPage />} />
              <Route path="/compare" element={<ComparePage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/payment-success" element={<PaymentSuccessPage />} />
              <Route path="/payment-history" element={<PaymentHistoryPage />} />
              <Route path="/gift/:ticketId" element={<GiftTicketPage />} />
              <Route path="/service-detail" element={<ServiceDetailPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/promo" element={<PromoPage />} />
              <Route path="/campaign" element={<PromoPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              {/* Admin Routes */}
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboardPage />} />
                <Route path="users" element={<AdminUsersPage />} />
                <Route path="users/:userId/activity" element={<AdminUserActivityPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </ErrorBoundary>
  </QueryClientProvider>
);

export default App;
