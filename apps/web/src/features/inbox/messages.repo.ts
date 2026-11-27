import "server-only";

import { COLLECTIONS, type Message, type Page } from "@eee/schemas";

import { getDb, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";

const ORDER: OrderBy[] = [["createdAt", "desc"]];

async function col() {
  const db = await getDb();
  return db.collection<Message>(COLLECTIONS.messages);
}

export async function createMessage(m: Message) {
  await (await col()).set(m.id, m);
}

export async function listMessages(params: {
  filter: "inbox" | "unread" | "archived";
  limit: number;
  cursor?: string | null;
}): Promise<Page<Message>> {
  const c = await col();
  const where: Where[] = [];
  if (params.filter === "archived") where.push(["archived", "==", true]);
  else {
    where.push(["archived", "==", false]);
    if (params.filter === "unread") where.push(["read", "==", false]);
  }
  const rows = await c.query(pageSpec({ where, orderBy: ORDER }, params.limit, params.cursor));
  return toPage(rows, params.limit, ORDER);
}

export async function countUnread() {
  return (await col()).count({
    where: [
      ["archived", "==", false],
      ["read", "==", false],
    ],
  });
}

export async function getMessage(id: string) {
  return (await col()).get(id);
}
export async function updateMessage(id: string, data: Partial<Message>) {
  const db = await getDb();
  await (await col()).update(id, { ...data, updatedAt: db.now() });
}
