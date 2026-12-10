import { atLeast, can, isRouteDisabled, type Permission, type Role } from "@eee/rbac";

export type NavItem = {
  label: string;
  href: string;
  description?: string;
  /** Lucide icon name (resolved in the component). */
  icon?: string;
  children?: NavItem[];
};

export const PUBLIC_NAV: NavItem[] = [
  { label: "Leadership", href: "/leadership", icon: "landmark" },
  {
    label: "People",
    href: "/people",
    children: [
      {
        label: "Supervisors",
        href: "/people/teachers",
        description: "The faculty who direct and supervise lab work",
        icon: "graduation-cap",
      },
      {
        label: "Running students",
        href: "/people/students",
        description: "Lab students by supervisor and thesis team",
        icon: "users",
      },
      {
        label: "Alumni",
        href: "/people/alumni",
        description: "Where lab alumni went next",
        icon: "briefcase",
      },
      {
        label: "Mentors",
        href: "/people/mentors",
        description: "Senior alumni guiding MRSL researchers",
        icon: "award",
      },
    ],
  },
  { label: "Research", href: "/research", icon: "flask-conical" },
  { label: "Publications", href: "/papers", icon: "book-open" },
  { label: "Achievements", href: "/achievements", icon: "trophy" },
  { label: "News", href: "/news", icon: "newspaper" },
  { label: "Contact", href: "/contact", icon: "mail" },
];

export const FOOTER_NAV: { heading: string; items: NavItem[] }[] = [
  {
    heading: "The lab",
    items: [
      { label: "Leadership", href: "/leadership" },
      { label: "Research areas", href: "/research" },
      { label: "Supervisors", href: "/people/teachers" },
      { label: "Publications", href: "/papers" },
      { label: "Achievements", href: "/achievements" },
    ],
  },
  {
    heading: "Community",
    items: [
      { label: "Running students", href: "/people/students" },
      { label: "Alumni", href: "/people/alumni" },
      { label: "Mentors", href: "/people/mentors" },
    ],
  },
  {
    heading: "Connect",
    items: [
      { label: "News & notices", href: "/news" },
      { label: "Contact", href: "/contact" },
      { label: "Member portal", href: "/portal" },
    ],
  },
];

export type PortalNavItem = {
  label: string;
  href: string;
  icon: string;
  /** Shown only when the role holds this permission (if set). */
  permission?: Permission;
  /** Explicit role allow-list (e.g. Student/Alumni/Teacher only, excluding Admin). */
  roles?: Role[];
  /** Exact-match highlighting (for index routes). */
  exact?: boolean;
  badgeKey?:
    | "pendingRegistrations"
    | "pendingGraduations"
    | "pendingSupervisorRequests"
    | "pendingPaperReviews"
    | "unreadMessages"
    | "reviewQueue";
};

export type PortalNavGroup = { heading: string; items: PortalNavItem[]; minRole?: Role };

