import type { Metadata } from "next";

import type { SiteSettings } from "@eee/schemas";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { siteConfig } from "@/config/site";
import { SettingsForm } from "@/features/site/components/settings-form";
import { getSiteSettingsFresh } from "@/features/site/site.repo";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Site settings" };

const DEFAULTS: SiteSettings = {
  name: siteConfig.name,
  shortName: siteConfig.shortName,
  tagline: siteConfig.tagline,
  heroTitle: "Materials Research and Simulation Lab",
  heroSubtitle: siteConfig.description,
  contactEmail: siteConfig.contact.email,
  contactPhone: siteConfig.contact.phone,
  address: siteConfig.contact.address,
  social: {
    facebook: siteConfig.social.facebook,
    linkedin: siteConfig.social.linkedin,
    youtube: siteConfig.social.youtube,
    twitter: "",
  },
  features: { publicSignUp: true, opportunities: true, gallery: true, projectsShowcase: true },
  about: { title: "", body: "", established: "", tools: [] },
  partners: [],
};

export default async function SettingsPage() {
  await requirePermission("settings:edit");
  const settings = (await getSiteSettingsFresh()) ?? DEFAULTS;
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PortalPageHeader
        title="Site settings"
        description="Public copy, contact details and feature switches. Changes go live without a deploy."
      />
      <SettingsForm settings={settings} />
    </div>
  );
}
