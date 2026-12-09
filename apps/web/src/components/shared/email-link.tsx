import { cn } from "@/lib/utils";

/**
 * Renders an email so edge email-obfuscation (e.g. Cloudflare) is less likely to
 * rewrite the HTML and break React hydration. Visible text splits around `@`.
 */
export function EmailLink({
  address,
  className,
  children,
}: {
  address: string;
  className?: string;
  /** Optional visible label; defaults to the address with a split `@`. */
  children?: React.ReactNode;
}) {
  const trimmed = address.trim();
  const at = trimmed.indexOf("@");
  const label =
    children ??
    (at > 0 ? (
      <>
        {trimmed.slice(0, at)}
        <span aria-hidden="true">&#64;</span>
        <span className="sr-only">@</span>
        {trimmed.slice(at + 1)}
      </>
    ) : (
      trimmed
    ));
  return (
    <a href={`mailto:${trimmed}`} className={cn(className)}>
      {label}
    </a>
  );
}
