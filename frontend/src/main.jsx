import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { AuthProvider } from "./contexts/AuthContext";
import { CartProvider } from "./contexts/CartContext";
import { LiveLocationProvider } from "./contexts/LiveLocationContext";
import { LanguageProvider } from "./contexts/LanguageContext";
import { SupportChatProvider } from "./components/support/SupportChatContext";
import App from "./App";
import "./styles.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <AuthProvider>
          <LiveLocationProvider>
            <CartProvider>
              <SupportChatProvider>
                <BrowserRouter><App /><Toaster position="top-right" toastOptions={{ duration: 3500 }} /></BrowserRouter>
              </SupportChatProvider>
            </CartProvider>
          </LiveLocationProvider>
        </AuthProvider>
      </LanguageProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
