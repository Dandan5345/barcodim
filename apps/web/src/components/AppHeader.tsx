import { LogOut } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { Logo } from "./Logo";

export function AppHeader() {
  const { user, logout } = useAuth();
  return (
    <header className="app-header">
      <div className="shell header-inner">
        <Logo />
        <nav aria-label="ניווט ראשי">
          {user ? (
            <>
              <Link to="/dashboard">האירועים שלי</Link>
              <button
                className="button ghost small"
                type="button"
                onClick={() => void logout()}
              >
                <LogOut size={17} /> התנתקות
              </button>
            </>
          ) : (
            <Link className="button ghost small" to="/login">
              התחברות
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
