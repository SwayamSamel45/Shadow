import Link from "next/link";
import { Activity, ArrowLeft, ShieldCheck } from "lucide-react";

export function AppHeader({
  eyebrow,
  runStatus,
  backHref
}: {
  eyebrow?: string;
  runStatus?: string;
  backHref?: string;
}) {
  return (
    <header className="topbar">
      <div className="brand">
        {backHref ? (
          <Link className="icon-link" href={backHref} aria-label="Go back">
            <ArrowLeft size={18} />
          </Link>
        ) : (
          <div className="brand-mark" aria-hidden="true">
            <ShieldCheck size={20} />
          </div>
        )}
        <div>
          <h1 className="brand-name">Shadow</h1>
          <p className="brand-subtitle">{eyebrow ?? "Guarded adversarial runs for staging web apps"}</p>
        </div>
      </div>
      {runStatus ? (
        <span className="status-pill">
          <Activity size={16} />
          {runStatus}
        </span>
      ) : null}
    </header>
  );
}
