"use client";

import type { ReactNode } from "react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type AcademicProfileTab = {
  id: string;
  label: string;
  count?: number;
  content: ReactNode;
};

/**
 * Underline tab bar for Advisory Board, Joint Director, and faculty profiles.
 * Receives only tabs that have content; defaults to the first populated tab.
 */
export function AcademicProfileTabs({ tabs }: { tabs: AcademicProfileTab[] }) {
  if (tabs.length === 0) return null;

  return (
    <Tabs defaultValue={tabs[0]!.id} className="flex flex-col gap-8">
      <div className="border-border -mx-1 overflow-x-auto overflow-y-hidden border-b px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <TabsList
          variant="line"
          className="h-auto w-max min-w-full justify-start gap-2 rounded-none p-0 sm:gap-5"
        >
          {tabs.map((tab) => (
            <TabsTrigger
              key={tab.id}
              value={tab.id}
              className="data-[state=active]:text-primary after:bg-primary flex-none rounded-none px-1.5 pb-3 pt-1 text-sm font-medium after:bottom-0 after:h-[2px]"
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && tab.count > 0 ? (
                <span className="num bg-muted text-muted-foreground rounded-full px-1.5 py-0.5 text-[11px] font-medium leading-none">
                  {tab.count}
                </span>
              ) : null}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {tabs.map((tab) => (
        <TabsContent key={tab.id} value={tab.id} className="mt-0">
          {tab.content}
        </TabsContent>
      ))}
    </Tabs>
  );
}
