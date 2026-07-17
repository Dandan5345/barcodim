import { ArrowLeft, Images, ShieldCheck } from "lucide-react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { useAuth } from "../hooks/useAuth";

export function LoginPage() {
  const { user, login, error, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination =
    (location.state as { from?: string } | null)?.from ?? "/dashboard";
  useEffect(() => {
    if (user) void navigate(destination, { replace: true });
  }, [destination, navigate, user]);
  if (user) return <Navigate to={destination} replace />;
  return (
    <main className="auth-page">
      <section className="auth-card">
        <span className="auth-illustration">
          <Images />
        </span>
        <span className="eyebrow">ברוכים הבאים</span>
        <h1>הזיכרונות מתחילים כאן</h1>
        <p>התחברו כדי ליצור אירוע, להפיק QR ולנהל את הגלריה שלכם.</p>
        <button
          className="button google large full"
          type="button"
          onClick={() => void login()}
          disabled={loading}
        >
          <span className="google-g">G</span> המשך עם Google <ArrowLeft />
        </button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <small className="secure-note">
          <ShieldCheck size={15} /> ההתחברות מזהה אתכם בלבד. חיבור Drive נעשה
          בנפרד ובהסכמה.
        </small>
      </section>
    </main>
  );
}
