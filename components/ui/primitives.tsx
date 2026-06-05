import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

function cx(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function Button({
  className,
  variant = "default",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "primary" | "ghost";
}) {
  return <button className={cx("ui-button", `ui-button-${variant}`, className)} {...props} />;
}

export function Card({
  className,
  ...props
}: HTMLAttributes<HTMLElement>) {
  return <section className={cx("ui-card", className)} {...props} />;
}

export function CardHeader({
  eyebrow,
  title,
  action,
  children
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="ui-card-header">
      <div>
        {eyebrow ? <p className="ui-eyebrow">{eyebrow}</p> : null}
        <h3>{title}</h3>
        {children ? <p>{children}</p> : null}
      </div>
      {action ? <div className="ui-card-action">{action}</div> : null}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className
}: {
  children: ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger" | "info";
  className?: string;
}) {
  return <span className={cx("ui-badge", `ui-badge-${tone}`, className)}>{children}</span>;
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="ui-progress" aria-valuemax={100} aria-valuemin={0} aria-valuenow={value} role="progressbar">
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("ui-skeleton", className)} />;
}

export function ScrollArea({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx("ui-scroll-area", className)} {...props} />;
}

export function Tabs({
  tabs,
  active,
  onChange
}: {
  tabs: string[];
  active: string;
  onChange: (tab: string) => void;
}) {
  return (
    <div className="ui-tabs" role="tablist">
      {tabs.map((tab) => (
        <button aria-selected={tab === active} key={tab} onClick={() => onChange(tab)} role="tab" type="button">
          {tab}
        </button>
      ))}
    </div>
  );
}

export function Tooltip({
  label,
  children
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <span className="ui-tooltip">
      {children}
      <span role="tooltip">{label}</span>
    </span>
  );
}
