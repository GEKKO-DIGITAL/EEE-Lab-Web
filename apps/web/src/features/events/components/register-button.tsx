"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, CalendarX, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cancelRegistrationAction, registerForEventAction } from "@/features/events/actions";

type Props = {
  eventId: string;
  registration: "registered" | "waitlisted" | null;
  canRegister: boolean;
  reason?: string | null;
};

export function RegisterButton({ eventId, registration, canRegister, reason }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();

  function register() {
    start(async () => {
      const res = await registerForEventAction(eventId);
      if (res.ok) {
        toast.success(
          res.data.status === "waitlisted" ? "You're on the waitlist" : "You're registered",
          {
            description:
              res.data.status === "waitlisted"
                ? "We'll let you know if a spot opens up."
                : "A reminder will appear on your dashboard.",
          },
        );
        router.refresh();
      } else toast.error(res.error.title, { description: res.error.description });
    });
  }

  function cancel() {
    start(async () => {
      const res = await cancelRegistrationAction(eventId);
      if (res.ok) {
        toast.success("Registration cancelled");
        router.refresh();
      } else toast.error(res.error.title, { description: res.error.description });
    });
  }

  if (registration) {
    return (
      <div className="flex flex-col gap-2">
        <div className="bg-success/10 text-success flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium">
          <CalendarCheck className="size-4" />
          {registration === "waitlisted" ? "You're on the waitlist" : "You're registered"}
        </div>
        <Button variant="outline" size="sm" onClick={cancel} disabled={pending} className="w-full">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <CalendarX className="size-4" />}
          Cancel registration
        </Button>
      </div>
    );
  }

  if (!canRegister) {
    return (
      <p className="text-muted-foreground text-center text-sm">
        {reason ?? "Registration is not open."}
      </p>
    );
  }

  return (
    <Button onClick={register} disabled={pending} className="press w-full">
      {pending ? <Loader2 className="size-4 animate-spin" /> : <CalendarCheck className="size-4" />}
      Register
    </Button>
  );
}
