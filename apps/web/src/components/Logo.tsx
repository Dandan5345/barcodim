import { Link } from "react-router-dom";

export function Logo() {
  return (
    <Link
      to="/"
      className="logo logo-v2"
      aria-label="Event Memories barcodim — זיכרונות מהאירוע"
    >
      <svg className="logo-symbol" viewBox="0 0 52 52" aria-hidden="true">
        <defs>
          <linearGradient id="logo-glass" x1="7" y1="4" x2="44" y2="49">
            <stop stopColor="#dff7ff" />
            <stop offset=".45" stopColor="#62cef9" />
            <stop offset="1" stopColor="#6c8cff" />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="48"
          height="48"
          rx="15"
          fill="url(#logo-glass)"
        />
        <path
          d="M15 19.5h4.2l2-3h9.6l2 3H37a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4v-11a4 4 0 0 1 4-4Z"
          fill="none"
          stroke="white"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M26 34.5s-7-4-7-8.2c0-3.5 4.5-4.8 7-1.6 2.5-3.2 7-1.9 7 1.6 0 4.2-7 8.2-7 8.2Z"
          fill="white"
        />
        <path
          d="M7.5 13V8h5M39.5 8h5v5M44.5 39v5h-5"
          fill="none"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
      <span className="logo-wordmark">
        <strong>
          Event Memories <em>barcodim</em>
        </strong>
        <small>זיכרונות מהאירוע • ברקודים</small>
      </span>
    </Link>
  );
}
