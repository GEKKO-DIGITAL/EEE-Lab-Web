import { z } from "zod";

import { pageParams, personType } from "@eee/schemas";

export const peopleListQuery = pageParams.extend({
  type: personType.default("student"),
  batch: z.string().max(20).optional(),
  area: z.string().max(64).optional(),
  q: z.string().max(80).optional(),
});
export type PeopleListQuery = z.infer<typeof peopleListQuery>;

export const PEOPLE_SEGMENTS = {
  teachers: "teacher",
  students: "student",
  alumni: "alumni",
} as const;
export type PeopleSegment = keyof typeof PEOPLE_SEGMENTS;

export const PEOPLE_COPY: Record<
  PeopleSegment,
  { title: string; description: string; eyebrow: string }
> = {
  teachers: {
    eyebrow: "People · Faculty",
    title: "Faculty",
    description:
      "Professors, lecturers and adjunct faculty, ordered by seniority. Each profile lists research areas, publications and supervised projects.",
  },
  students: {
    eyebrow: "People · Students",
    title: "Students",
    description:
      "Current undergraduate and graduate students by batch. Search by name; members can also search by student ID.",
  },
  alumni: {
    eyebrow: "People · Alumni",
    title: "Alumni",
    description:
      "Graduates of the department and where they are now, across industry, research and public service.",
  },
};
