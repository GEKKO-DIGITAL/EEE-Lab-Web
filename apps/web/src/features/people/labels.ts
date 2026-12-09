import type { PersonType } from "@eee/schemas";

/** UI labels only — stored person types stay `teacher` / `staff`. */
export const PERSON_TYPE_LABEL: Record<PersonType, string> = {
  student: "Student",
  alumni: "Alumni",
  teacher: "Supervisor",
  staff: "Advisor",
};

export const PERSON_TYPE_LABEL_PLURAL: Record<PersonType, string> = {
  student: "Students",
  alumni: "Alumni",
  teacher: "Supervisors",
  staff: "Advisors",
};
