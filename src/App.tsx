import { ThemeProvider } from "@/components/ThemeProvider";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import CourseCreator from "./pages/CourseCreator";
import CourseEditor from "./pages/CourseEditor";
import LearnerView from "./pages/LearnerView";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";
import Analytics from "@/pages/Analytics";



const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <ThemeProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/create" element={<CourseCreator />} />
          <Route path="/course/:id/edit" element={<CourseEditor />} />
          <Route path="/learn/:shareId" element={<LearnerView />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />

        </Routes>
      </BrowserRouter>
      </ThemeProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
