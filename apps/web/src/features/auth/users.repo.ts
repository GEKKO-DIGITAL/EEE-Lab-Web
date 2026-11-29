import "server-only";

import { COLLECTIONS, type User } from "@eee/schemas";

import { getDb, inc, pageSpec, toPage, type OrderBy } from "@/lib/db";

type UserRow = User & { id: string };

async function col() {
  const db = await getDb();
  return { db, users: db.collection<UserRow>(COLLECTIONS.users) };
}

const strip = (row: UserRow | null): User | null => {
  if (!row) return null;
  const { id: _id, ...user } = row;
  return user;
};

export async function getUserByUid(uid: string): Promise<User | null> {
  const { users } = await col();
  return strip(await users.get(uid));
}

export async function getUserByEmail(email: string): Promise<User | null> {
  const { users } = await col();
  const rows = await users.query({ where: [["email", "==", email.toLowerCase()]], limit: 1 });
  return strip(rows[0] ?? null);
}

export async function upsertUser(user: User) {
  const { users } = await col();
  await users.set(user.uid, { ...user, id: user.uid });
}

export async function updateUser(uid: string, data: Partial<User>) {
  const { db, users } = await col();
  await users.update(uid, { ...data, updatedAt: db.now() });
}

/** Invalidate every session for this account. */
export async function bumpSessionVersion(uid: string) {
  const { db, users } = await col();
  await users.update(uid, { sessionVersion: inc(1), updatedAt: db.now() });
}

export async function touchLogin(uid: string) {
  const { db, users } = await col();
  await users.update(uid, { lastLoginAt: db.now() });
}

const ORDER_PENDING: OrderBy[] = [["createdAt", "asc"]];
const ORDER_ACCOUNTS: OrderBy[] = [["createdAt", "desc"]];

export async function listPendingUsers(params: { limit: number; cursor?: string | null }) {
  const { users } = await col();
  const rows = await users.query(
    pageSpec(
      { where: [["status", "==", "pending"]], orderBy: ORDER_PENDING },
      params.limit,
      params.cursor,
    ),
  );
  return toPage(rows, params.limit, ORDER_PENDING, (r) => strip(r)!);
}

export async function listAccounts(params: {
  limit: number;
  cursor?: string | null;
  role?: User["role"] | null;
  status?: User["status"] | null;
  email?: string | null;
}) {
  const { users } = await col();
  const where: Array<[string, "==", unknown]> = [];
  if (params.email) where.push(["email", "==", params.email.toLowerCase()]);
  if (params.role) where.push(["role", "==", params.role]);
  if (params.status) where.push(["status", "==", params.status]);
  const rows = await users.query(
    pageSpec({ where, orderBy: ORDER_ACCOUNTS }, params.limit, params.cursor),
  );
  return toPage(rows, params.limit, ORDER_ACCOUNTS, (r) => strip(r)!);
}

/** Admin projection: never ship sessionVersion or provider internals to the browser. */
export type AccountRow = Pick<
  User,
  | "uid"
  | "email"
  | "displayName"
  | "role"
  | "status"
  | "personId"
  | "requestedRole"
  | "requestedStudentId"
  | "requestedBatch"
  | "requestedGraduationYear"
  | "note"
  | "lastLoginAt"
  | "approvedAt"
  | "createdAt"
> & {
  id: string;
  /** True when this row is the viewer's own account (computed server-side so the viewer's uid never ships to the browser). */
  self: boolean;
};
export function toAccountRow(u: User, viewerUid?: string): AccountRow {
  return {
    id: u.uid,
    uid: u.uid,
    self: u.uid === viewerUid,
    email: u.email,
    displayName: u.displayName,
    role: u.role,
    status: u.status,
    personId: u.personId,
    requestedRole: u.requestedRole,
    requestedStudentId: u.requestedStudentId,
    requestedBatch: u.requestedBatch,
    requestedGraduationYear: u.requestedGraduationYear,
    note: u.note,
    lastLoginAt: u.lastLoginAt,
    approvedAt: u.approvedAt,
    createdAt: u.createdAt,
  };
}

export async function countPendingUsers() {
  return countUsers([["status", "==", "pending"]]);
}

export async function countUsers(where: Array<[string, "==", unknown]> = []) {
  const { users } = await col();
  return users.count({ where });
}
