import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEffect } from "react";
import { useAuth } from "./hooks/useAuth";
import { useSettings } from "./lib/settings";

const Index = lazy(() => import("./pages/Index"));
const Rooms = lazy(() => import("./pages/Rooms"));
const Drive = lazy(() => import("./pages/Drive"));
const History = lazy(() => import("./pages/History"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Auth = lazy(() => import("./pages/Auth"));

const Gate = ({ children }: { children: React.ReactNode }) => {
  const { session, loading } = useAuth();
  if (loading) return <div className="min-h-screen" />;
  if (!session) return <Auth />;
  return <>{children}</>;
};

/** Applies the per-device "larger text" setting to the whole app. */
const TextScale = () => {
  const { settings } = useSettings();
  useEffect(() => { document.documentElement.style.fontSize = settings.largeText ? "112.5%" : ""; }, [settings.largeText]);
  return null;
};

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <TextScale />
      <Toaster />
      <Sonner position="top-center" offset={84} mobileOffset={84} duration={3500} />
      <BrowserRouter>
        <Gate>
        <Suspense fallback={<div className="min-h-screen" />}>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/rooms" element={<Rooms />} />
            <Route path="/drive/:code" element={<Drive />} />
            <Route path="/history" element={<History />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        </Gate>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
