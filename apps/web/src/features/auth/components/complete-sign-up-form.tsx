"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import {
  signUpFields,
  STUDENT_ID_PLACEHOLDER,
  validateStudentIdAndBatch,
  type SignUpInput,
} from "@eee/schemas";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { completeSignUpAction } from "@/features/auth/actions";
import { applyFieldErrors } from "@/lib/forms";
import { cn } from "@/lib/utils";

import { AuthError } from "./auth-shared";

export function CompleteSignUpForm({ defaultName }: { defaultName: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<SignUpInput>({
    resolver: zodResolver(signUpFields),
    defaultValues: {
      displayName: defaultName,
      requestedRole: "student",
      requestedStudentId: "",
      requestedBatch: "",
      note: "",
    },
  });
  const role = form.watch("requestedRole");

  function submit(values: SignUpInput) {
    setError(null);
    const check = validateStudentIdAndBatch(values);
    if (!check.ok) {
      toast.error("Student ID and batch don't match", { description: check.message });
      return;
    }
    start(async () => {
      const res = await completeSignUpAction({
        ...values,
        note: values.note || undefined,
      });
      if (!res.ok) {
        if (res.error.fieldErrors?.requestedBatch) {
          toast.error("Student ID and batch don't match", {
            description: res.error.fieldErrors.requestedBatch,
          });
          return;
        }
        applyFieldErrors(form, res.error.fieldErrors);
        if (!res.error.fieldErrors) setError(res.error.description);
        return;
      }
      router.refresh();
    });
  }

  return (
    <Card>
      <CardContent className="p-5">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
            <AuthError message={error} />
            <FormField
              control={form.control}
              name="requestedRole"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>I am a</FormLabel>
                  <FormControl>
                    <div role="radiogroup" className="grid grid-cols-2 gap-2">
                      {(["student", "alumni"] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          role="radio"
                          aria-checked={field.value === r}
                          onClick={() => field.onChange(r)}
                          className={cn(
                            "rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                            field.value === r
                              ? "border-primary bg-primary/8 font-medium"
                              : "bg-card text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {r === "student" ? "Current student" : "Alumni"}
                        </button>
                      ))}
                    </div>
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="displayName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full name</FormLabel>
                  <FormControl>
                    <Input autoComplete="name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-[1.4fr_1fr] items-start gap-3">
              <FormField
                control={form.control}
                name="requestedStudentId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Student ID (optional)</FormLabel>
                    <FormControl>
                      <Input
                        className="num"
                        placeholder={STUDENT_ID_PLACEHOLDER}
                        maxLength={7}
                        autoCapitalize="characters"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="requestedBatch"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{role === "alumni" ? "Graduated" : "Batch"}</FormLabel>
                    <FormControl>
                      <Input
                        className="num"
                        inputMode="numeric"
                        placeholder={role === "alumni" ? "2021" : "2024"}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="note"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Note for the admin{" "}
                    <span className="text-muted-foreground font-normal">(optional)</span>
                  </FormLabel>
                  <FormControl>
                    <Textarea rows={2} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
              Submit for review
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