/** Progressive disclosure: groups appear as the role allows. */
export const PORTAL_NAV: PortalNavGroup[] = [
  {
    heading: "Overview",
    items: [
      {
        label: "Dashboard",
        href: "/portal",
        icon: "layout-dashboard",
        // teacher commented out of product roles for this release
        roles: ["student", "alumni", "admin"],
        exact: true,
      },
      {
        label: "My profile",
        href: "/portal/profile",
        icon: "user-round",
        permission: "profile:edit-own",
      },
      {
        label: "Directory",
        href: "/portal/directory",
        icon: "users",
        permission: "directory:view-members",
        // Hidden from student and alumni; admin keeps the member directory.
        roles: ["admin", "superadmin", "masteradmin"],
      },
    ],
  },
  {
    heading: "Activity",
    items: [
      {
        label: "Notifications",
        href: "/portal/notifications",
        icon: "bell",
        roles: ["student", "alumni"],
      },
      { label: "Events", href: "/portal/events", icon: "calendar", permission: "events:register" },
      {
        label: "News & notices",
        href: "/portal/news",
        icon: "newspaper",
        permission: "news:view-members",
      },
      {
        label: "My papers",
        href: "/portal/papers",
        icon: "book-open",
        roles: ["student", "alumni"],
        permission: "papers:create",
      },
      {
        label: "My projects",
        href: "/portal/projects",
        icon: "flask-conical",
        permission: "projects:submit",
      },
      {
        label: "Opportunities",
        href: "/portal/opportunities",
        icon: "briefcase",
        permission: "opportunities:apply",
      },
    ],
  },
  // Teacher role (and /portal/teach/*) commented out for this release.
  // {
  //   heading: "Teaching",
  //   minRole: "teacher",
  //   items: [
  //     {
  //       label: "Project reviews",
  //       href: "/portal/teach/reviews",
  //       icon: "clipboard-check",
  //       permission: "projects:review",
  //       badgeKey: "reviewQueue",
  //     },
  //     {
  //       label: "My papers",
  //       href: "/portal/teach/papers",
  //       icon: "book-open",
  //       permission: "papers:create",
  //     },
  //     {
  //       label: "My events",
  //       href: "/portal/teach/events",
  //       icon: "calendar-plus",
  //       permission: "events:create",
  //     },
  //   ],
  // },
  {
    heading: "Administration",
    minRole: "admin",
    items: [
      { label: "Admin overview", href: "/portal/admin", icon: "gauge", exact: true },
      {
        label: "Registrations",
        href: "/portal/admin/registrations",
        icon: "user-check",
        permission: "registrations:review",
        badgeKey: "pendingRegistrations",
      },
      {
        label: "Graduation requests",
        href: "/portal/admin/graduations",
        icon: "graduation-cap",
        permission: "registrations:review",
        badgeKey: "pendingGraduations",
      },
      {
        label: "People",
        href: "/portal/admin/people",
        icon: "contact",
        permission: "people:edit",
        badgeKey: "pendingSupervisorRequests",
      },
      {
        label: "Papers",
        href: "/portal/admin/papers",
        icon: "book-open",
        permission: "papers:edit-any",
        badgeKey: "pendingPaperReviews",
      },
      {
        label: "Events",
        href: "/portal/admin/events",
        icon: "calendar",
        permission: "events:edit-any",
      },
      { label: "News", href: "/portal/admin/news", icon: "newspaper", permission: "news:publish" },
      {
        label: "Projects",
        href: "/portal/admin/projects",
        icon: "flask-conical",
        permission: "projects:delete",
      },
      {
        label: "Achievements",
        href: "/portal/admin/achievements",
        icon: "award",
        permission: "achievements:manage",
      },
      {
        label: "Gallery",
        href: "/portal/admin/gallery",
        icon: "image",
        permission: "gallery:manage",
      },
      {
        label: "Opportunities",
        href: "/portal/admin/opportunities",
        icon: "briefcase",
        permission: "opportunities:moderate",
      },
      {
        label: "Inbox",
        href: "/portal/admin/inbox",
        icon: "inbox",
        permission: "inbox:view",
        badgeKey: "unreadMessages",
      },
      {
        label: "Accounts & roles",
        href: "/portal/admin/accounts",
        icon: "shield-check",
        permission: "accounts:view",
      },
      {
        label: "Activity log",
        href: "/portal/admin/activity",
        icon: "scroll-text",
        permission: "audit:view",
      },
    ],
  },
  {
    heading: "System",
    minRole: "admin",
    items: [
      {
        label: "Invitations",
        href: "/portal/admin/invites",
        icon: "mail-plus",
        permission: "invites:create",
      },
      {
        label: "Research areas",
        href: "/portal/admin/research-areas",
        icon: "network",
        permission: "research:manage",
      },
      {
        label: "Site settings",
        href: "/portal/admin/settings",
        icon: "settings",
        permission: "settings:edit",
      },
      {
        label: "Data & export",
        href: "/portal/admin/system",
        icon: "database",
        permission: "data:export",
      },
    ],
  },
];

/** Filters PORTAL_NAV for a role: hides groups below minRole and items without permission or role match. */
export function visibleNav(role: Role): PortalNavGroup[] {
  return PORTAL_NAV.map((g) => ({
    ...g,
    items: g.items.filter(
      (i) =>
        !isRouteDisabled(i.href) &&
        (i.roles ? i.roles.includes(role) : true) &&
        (i.permission ? can(role, i.permission) : true),
    ),
  })).filter((g) => g.items.length > 0 && (g.minRole ? atLeast(role, g.minRole) : true));
}
