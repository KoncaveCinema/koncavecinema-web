"use client";

import { Clapperboard, Home, LifeBuoy, Settings, Ticket } from "lucide-react";

import {
  BottomTabs,
  NavTrail,
  type NavItem,
  type NavSection,
} from "@/components/console/console-nav";
import { SidebarNav } from "@/components/console/sidebar";

import { useGetMyTickets } from "@/api/tickets/tickets-api";
import { useSignedIn } from "@/features/auth/require-session";

/* The member dashboard's navigation, for the shared console shell. */

const AREA = "Dashboard";
const HOME = "/dashboard";

const home: NavItem = { href: HOME, label: "Home", icon: Home, exact: true };
const tickets: NavItem = { href: "/dashboard/tickets", label: "My tickets", icon: Ticket };
const support: NavItem = { href: "/support", label: "Support", icon: LifeBuoy };
const films: NavItem = { href: "/movies", label: "Browse films", icon: Clapperboard };
const settings: NavItem = { href: "/dashboard/settings", label: "Settings", icon: Settings };

/** The main section, with the count of passes and holds still to come on My tickets */
function useSections(): NavSection[] {
  const upcoming = useGetMyTickets({ when: "upcoming" }, useSignedIn());
  return [
    {
      title: "Dashboard",
      items: [home, { ...tickets, badge: upcoming.data?.meta.total }, support],
    },
    { title: "Koncave Cinema", items: [films] },
  ];
}

export function DashboardSidebar() {
  return <SidebarNav sections={useSections()} footer={[settings]} />;
}

export function DashboardTrail() {
  return <NavTrail area={AREA} homeHref={HOME} sections={useSections()} footer={[settings]} />;
}

export function DashboardTabs() {
  return <BottomTabs area={AREA} tabs={[home, tickets, { ...films, label: "Films" }, settings]} />;
}
