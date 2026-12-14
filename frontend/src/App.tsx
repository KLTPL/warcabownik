import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toast } from "@base-ui/react/toast";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { I18nProvider } from "./context/I18nContext";
import { Layout } from "./components/Layout";
import { Toaster } from "./components/Toaster";
import { Home } from "./pages/Home";
import { Auth } from "./pages/Auth";
import { Game } from "./pages/Game";
import { GameHistory } from "./pages/GameHistory";
import { OAuthSuccess } from "./pages/OAuthSuccess";
import { TwoFactor } from "./pages/TwoFactor";
import { Security } from "./pages/Security";
import { Friends } from "./pages/Friends";
import { AddFriend } from "./pages/AddFriend";
import { PlayInvite } from "./pages/PlayInvite";
import { FindMatch } from "./pages/FindMatch";

export default function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <Toast.Provider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<Layout />}>
                  <Route index element={<Home />} />
                  <Route path="auth" element={<Auth />} />
                  <Route path="auth/2fa" element={<TwoFactor />} />
                  <Route path="security" element={<Security />} />
                  <Route path="oauth-success" element={<OAuthSuccess />} />
                  <Route path="game/:id" element={<Game />} />
                  <Route path="history" element={<GameHistory />} />
                  <Route path="friends" element={<Friends />} />
                  <Route path="friends/add/:username" element={<AddFriend />} />
                  <Route path="play/match" element={<FindMatch />} />
                  <Route path="play/:inviteId" element={<PlayInvite />} />
                </Route>
              </Routes>
            </BrowserRouter>
            <Toaster />
          </Toast.Provider>
        </AuthProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
