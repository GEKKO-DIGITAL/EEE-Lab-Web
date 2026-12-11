import "server-only";

import { getPersonById, toPublic } from "./people.repo";

/**
 * Display URL of the signed-in user's linked directory photo (the one shown on
 * their profile and in the portal), or null when there is no linked person or
 * no photo. Callers fall back to the account photo (e.g. Google avatar).
 */
export async function viewerPhotoUrl(personId: string | null | undefined): Promise<string | null> {
  if (!personId) return null;
  const person = await getPersonById(personId);
  if (!person) return null;
  const pub = await toPublic(person);
  return pub.photoPath ?? null;
}
