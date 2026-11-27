import type { Metadata } from "next";
import { Clock, Mail, MapPin, Phone } from "lucide-react";

import { Container, PageHeader } from "@/components/shared/page-header";
import { ContactForm } from "@/features/contact/components/contact-form";
import { siteConfig } from "@/config/site";
import { getSiteSettings } from "@/features/site/site.repo";

export const metadata: Metadata = {
  title: "Contact",
  description: "Reach the department office, admissions and research groups.",
};
export const revalidate = 600;

export default async function ContactPage() {
  const s = await getSiteSettings();
  const address = s?.address || siteConfig.contact.address;
  const email = s?.contactEmail || siteConfig.contact.email;
  const phone = s?.contactPhone || siteConfig.contact.phone;
  const facts = [
    { icon: MapPin, label: "Address", value: address },
    { icon: Mail, label: "Email", value: email, href: `mailto:${email}` },
    {
      icon: Phone,
      label: "Phone",
      value: phone,
      href: phone ? `tel:${phone.replace(/\s+/g, "")}` : undefined,
    },
    { icon: Clock, label: "Office hours", value: "Sunday – Thursday, 9:00 – 17:00" },
  ].filter((f) => f.value);

  return (
    <Container className="flex flex-col gap-10 py-10 sm:py-14" size="lg">
      <PageHeader
        eyebrow="Get in touch"
        title="Contact the department"
        description="Questions about admissions, collaboration, alumni events or anything else — send a note and the office will route it to the right person."
      />
      <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
        <aside className="flex flex-col gap-5">
          <dl className="flex flex-col gap-4">
            {facts.map((f) => (
              <div key={f.label} className="flex gap-3">
                <span className="bg-accent text-accent-foreground mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md">
                  <f.icon className="size-4" />
                </span>
                <div className="flex min-w-0 flex-col">
                  <dt className="text-muted-foreground text-xs uppercase tracking-wide">
                    {f.label}
                  </dt>
                  <dd className="text-sm">
                    {f.href ? (
                      <a href={f.href} className="hover:text-primary hover:underline">
                        {f.value}
                      </a>
                    ) : (
                      f.value
                    )}
                  </dd>
                </div>
              </div>
            ))}
          </dl>
          <div className="text-muted-foreground rounded-xl border border-dashed p-4 text-sm">
            Students and alumni: once signed in, use the portal for transcript requests, profile
            updates and event registration — it reaches the office faster.
          </div>
        </aside>
        <div className="relative">
          <ContactForm />
        </div>
      </div>
    </Container>
  );
}
