import type { Metadata } from "next";
import { Mail, MapPin } from "lucide-react";

import { Container, PageHeader } from "@/components/shared/page-header";
import { ContactForm } from "@/features/contact/components/contact-form";
import { siteConfig } from "@/config/site";
import { SocialLinks } from "@/components/shared/social-links";
import { getSiteSettings } from "@/features/site/site.repo";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Contact",
  description:
    "Contact the Materials Research and Simulation Lab (MRSL), Department of Electrical and Electronic Engineering, International Islamic University Chittagong (IIUC).",
  path: "/contact",
});
export const revalidate = 3600;

export default async function ContactPage() {
  const s = await getSiteSettings();
  const address = s?.address || siteConfig.contact.address;
  const email = s?.contactEmail || siteConfig.contact.email;
  // const phone = s?.contactPhone || siteConfig.contact.phone;
  const facts = [
    { icon: MapPin, label: "Address", value: address },
    { icon: Mail, label: "Email", value: email, href: `mailto:${email}` },
    // {
    //   icon: Phone,
    //   label: "Phone",
    //   value: phone,
    //   href: phone ? `tel:${phone.replace(/\s+/g, "")}` : undefined,
    // },
  ].filter((f) => f.value);

  return (
    <Container className="flex flex-col gap-10 py-10 sm:py-14" size="lg">
      <PageHeader
        eyebrow="Get in touch"
        title="Contact the lab"
        description="Questions about joining the lab, research collaboration or alumni news: send a note and it reaches the lab admins."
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
                      <a href={f.href} className="hover:text-primary break-all hover:underline">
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
          <SocialLinks social={s?.social} />
          <div className="text-muted-foreground rounded-xl border border-dashed p-4 text-sm">
            Lab students and alumni: sign in to the portal to update your own profile.
          </div>
        </aside>
        <div className="relative">
          <ContactForm />
        </div>
      </div>
    </Container>
  );
}
