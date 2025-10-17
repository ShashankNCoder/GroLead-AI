import { Switch, Route, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Dashboard from "@/pages/dashboard";
import NotFound from "@/pages/not-found";
import AuthPage from "@/pages/auth";
import { useEffect, useState } from "react";
import axios from "axios";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";

// Create a new QueryClient instance
const queryClient = new QueryClient();

function Router() {
  const { user, loading } = useAuth();
  const [location, setLocation] = useLocation();

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  return (
    <Switch>
      <Route path="/auth" component={AuthPage} />
      <Route path="/dashboard/:tab?/:subTab?" component={({ params }) => {
        if (!user) {
          setLocation('/auth');
          return null;
        }
        return <Dashboard params={params as any} />
      }} />
      <Route path="/" component={() => {
        setLocation(user ? "/dashboard" : "/auth");
        return null;
      }} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
