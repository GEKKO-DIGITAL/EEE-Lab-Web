import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock3 } from "lucide-react";

import { homeFor } from "@eee/rbac";

import { CircuitGrid } from "@/components/eee/circuit-grid";
import { LatticeLoader } from "@/components/eee/lattice-loader";
import { MaterialsWatermark } from "@/components/eee/materials-watermark";
import { Waveform } from "@/components/eee/waveform";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CompleteSignUpForm } from "@/features/auth/components/complete-sign-up-form";
import { ProofUpload } from "@/features/registrations/components/proof-upload";
import { requireUser } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Awaiting approval" };

export default async function PendingPage() {
  const user = await requireUser();
  if (user.role !== "pending") redirect(homeFor(user.role));
  const incomplete = !user.requestedRole;

  return (
    // Same lattice backdrop as the sign-in / sign-up pages: PCB dot grid, a faint waveform band
    // and the materials watermark, all behind the content.
    <div className="relative isolate min-h-[calc(100dvh-3.5rem)] overflow-hidden">
      <CircuitGrid />
      <div
        aria-hidden="true"
        className="text-trace/25 pointer-events-none absolute inset-x-0 bottom-10 -z-10 h-24 [mask-image:linear-gradient(90deg,transparent,#000_20%,#000_80%,transparent)]"
      >
        <Waveform kind="sine" grid className="h-full" />
      </div>
      <MaterialsWatermark className="right-6 top-10 hidden h-36 w-auto md:block" />
      <div className="mx-auto flex w-full max-w-xl flex-col gap-8 px-6 pb-36 pt-12 sm:pb-40 sm:pt-20">
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="bg-primary/10 text-primary flex size-12 items-center justify-center rounded-full">
            <Clock3 className="size-6" />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight">
            {incomplete ? "One more step" : "Your request is being reviewed"}
          </h1>
          <p className="text-muted-foreground max-w-md text-pretty">
            {incomplete
              ? "Tell us who you are so a department admin can match you to the records and approve your account."
              : "A department admin will verify your details against the records and assign your role. This usually takes a day or two. We'll email you when it's done."}
          </p>
        </div>

        {incomplete ? (
          <CompleteSignUpForm defaultName={user.displayName} />
        ) : (
          <Card>
            <CardContent className="flex flex-col gap-4 p-5">
              {/* Same crystal-lattice pulse as the sign-in / sign-out overlay. */}
              <div className="flex w-full items-center justify-center py-1">
                <LatticeLoader className="h-24 w-40" />
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Name</dt>
                <dd className="font-medium">{user.displayName}</dd>
                <dt className="text-muted-foreground">Requested as</dt>
                <dd className="font-medium capitalize">{user.requestedRole}</dd>
                {user.requestedStudentId ? (
                  <>
                    <dt className="text-muted-foreground">Student ID</dt>
                    <dd className="num font-medium">{user.requestedStudentId}</dd>
                  </>
                ) : null}
                {user.requestedBatch ? (
                  <>
                    <dt className="text-muted-foreground">Batch</dt>
                    <dd className="num font-medium">{user.requestedBatch}</dd>
                  </>
                ) : null}
                {user.requestedGraduationYear ? (
                  <>
                    <dt className="text-muted-foreground">
                      {user.requestedRole === "alumni" ? "Graduation year" : "Expected graduation"}
                    </dt>
                    <dd className="num font-medium">{user.requestedGraduationYear}</dd>
                  </>
                ) : null}
                <dt className="text-muted-foreground">Submitted</dt>
                <dd>{formatDate(user.createdAt)}</dd>
              </dl>
              <div className="border-t pt-4">
                <ProofUpload current={user.proof ? { name: user.proof.name } : null} />
              </div>
            </CardContent>
          </Card>
        )}

        <div className="text-muted-foreground flex flex-col items-center gap-3 text-center text-sm">
          <p>Meanwhile, everything public is still open to you.</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/">Browse the site</Link>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/contact">Contact the office</Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
