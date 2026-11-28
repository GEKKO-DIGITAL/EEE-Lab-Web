import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CheckCircle2,
  Mail,
  MailOpen,
  Reply,
  Undo2,
} from "lucide-react";

import { can } from "@eee/rbac";

import { ConfirmAction } from "@/components/admin/confirm-action";
import { MarkReadOnOpen } from "@/features/inbox/components/mark-read-on-open";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getUserByUid } from "@/features/auth/users.repo";
import {
  archiveMessageAction,
  markMessageReadAction,
  setMessageHandledAction,
} from "@/features/inbox/actions";
import { getMessage } from "@/features/inbox/messages.repo";
import { requirePermission } from "@/lib/auth/guards";
import { formatDateLong, formatRelative, formatTime } from "@/lib/format";

export const metadata: Metadata = { title: "Message" };

export default async function MessagePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requirePermission("inbox:view");
  const { id } = await params;
  const m = await getMessage(id);
  if (!m) notFound();
  const handler = m.handledBy ? await getUserByUid(m.handledBy) : null;
  const canHandle = can(viewer.role, "inbox:handle");
  const replyHref = `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      {!m.read ? <MarkReadOnOpen id={m.id} /> : null}
      <div>
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <Link href="/portal/admin/inbox">
            <ArrowLeft className="size-4" /> Inbox
          </Link>
        </Button>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-5 p-6">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="capitalize">
                {m.topic}
              </Badge>
              {m.archived ? <Badge variant="secondary">Archived</Badge> : null}
              {m.handledAt ? (
                <Badge variant="secondary" className="gap-1">
                  <CheckCircle2 className="size-3" /> Handled{" "}
                  {handler ? `by ${handler.displayName}` : ""} · {formatRelative(m.handledAt)}
                </Badge>
              ) : null}
            </div>
            <h1 className="text-xl font-semibold tracking-tight">{m.subject}</h1>
            <p className="text-muted-foreground text-sm">
              From <span className="text-foreground font-medium">{m.name}</span> ·{" "}
              <a className="underline-offset-2 hover:underline" href={`mailto:${m.email}`}>
                {m.email}
              </a>{" "}
              · {formatDateLong(m.createdAt)}, {formatTime(m.createdAt)}
            </p>
          </div>
          <div className="prose-sm max-w-none whitespace-pre-wrap text-[15px] leading-7">
            {m.body}
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild className="press">
          <a href={replyHref}>
            <Reply className="size-4" /> Reply by email
          </a>
        </Button>
        <ConfirmAction
          immediate
          action={markMessageReadAction}
          input={{ id: m.id, read: !m.read }}
          title=""
          variant="outline"
          size="default"
        >
          {m.read ? <Mail className="size-4" /> : <MailOpen className="size-4" />}{" "}
          {m.read ? "Mark unread" : "Mark read"}
        </ConfirmAction>
        {canHandle ? (
          <>
            <ConfirmAction
              immediate
              action={setMessageHandledAction}
              input={{ id: m.id, handled: !m.handledAt }}
              title=""
              successMessage={m.handledAt ? "Marked as not handled" : "Marked as handled"}
              variant="outline"
              size="default"
            >
              {m.handledAt ? <Undo2 className="size-4" /> : <CheckCircle2 className="size-4" />}{" "}
              {m.handledAt ? "Reopen" : "Mark handled"}
            </ConfirmAction>
            <ConfirmAction
              immediate
              action={archiveMessageAction}
              input={{ id: m.id, archived: !m.archived }}
              title=""
              successMessage={m.archived ? "Restored to inbox" : "Archived"}
              variant="ghost"
              size="default"
              className="ml-auto"
            >
              {m.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}{" "}
              {m.archived ? "Restore" : "Archive"}
            </ConfirmAction>
          </>
        ) : null}
      </div>
    </div>
  );
}
