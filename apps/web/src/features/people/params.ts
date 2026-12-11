import { z } from "zod";

import { pageParams, personGender, personType } from "@eee/schemas";

export const peopleListQuery = pageParams.extend({
  type: personType.default("student"),
  mentor: z.coerce.boolean().optional(),
  batch: z.string().max(20).optional(),
  gender: personGender.optional(),
  supervisor: z.string().max(64).optional(),
  country: z.string().max(80).optional(),
  area: z.string().max(64).optional(),
  q: z.string().max(80).optional(),
});
export type PeopleListQuery = z.infer<typeof peopleListQuery>;

export const PEOPLE_SEGMENTS = {
  teachers: "teacher",
  students: "student",
  alumni: "alumni",
  mentors: "alumni",
} as const;
export type PeopleSegment = keyof typeof PEOPLE_SEGMENTS;

export const PEOPLE_COPY: Record<
  PeopleSegment,
  { title: string; description: string; eyebrow: string }
> = {
  teachers: {
    eyebrow: "People · Supervisors",
    title: "Supervisors",
    description:
      "The faculty who direct and supervise work in the lab. Each profile lists research areas, publications and supervised theses.",
  },
  students: {
    eyebrow: "People · Students",
    title: "Students",
    description: "Running lab students, with their batch, supervisor and thesis team.",
  },
  alumni: {
    eyebrow: "People · Alumni",
    title: "Alumni",
    description:
      "Lab alumni and where they went next: universities and countries around the world.",
  },
  mentors: {
    eyebrow: "People · Mentors",
    title: "Mentors",
    description:
      "Senior alumni who guide MRSL students in research, thesis work and graduate pathways.",
  },
};
