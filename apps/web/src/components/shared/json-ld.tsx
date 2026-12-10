import { serializeJsonLd } from "@/lib/seo";

/** Renders a safe JSON-LD structured-data script block (non-executable data; CSP-safe). */
export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
