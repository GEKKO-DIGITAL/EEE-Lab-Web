import Link from "next/link";

import { LAB_ROLE_PLURAL, type LabRole, type PersonPublic } from "@eee/schemas";

import { PersonPhoto } from "@/components/shared/person-photo";
import { cn } from "@/lib/utils";

/**
 * One tier of the MRSL structure below the Executive Leadership (coordination or research
 * personnel). Every position is listed in the order of the lab's charter, so the structure reads
 * the same before anyone is appointed; holders appear as small linked chips once assigned.
 */
export function LabRoleTier({
  roles,
  holders,
  className,
}: {
  roles: readonly LabRole[];
  holders: Map<LabRole, PersonPublic[]>;
  className?: string;
}) {
  return (
    <ol className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3", className)}>
      {roles.map((role, i) => {
        const people = holders.get(role) ?? [];
        return (
          <li
            key={role}
            className="reveal glow-card bg-card flex flex-col gap-3 rounded-xl border p-4"
          >
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="num bg-accent text-accent-foreground grid size-6 shrink-0 place-items-center rounded-md text-xs font-semibold"
              >
                {i + 1}
              </span>
              <h3 className="font-display text-[15px] font-semibold leading-snug">
                {LAB_ROLE_PLURAL[role]}
              </h3>
            </div>
            {people.length ? (
              <ul className="flex flex-col gap-1.5">
                {people.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/people/${p.slug}`}
                      className="hover:bg-accent/60 -mx-1.5 flex items-center gap-2.5 rounded-md px-1.5 py-1 text-sm transition-colors"
                    >
                      <span className="relative block aspect-[4/5] w-7 shrink-0">
                        <PersonPhoto person={p} fill rounded="rounded" sizes="28px" />
                      </span>
                      <span className="min-w-0 truncate font-medium">{p.fullName}</span>
                      {p.batch ? (
                        <span className="num text-muted-foreground ml-auto shrink-0 text-xs">
                          Batch {p.batch}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-xs">To be announced</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
