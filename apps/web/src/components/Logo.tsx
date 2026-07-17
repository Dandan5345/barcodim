import { Aperture } from "lucide-react";
import { Link } from "react-router-dom";

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Event Memories — דף הבית">
      <span className="logo-mark">
        <Aperture size={22} />
      </span>
      <span>Event Memories</span>
    </Link>
  );
}
