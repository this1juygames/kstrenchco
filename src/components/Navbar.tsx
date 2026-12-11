import Link from "next/link";
import { ExternalLink } from "lucide-react";

const MAIN_WEBSITE_URL =
  process.env.NEXT_PUBLIC_MAIN_WEBSITE_URL || "https://kstrenchco.com";

export default function Navbar() {
  return (
    <div className="bg-slate-900 text-slate-200 border-b border-slate-800 px-4 py-2 text-xs">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="font-extrabold tracking-wide text-amber-400 hover:text-amber-300"
        >
          K.S. Trenchco Portal
        </Link>

        <a
          href={MAIN_WEBSITE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold text-slate-300 hover:text-white transition"
        >
          <span>K.S. Trenchco Website</span>
          <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
        </a>
      </div>
    </div>
  );
}
