import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppHeader } from "./components/AppHeader";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { NewEventPage } from "./pages/NewEventPage";
import { ManageEventPage } from "./pages/ManageEventPage";
import { PublicEventPage } from "./pages/PublicEventPage";
import { PrivacyPage, TermsPage } from "./pages/LegalPages";

function WithHeader({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppHeader />
      {children}
    </>
  );
}

export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route
          path="/"
          element={
            <WithHeader>
              <LandingPage />
            </WithHeader>
          }
        />
        <Route
          path="/login"
          element={
            <WithHeader>
              <LoginPage />
            </WithHeader>
          }
        />
        <Route
          path="/privacy"
          element={
            <WithHeader>
              <PrivacyPage />
            </WithHeader>
          }
        />
        <Route
          path="/terms"
          element={
            <WithHeader>
              <TermsPage />
            </WithHeader>
          }
        />
        <Route element={<ProtectedRoute />}>
          <Route
            path="/dashboard"
            element={
              <WithHeader>
                <DashboardPage />
              </WithHeader>
            }
          />
          <Route
            path="/dashboard/events/new"
            element={
              <WithHeader>
                <NewEventPage />
              </WithHeader>
            }
          />
          <Route
            path="/dashboard/events/:eventId"
            element={
              <WithHeader>
                <ManageEventPage />
              </WithHeader>
            }
          />
        </Route>
        <Route path="/e/:slug" element={<PublicEventPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
