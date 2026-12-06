import { Faker, en } from "@faker-js/faker";
import { buildTextTokens } from "@eee/search";

import { buildMrslPeople } from "@/lib/mrsl/build-members";
import type {
  Achievement,
  AuditLog,
  Event,
  GalleryAlbum,
  GalleryPhoto,
  Message,
  News,
  Opportunity,
  Paper,
  Person,
  PersonRef,
  Project,
  PublicStats,
  ResearchArea,
  SiteSettings,
  User,
} from "@eee/schemas";

import { derivePersonFields } from "@/lib/domain/person";
import { eeeCopy } from "./copy";
import { slugify } from "@/lib/ids";

/**
 * Deterministic sample dataset for an EEE department. Same seed => same data,
 * so screenshots, tests and the demo stay stable. Replace with real data later.
 */
export type Dataset = {
  researchAreas: ResearchArea[];
  people: Person[];
  users: User[];
  papers: Paper[];
  events: Event[];
  news: News[];
  projects: Project[];
  achievements: Achievement[];
  albums: Array<GalleryAlbum & { photos: GalleryPhoto[] }>;
  opportunities: Opportunity[];
  messages: Message[];
  auditLogs: AuditLog[];
  stats: PublicStats;
  settings: SiteSettings;
};

const FIRST_M = [
  "Tahmid",
  "Rafiul",
  "Sakib",
  "Mahmud",
  "Arif",
  "Imran",
  "Nayeem",
  "Fahim",
  "Tanvir",
  "Shahriar",
  "Abdullah",
  "Mehedi",
  "Rakib",
  "Sajid",
  "Zubair",
  "Hasan",
  "Kamrul",
  "Saif",
  "Rifat",
  "Nafis",
  "Adnan",
  "Faisal",
  "Jubayer",
  "Mahir",
  "Rayhan",
];
const FIRST_F = [
  "Nusrat",
  "Sadia",
  "Tasnim",
  "Farhana",
  "Maliha",
  "Sumaiya",
  "Raisa",
  "Anika",
  "Afsana",
  "Mahbuba",
  "Jannatul",
  "Sharmin",
  "Fariha",
  "Tahsin",
  "Lamia",
  "Nabila",
  "Ishrat",
  "Samia",
  "Sanjida",
  "Ayesha",
];
const LAST = [
  "Rahman",
  "Islam",
  "Hossain",
  "Ahmed",
  "Chowdhury",
  "Karim",
  "Khan",
  "Haque",
  "Akter",
  "Sultana",
  "Mahmud",
  "Siddique",
  "Bhuiyan",
  "Sarker",
  "Mia",
  "Talukder",
  "Alam",
  "Uddin",
  "Hasan",
  "Jahan",
  "Das",
  "Roy",
  "Saha",
  "Biswas",
];

const AREAS: Array<Pick<ResearchArea, "name" | "summary" | "icon">> = [
  {
    name: "Power Systems & Smart Grid",
    summary: "Grid stability, protection, demand forecasting and resilient distribution networks.",
    icon: "zap",
  },
  {
    name: "Electronics & VLSI Design",
    summary: "Low-power analog/mixed-signal circuits, RF front-ends and digital ASIC flows.",
    icon: "cpu",
  },
  {
    name: "Communications & Signal Processing",
    summary: "5G/6G waveforms, MIMO, channel estimation and sparse signal recovery.",
    icon: "radio",
  },
  {
    name: "Control, Robotics & Automation",
    summary: "Embedded control, autonomous systems and industrial automation.",
    icon: "bot",
  },
  {
    name: "Renewable Energy & Power Electronics",
    summary: "PV/wind integration, converters, battery management and microgrids.",
    icon: "sun",
  },
  {
    name: "Biomedical Instrumentation",
    summary: "Wearable sensing, bio-signal processing and affordable diagnostic devices.",
    icon: "activity",
  },
];

const PAPER_TOPICS = [
  "A Low-Power CMOS Transimpedance Amplifier for Optical Receivers",
  "Deep Learning Based Fault Classification in Transmission Lines",
  "Sparse Channel Estimation for Millimetre-Wave Massive MIMO",
  "Model Predictive Control of a Grid-Tied Three-Phase Inverter",
  "Design of a Compact Wideband Antenna for Sub-6 GHz 5G Devices",
  "Battery State-of-Health Estimation Using Incremental Capacity Analysis",
  "A Wearable ECG Patch With On-Device Arrhythmia Detection",
  "Harmonic Mitigation in Distribution Networks With High PV Penetration",
  "Reinforcement Learning for Demand Response in Residential Microgrids",
  "FPGA Implementation of a Real-Time FIR Filter Bank",
  "Non-Intrusive Load Monitoring With Temporal Convolutional Networks",
  "A 12-bit SAR ADC in 65 nm CMOS for Biomedical Sensing",
  "Optimal Placement of Distributed Generators Using Particle Swarm Optimisation",
  "Energy-Efficient Routing for Wireless Sensor Networks in Smart Agriculture",
  "Lightning Impulse Performance of Composite Insulators Under Pollution",
  "Sliding Mode Control of a Quadrotor Under Wind Disturbance",
  "Photovoltaic Hot-Spot Detection From Thermal Imagery",
  "Low-Cost EEG Acquisition System for Sleep Staging",
  "OFDM With Index Modulation for Underwater Acoustic Links",
  "Thermal Management of SiC MOSFET Modules in Traction Inverters",
  "Digital Twin of a 33/11 kV Substation for Operator Training",
  "Voltage Stability Assessment Using Phasor Measurement Units",
  "A Chaotic Image Encryption Scheme on a Low-Power Microcontroller",
  "Coordinated EV Charging to Flatten Feeder Load Profiles",
];

const VENUES = [
  "IEEE Transactions on Power Systems",
  "IEEE Access",
  "IEEE Transactions on Circuits and Systems I",
  "IEEE Sensors Journal",
  "ICECE",
  "IEEE TENCON",
  "Energies (MDPI)",
  "IET Renewable Power Generation",
  "IEEE Transactions on Industrial Electronics",
  "Electronics Letters",
];

const EVENT_TITLES = [
  ["seminar", "Guest Lecture: Grid-Forming Inverters for Weak Grids"],
  ["workshop", "Hands-on Workshop: PCB Design With KiCad"],
  ["competition", "Inter-University Robotics Challenge"],
  ["seminar", "Research Seminar: Wearable Bio-Sensors"],
  ["workshop", "FPGA Bootcamp for Juniors"],
  ["conference", "Departmental Research Symposium"],
  ["reunion", "EEE Alumni Reunion & Networking Night"],
  ["webinar", "Careers in Semiconductor Design"],
  ["seminar", "Protection Coordination in Modern Distribution Networks"],
  ["workshop", "MATLAB/Simulink for Power Electronics"],
  ["competition", "Line-Following Robot Sprint"],
  ["seminar", "6G: What Changes for the Physical Layer"],
] as const;

const NEWS_TITLES = [
  ["news", "Department Receives New Power Electronics Laboratory", "public"],
  ["notice", "Spring Semester Course Registration Opens Monday", "students"],
  ["achievement", "Final-Year Team Wins National IoT Hackathon", "public"],
  ["announcement", "Call for Abstracts: Departmental Research Symposium", "public"],
  ["notice", "Lab Safety Refresher Required Before Thesis Access", "students"],
  ["news", "Alumni Mentorship Programme Launches This Month", "alumni"],
  ["news", "Prof. Chowdhury Elevated to IEEE Senior Member", "public"],
  ["announcement", "New Elective: Introduction to RF Circuit Design", "students"],
  ["news", "MoU Signed With Regional Power Distribution Company", "public"],
  ["notice", "Library Access Extended During Exam Weeks", "members"],
  ["achievement", "Two Papers Accepted at IEEE PES General Meeting", "public"],
  ["news", "Department Hosts School Outreach Day on Renewable Energy", "public"],
] as const;

const PROJECT_TITLES = [
  "Smart Energy Meter With Tamper Detection and GSM Reporting",
  "Solar-Powered Water Quality Monitoring Buoy",
  "Autonomous Line-Following Delivery Robot for Hospitals",
  "Low-Cost Portable Spirometer With Bluetooth Logging",
  "FPGA-Based Real-Time Audio Equaliser",
  "IoT Transformer Health Monitoring Node",
  "Dual-Axis Solar Tracker With Weather-Aware Parking",
  "Wireless Power Transfer Pad for Electric Scooters",
  "Gesture-Controlled Prosthetic Hand Prototype",
  "Smart Street Lighting With Adaptive Dimming",
  "LoRa Mesh Network for Flood Early Warning",
  "Battery Management System for 48 V E-Rickshaw Packs",
  "Machine-Vision Defect Detection for PCB Assembly",
  "Induction Motor Fault Diagnosis Using Vibration Signatures",
  "Home Energy Dashboard With Appliance Disaggregation",
  "Drone-Mounted Thermal Inspection of PV Arrays",
];

const ACHIEVEMENTS = [
  ["award", "Best Paper Award, ICECE", "IEEE Bangladesh Section"],
  ["grant", "Research Grant: Rural Microgrid Resilience", "Ministry of Science and Technology"],
  ["competition", "Champion, National Robotics Olympiad", "Robotics Society"],
  ["scholarship", "Fulbright Scholarship for PhD Study", "US Department of State"],
  ["recognition", "IEEE Senior Member Elevation", "IEEE"],
  ["award", "Young Scientist Award", "Bangladesh Academy of Sciences"],
  ["grant", "Industry Grant: Smart Meter Analytics", "Power Distribution Company"],
  ["competition", "Runner-up, IEEE Signal Processing Cup", "IEEE SPS"],
  ["award", "Outstanding Teaching Award", "University Senate"],
  ["grant", "Seed Grant: Wearable Health Sensors", "University Research Centre"],
] as const;

const OPPORTUNITIES = [
  ["job", "Graduate Electrical Engineer", "National Grid Company"],
  ["internship", "Summer Intern, Hardware Design", "Semiconductor Design House"],
  ["scholarship", "Master's Scholarship in Power Engineering", "Partner University"],
  ["job", "Embedded Systems Engineer", "IoT Startup"],
  ["fellowship", "Research Fellowship in Renewable Energy", "Energy Research Institute"],
  ["internship", "Telecom Network Intern", "Mobile Operator"],
  ["job", "Protection & Control Engineer", "Power Distribution Company"],
  ["research", "Research Assistant, Biomedical Instrumentation Lab", "Department of EEE"],
  ["job", "Field Application Engineer", "Test & Measurement Vendor"],
  ["internship", "Data Analyst Intern, Smart Metering", "Utility Analytics Firm"],
] as const;

function iso(d: Date) {
  return d.toISOString();
}

export function generateDataset(seed = 20260101): Dataset {
  const f = new Faker({ locale: [en] });
  f.seed(seed);
  const t = eeeCopy(f);
  const now = new Date("2026-11-27T09:00:00.000Z");
  const nowIso = iso(now);
  const daysAgo = (n: number) => iso(new Date(now.getTime() - n * 86_400_000));
  const daysAhead = (n: number) => iso(new Date(now.getTime() + n * 86_400_000));
  let idCounter = 1000;
  const nid = (prefix: string) => `${prefix}${(idCounter++).toString(36)}`;

  // ---------- Research areas ----------
  const researchAreas: ResearchArea[] = AREAS.map((a, i) => ({
    id: nid("ra"),
    tenantId: "eee",
    createdAt: daysAgo(900),
    updatedAt: daysAgo(30),
    createdBy: null,
    slug: slugify(a.name),
    name: a.name,
    summary: a.summary,
    description: `${a.summary} The group runs weekly reading sessions, maintains shared lab infrastructure and supervises undergraduate theses and postgraduate research in this area.`,
    headPersonId: null,
    headName: null,
    coverPath: null,
    icon: a.icon,
    memberCount: 0,
    paperCount: 0,
    projectCount: 0,
    order: (i + 1) * 10,
    active: true,
  }));

  // ---------- People ----------
  const usedNames = new Set<string>();
  function makeName(gender: "m" | "f") {
    for (let tries = 0; tries < 50; tries++) {
      const first = f.helpers.arrayElement(gender === "m" ? FIRST_M : FIRST_F);
      const last = f.helpers.arrayElement(LAST);
      const key = `${first} ${last}`;
      if (first !== last && !usedNames.has(key)) {
        usedNames.add(key);
        return { first, last };
      }
    }
    return { first: f.person.firstName(), last: f.person.lastName() };
  }

  const people: Person[] = [];
  const basePerson = (
    type: Person["type"],
    name: { first: string; last: string },
    extra: Partial<Person>,
  ): Person => {
    const derived = derivePersonFields({
      firstName: name.first,
      lastName: name.last,
      studentId: extra.studentId ?? null,
      publicEmail: extra.publicEmail ?? null,
    });
    const areaIdx = f.number.int({ min: 0, max: researchAreas.length - 1 });
    const area = researchAreas[areaIdx]!;
    // People are drawn as role-coloured profile icons, never photos. These draws are kept so the rest of the seeded dataset (names, ids) stays stable.
    if (f.number.int({ min: 1, max: 100 }) <= 62) f.number.int({ min: 1, max: 70 });
    return {
      id: nid("p"),
      tenantId: "eee",
      createdAt: daysAgo(f.number.int({ min: 60, max: 1200 })),
      updatedAt: daysAgo(f.number.int({ min: 0, max: 60 })),
      createdBy: null,
      slug: slugify(`${name.first} ${name.last}`) + "-" + (idCounter % 997).toString(36),
      type,
      firstName: name.first,
      lastName: name.last,
      ...derived,
      studentId: null,
      batch: null,
      session: null,
      graduationYear: null,
      designation: null,
      currentPosition: null,
      currentOrganization: null,
      researchAreaIds: [area.id],
      researchAreaNames: [area.name],
      interests: f.helpers.arrayElements(
        [
          "Power electronics",
          "VLSI",
          "Machine learning",
          "Signal processing",
          "Embedded systems",
          "Robotics",
          "Renewable energy",
          "Antennas",
          "Control systems",
          "IoT",
          "Smart grid",
          "Biomedical devices",
        ],
        { min: 1, max: 4 },
      ),
      headline: null,
      bio: null,
      photoPath: null,
      links: {},
      publicEmail: null,
      paperCount: 0,
      projectCount: 0,
      visibility: "public",
      userUid: null,
      rank: 100,
      leadershipGroup: null,
      supervisorKey: null,
      thesisTeam: null,
      country: null,
      claimEmails: [],
      ...extra,
    };
  };

  const designations: Person["designation"][] = [
    "Professor",
    "Professor",
    "Professor",
    "Associate Professor",
    "Associate Professor",
    "Associate Professor",
    "Associate Professor",
    "Assistant Professor",
    "Assistant Professor",
    "Assistant Professor",
    "Assistant Professor",
    "Assistant Professor",
    "Lecturer",
    "Lecturer",
    "Lecturer",
    "Lecturer",
    "Lecturer",
    "Adjunct Faculty",
  ];
  designations.forEach((d, i) => {
    const name = makeName(i % 3 === 0 ? "f" : "m");
    const email = `${name.first.toLowerCase()}.${name.last.toLowerCase()}@eee.university.edu`;
    people.push(
      basePerson("teacher", name, {
        designation: d,
        rank: i + 1,
        publicEmail: email,
        headline: f.helpers.arrayElement([
          "Power system protection and grid resilience",
          "Analog and mixed-signal IC design",
          "Wireless communications and signal processing",
          "Embedded control and robotics",
          "Power electronics for renewable integration",
          "Biomedical sensing and instrumentation",
        ]),
        bio: `${d} in the Department of Electrical and Electronic Engineering. ${t.sentences(3)}`,
        links: { scholar: "https://scholar.google.com", linkedin: "https://linkedin.com" },
        interests: f.helpers.arrayElements(
          [
            "Power systems",
            "VLSI",
            "Machine learning",
            "Signal processing",
            "Embedded systems",
            "Robotics",
            "Renewable energy",
            "Antennas",
            "Control systems",
            "Smart grid",
            "Biomedical devices",
          ],
          { min: 2, max: 4 },
        ),
      }),
    );
  });
  // Research area heads = first 6 professors/associates
  researchAreas.forEach((ra, i) => {
    const head = people[i]!;
    ra.headPersonId = head.id;
    ra.headName = head.fullName;
    head.researchAreaIds = [ra.id];
    head.researchAreaNames = [ra.name];
  });

  const batches = ["2021", "2022", "2023", "2024", "2025"];
  for (let i = 0; i < 120; i++) {
    const name = makeName(i % 5 < 2 ? "f" : "m");
    const batch = batches[i % batches.length]!;
    const roll = (i + 1).toString().padStart(3, "0");
    people.push(
      basePerson("student", name, {
        studentId: `${batch}-1-60-${roll}`,
        batch,
        session: `${batch}-${String(Number(batch) + 1).slice(2)}`,
        graduationYear: Number(batch) + 4,
        headline:
          f.number.int({ min: 1, max: 10 }) > 6
            ? f.helpers.arrayElement([
                "Final-year thesis student",
                "Undergraduate researcher",
                "Robotics club lead",
                "IEEE student branch volunteer",
              ])
            : null,
      }),
    );
  }
  const alumniBatches = ["2012", "2013", "2014", "2015", "2016", "2017", "2018", "2019", "2020"];
  for (let i = 0; i < 80; i++) {
    const name = makeName(i % 4 === 0 ? "f" : "m");
    const batch = alumniBatches[i % alumniBatches.length]!;
    people.push(
      basePerson("alumni", name, {
        studentId: `${batch}-1-60-${(i + 1).toString().padStart(3, "0")}`,
        batch,
        graduationYear: Number(batch) + 4,
        currentPosition: f.helpers.arrayElement([
          "Electrical Engineer",
          "Hardware Design Engineer",
          "PhD Candidate",
          "Senior Software Engineer",
          "Protection Engineer",
          "Research Scientist",
          "Product Manager",
          "Assistant Manager (Power)",
          "RF Engineer",
          "Data Scientist",
        ]),
        currentOrganization: f.helpers.arrayElement([
          "Siemens Energy",
          "Power Grid Company",
          "Samsung R&D",
          "Intel",
          "Grameenphone",
          "ABB",
          "University of Toronto",
          "TU Munich",
          "Schneider Electric",
          "Robi Axiata",
          "Tesla",
          "Rahimafrooz",
        ]),
        links: { linkedin: "https://linkedin.com" },
      }),
    );
  }

  const ref = (p: Person): PersonRef => ({ personId: p.id, name: p.fullName, slug: p.slug });
  const teachers = people.filter((p) => p.type === "teacher");
  const students = people.filter((p) => p.type === "student");
  const alumni = people.filter((p) => p.type === "alumni");

  // ---------- Users (one per role for demo + a few pending) ----------
  const mkUser = (
    uid: string,
    person: Person | null,
    role: User["role"],
    status: User["status"],
    email: string,
    extra: Partial<User> = {},
  ): User => ({
    uid,
    tenantId: "eee",
    email,
    emailVerified: true,
    displayName: person?.fullName ?? email.split("@")[0]!,
    photoURL: null,
    role,
    status,
    personId: person?.id ?? null,
    providers: ["password"],
    requestedRole: null,
    requestedStudentId: null,
    requestedBatch: null,
    requestedGraduationYear: null,
    note: null,
    proof: null,
    sessionVersion: 0,
    lastLoginAt: daysAgo(1),
    approvedAt: status === "active" ? daysAgo(100) : null,
    approvedBy: status === "active" ? "demo-masteradmin" : null,
    createdAt: daysAgo(200),
    updatedAt: daysAgo(1),
    ...extra,
  });
  const demoStudent = students.find((s) => s.batch === "2022") ?? students[0]!;
  const demoAlumni = alumni[0]!;
  const demoTeacher = teachers[7]!;
  const demoAdmin = teachers[9]!;
  const demoSuper = teachers[3]!;
  const demoMaster = teachers[0]!;
  const users: User[] = [
    mkUser("demo-student", demoStudent, "student", "active", "student@demo.eee"),
    mkUser("demo-alumni", demoAlumni, "alumni", "active", "alumni@demo.eee"),
    mkUser("demo-teacher", demoTeacher, "teacher", "active", "teacher@demo.eee"),
    mkUser("demo-admin", demoAdmin, "admin", "active", "admin@demo.eee"),
    mkUser("demo-superadmin", demoSuper, "superadmin", "active", "superadmin@demo.eee"),
    mkUser("demo-masteradmin", demoMaster, "masteradmin", "active", "masteradmin@demo.eee"),
  ];
  for (const u of users) {
    const p = people.find((x) => x.id === u.personId);
    if (p) p.userUid = u.uid;
  }
  // Pending registrations
  for (let i = 0; i < 7; i++) {
    const name = makeName(i % 2 ? "f" : "m");
    const batch = i < 4 ? "2025" : "2017";
    users.push(
      mkUser(
        `pending-${i}`,
        null,
        "pending",
        "pending",
        `${name.first}.${name.last}${i}@gmail.com`.toLowerCase(),
        {
          displayName: `${name.first} ${name.last}`,
          requestedRole: i < 4 ? "student" : "alumni",
          requestedStudentId: `${batch}-1-60-${(130 + i).toString().padStart(3, "0")}`,
          requestedBatch: batch,
          requestedGraduationYear: Number(batch) + 4,
          note: i % 3 === 0 ? "I was in section B, supervisor Dr. Rahman." : null,
          providers: i % 2 ? ["google"] : ["password"],
          lastLoginAt: daysAgo(i),
          createdAt: daysAgo(i + 1),
          updatedAt: daysAgo(i),
        },
      ),
    );
  }

  // ---------- Papers ----------
  const papers: Paper[] = [];
  for (let i = 0; i < 96; i++) {
    const title =
      i < PAPER_TOPICS.length
        ? PAPER_TOPICS[i]!
        : `${f.helpers.arrayElement(["Improved", "Robust", "Adaptive", "Low-Complexity", "Data-Driven", "Hybrid"])} ${f.helpers.arrayElement(PAPER_TOPICS)}`;
    const lead = f.helpers.arrayElement(teachers);
    const coauthors = f.helpers.arrayElements(
      [...teachers.filter((t) => t.id !== lead.id), ...students, ...alumni],
      { min: 1, max: 3 },
    );
    const all = [lead, ...coauthors];
    const external =
      f.number.int({ min: 0, max: 3 }) === 0
        ? [{ name: `${f.person.firstName()} ${f.person.lastName()}`, external: true }]
        : [];
    const authors = [
      ...all.map((p, order) => ({
        personId: p.id,
        slug: p.slug,
        name: p.fullName,
        order,
        external: false,
        corresponding: order === 0,
      })),
      ...external.map((e, k) => ({
        name: e.name,
        order: all.length + k,
        external: true,
        corresponding: false,
      })),
    ];
    const year = f.number.int({ min: 2017, max: 2026 });
    const type = f.helpers.weightedArrayElement([
      { weight: 5, value: "journal" as const },
      { weight: 4, value: "conference" as const },
      { weight: 1, value: "book-chapter" as const },
      { weight: 1, value: "preprint" as const },
    ]);
    const status =
      i < 88 ? ("published" as const) : i < 92 ? ("review" as const) : ("draft" as const);
    const venue = f.helpers.arrayElement(VENUES);
    const tags = f.helpers.arrayElements(
      [
        "smart grid",
        "VLSI",
        "deep learning",
        "MIMO",
        "inverter",
        "battery",
        "wearable",
        "FPGA",
        "antenna",
        "control",
        "PV",
        "protection",
      ],
      { min: 1, max: 3 },
    );
    papers.push({
      id: nid("pp"),
      tenantId: "eee",
      createdAt: daysAgo(f.number.int({ min: 10, max: 900 })),
      updatedAt: daysAgo(f.number.int({ min: 0, max: 10 })),
      createdBy: lead.userUid ?? "demo-admin",
      title,
      titleLower: title.toLowerCase(),
      abstract: t.paragraphs(2, "\n\n"),
      year,
      venue,
      type,
      doi: `10.1109/${f.string.alphanumeric({ length: 6 }).toUpperCase()}.${year}.${f.number.int({ min: 1000000, max: 9999999 })}`,
      externalUrl: "https://ieeexplore.ieee.org",
      pdfPath: f.number.int({ min: 0, max: 2 }) ? `papers/${idCounter}.pdf` : null,
      authors,
      authorIds: all.map((p) => p.id),
      authorNames: authors.map((a) => a.name),
      researchAreaIds: [lead.researchAreaIds[0]!],
      tags,
      status,
      featured: i < 4,
      citationCount: f.number.int({ min: 0, max: 140 }),
      publishedAt:
        status === "published"
          ? `${year}-${String(f.number.int({ min: 1, max: 12 })).padStart(2, "0")}-15T00:00:00.000Z`
          : null,
      searchTokens: buildTextTokens(title, [...authors.map((a) => a.name), venue, ...tags]),
    });
  }
  for (const p of papers) {
    if (p.status !== "published") continue;
    for (const id of p.authorIds) {
      const person = people.find((x) => x.id === id);
      if (person) person.paperCount++;
    }
    const ra = researchAreas.find((r) => r.id === p.researchAreaIds[0]);
    if (ra) ra.paperCount++;
  }

  // ---------- Events ----------
  const events: Event[] = EVENT_TITLES.map(([type, title], i) => {
    const offset = i < 5 ? f.number.int({ min: 3, max: 90 }) : -f.number.int({ min: 5, max: 400 });
    const start = new Date(now.getTime() + offset * 86_400_000);
    start.setUTCHours(f.helpers.arrayElement([4, 5, 8, 9]), 0, 0, 0); // ~10:00 or 14:00 BST
    const organizers = f.helpers.arrayElements(teachers, { min: 1, max: 2 }).map(ref);
    const capacity = f.helpers.arrayElement([null, 60, 120, 200]);
    return {
      id: nid("ev"),
      tenantId: "eee",
      createdAt: daysAgo(Math.abs(offset) + 30),
      updatedAt: daysAgo(1),
      createdBy: "demo-admin",
      slug: slugify(title),
      title,
      summary: t.sentence(14),
      description: t.paragraphs(3, "\n\n"),
      type,
      startAt: iso(start),
      endAt: iso(new Date(start.getTime() + 3 * 3_600_000)),
      location:
        type === "webinar"
          ? null
          : f.helpers.arrayElement([
              "Seminar Room 301, EEE Building",
              "Power Electronics Lab",
              "Main Auditorium",
              "Robotics Lab, Ground Floor",
            ]),
      isOnline: type === "webinar",
      coverPath: `https://picsum.photos/seed/eee-ev-${i}/1200/630`,
      status: "published",
      registrationOpen: offset > 0,
      registrationDeadline: offset > 0 ? iso(new Date(start.getTime() - 2 * 86_400_000)) : null,
      capacity,
      registeredCount:
        offset > 0
          ? f.number.int({ min: 5, max: capacity ? Math.floor(capacity * 0.8) : 90 })
          : (capacity ?? f.number.int({ min: 30, max: 150 })),
      organizers,
      organizerIds: organizers.map((o) => o.personId),
      audience: type === "reunion" ? "alumni" : "public",
      featured: i === 0 || i === 2,
      searchTokens: buildTextTokens(title, [type]),
    };
  });

  // ---------- News ----------
  const news: News[] = NEWS_TITLES.map(([kind, title, audience], i) => ({
    id: nid("nw"),
    tenantId: "eee",
    createdAt: daysAgo(i * 6 + 2),
    updatedAt: daysAgo(i * 6),
    createdBy: "demo-admin",
    slug: slugify(title),
    title,
    excerpt: t.sentence(18),
    body: `${t.paragraphs(2, "\n\n")}\n\n## Details\n\n${t.paragraphs(2, "\n\n")}\n\n- ${t.sentence()}\n- ${t.sentence()}\n- ${t.sentence()}`,
    kind,
    coverPath: kind === "notice" ? null : `https://picsum.photos/seed/eee-nw-${i}/1200/630`,
    audience,
    pinned: i === 1,
    status: "published",
    publishedAt: daysAgo(i * 6),
    authorName: "Department Office",
    searchTokens: buildTextTokens(title, [kind]),
  }));

  // ---------- Projects ----------
  const projects: Project[] = [];
  for (let i = 0; i < 40; i++) {
    const title =
      i < PROJECT_TITLES.length
        ? PROJECT_TITLES[i]!
        : `${f.helpers.arrayElement(["Smart", "Low-Cost", "Portable", "Solar-Powered", "IoT-Enabled"])} ${f.helpers.arrayElement(["Monitoring System", "Controller", "Sensor Node", "Test Bench", "Charger"])} for ${f.helpers.arrayElement(["Rural Clinics", "Campus Labs", "Small Farms", "Textile Mills", "Home Users"])}`;
    const team = f.helpers.arrayElements(students, { min: 1, max: 3 });
    const sup = f.helpers.arrayElement(teachers);
    const status =
      i < 26
        ? ("published" as const)
        : i < 30
          ? ("approved" as const)
          : i < 35
            ? ("submitted" as const)
            : i < 38
              ? ("changes_requested" as const)
              : ("draft" as const);
    const tags = f.helpers.arrayElements(
      ["IoT", "embedded", "solar", "robotics", "FPGA", "biomedical", "power", "wireless"],
      { min: 1, max: 3 },
    );
    projects.push({
      id: nid("pr"),
      tenantId: "eee",
      createdAt: daysAgo(f.number.int({ min: 5, max: 700 })),
      updatedAt: daysAgo(f.number.int({ min: 0, max: 5 })),
      createdBy: team[0]!.userUid ?? "demo-student",
      slug: slugify(title),
      title,
      abstract: t.paragraphs(2, "\n\n"),
      summary: t.sentence(16),
      type: i % 3 === 0 ? "thesis" : i % 7 === 0 ? "capstone" : "project",
      year: f.number.int({ min: 2021, max: 2026 }),
      students: team.map(ref),
      studentIds: team.map((t) => t.id),
      supervisor: ref(sup),
      supervisorId: sup.id,
      researchAreaIds: [sup.researchAreaIds[0]!],
      tags,
      repoUrl: i % 2 ? "https://github.com" : null,
      demoUrl: null,
      reportPath: null,
      coverPath: i < 12 ? `https://picsum.photos/seed/eee-pr-${i}/800/500` : null,
      status,
      submittedAt: status === "draft" ? null : daysAgo(f.number.int({ min: 3, max: 60 })),
      reviewedAt: ["published", "approved", "changes_requested"].includes(status)
        ? daysAgo(f.number.int({ min: 0, max: 3 }))
        : null,
      reviewedBy: ["published", "approved", "changes_requested"].includes(status)
        ? (sup.userUid ?? "demo-teacher")
        : null,
      reviewSummary:
        status === "changes_requested"
          ? "Please add the test results section and clarify the power budget."
          : null,
      featured: i < 3,
      searchTokens: buildTextTokens(title, [...team.map((t) => t.fullName), ...tags]),
    });
  }
  // Make sure the demo student and teacher have projects to see
  const demoProj = projects[30]!;
  demoProj.students = [ref(demoStudent)];
  demoProj.studentIds = [demoStudent.id];
  demoProj.supervisor = ref(demoTeacher);
  demoProj.supervisorId = demoTeacher.id;
  const demoProj2 = projects[36]!;
  demoProj2.students = [ref(demoStudent), ref(students[1]!)];
  demoProj2.studentIds = [demoStudent.id, students[1]!.id];
  demoProj2.supervisor = ref(demoTeacher);
  demoProj2.supervisorId = demoTeacher.id;
  for (const p of projects) {
    if (p.status !== "published") continue;
    for (const id of p.studentIds) {
      const person = people.find((x) => x.id === id);
      if (person) person.projectCount++;
    }
    const ra = researchAreas.find((r) => r.id === p.researchAreaIds[0]);
    if (ra) ra.projectCount++;
  }
  for (const ra of researchAreas)
    ra.memberCount = people.filter(
      (p) => p.researchAreaIds.includes(ra.id) && p.type !== "alumni",
    ).length;

  // ---------- Achievements ----------
  const achievements: Achievement[] = ACHIEVEMENTS.map(([kind, title, by], i) => {
    const recipients = f.helpers
      .arrayElements(kind === "competition" ? students : teachers, { min: 1, max: 3 })
      .map(ref);
    return {
      id: nid("ac"),
      tenantId: "eee",
      createdAt: daysAgo(i * 40 + 10),
      updatedAt: daysAgo(i * 40),
      createdBy: "demo-admin",
      title,
      kind,
      year: 2026 - Math.floor(i / 3),
      awardedBy: by,
      description: t.sentence(20),
      recipients,
      recipientIds: recipients.map((r) => r.personId),
      amount: kind === "grant" ? f.number.int({ min: 5, max: 60 }) * 100_000 : null,
      link: null,
      status: "published",
      featured: i < 2,
    };
  });

  // ---------- Gallery ----------
  const albums: Dataset["albums"] = [
    "Research Symposium 2026",
    "Robotics Challenge",
    "Alumni Reunion Night",
    "Power Electronics Lab Opening",
    "Freshers' Orientation",
    "Industrial Visit: Grid Substation",
  ].map((title, i) => {
    const photos: GalleryPhoto[] = Array.from({ length: 9 + (i % 3) * 3 }, (_, k) => {
      const landscape = k % 3 !== 1;
      return {
        id: `ph${i}${k}`,
        path: `https://picsum.photos/seed/eee-g-${i}-${k}/${landscape ? 1200 : 800}/${landscape ? 800 : 1200}`,
        caption: k % 4 === 0 ? t.sentence(8) : null,
        width: landscape ? 1200 : 800,
        height: landscape ? 800 : 1200,
        order: k,
        createdAt: daysAgo(i * 45 + 2),
      };
    });
    return {
      id: nid("al"),
      tenantId: "eee",
      createdAt: daysAgo(i * 45 + 3),
      updatedAt: daysAgo(i * 45),
      createdBy: "demo-admin",
      slug: slugify(title),
      title,
      description: t.sentence(12),
      coverPath: photos[0]!.path,
      takenAt: daysAgo(i * 45 + 2),
      photoCount: photos.length,
      status: "published" as const,
      photos,
    };
  });

  // ---------- Opportunities ----------
  const opportunities: Opportunity[] = OPPORTUNITIES.map(([kind, title, org], i) => {
    const poster = i % 3 === 0 ? demoAlumni : f.helpers.arrayElement([...alumni, ...teachers]);
    const status =
      i < 7 ? ("published" as const) : i < 9 ? ("review" as const) : ("closed" as const);
    return {
      id: nid("op"),
      tenantId: "eee",
      createdAt: daysAgo(i * 4 + 1),
      updatedAt: daysAgo(i * 4),
      createdBy: poster.userUid ?? "demo-alumni",
      title,
      organization: org,
      kind,
      location: f.helpers.arrayElement(["Dhaka", "Chattogram", "Remote", "Singapore", "Munich"]),
      isRemote: i % 4 === 0,
      summary: t.sentence(16),
      description: `${t.paragraphs(2, "\n\n")}\n\n### Requirements\n\n- ${t.sentence()}\n- ${t.sentence()}\n- ${t.sentence()}`,
      applyUrl: "https://example.com/apply",
      applyEmail: null,
      deadline: daysAhead(10 + i * 5),
      postedBy: ref(poster),
      postedByUid: poster.userUid ?? "demo-alumni",
      status,
      applicantCount: f.number.int({ min: 0, max: 24 }),
      searchTokens: buildTextTokens(title, [org, kind]),
    };
  });

  // ---------- Messages ----------
  const messages: Message[] = Array.from({ length: 14 }, (_, i) => ({
    id: nid("ms"),
    tenantId: "eee",
    createdAt: daysAgo(i * 2),
    updatedAt: daysAgo(i * 2),
    createdBy: null,
    name: `${f.person.firstName()} ${f.person.lastName()}`,
    email: f.internet.email().toLowerCase(),
    subject: f.helpers.arrayElement([
      "Admission query for MSc programme",
      "Request for lab visit",
      "Collaboration on smart meter pilot",
      "Alumni data update",
      "Press enquiry: solar microgrid project",
      "Transcript verification",
    ]),
    body: t.paragraphs(2, "\n\n"),
    topic: f.helpers.arrayElement(["general", "admission", "research", "alumni", "press", "other"]),
    read: i > 3,
    archived: i > 11,
    handledBy: i > 6 ? "demo-admin" : null,
    handledAt: i > 6 ? daysAgo(i * 2 - 1) : null,
    ip: null,
  }));

  // ---------- Audit logs ----------
  const auditLogs: AuditLog[] = Array.from({ length: 30 }, (_, i) => {
    const actor = f.helpers.arrayElement(users.filter((u) => u.role !== "pending"));
    const action = f.helpers.arrayElement([
      "paper.publish",
      "news.publish",
      "registration.approve",
      "person.update",
      "event.create",
      "project.review",
      "settings.update",
      "account.suspend",
      "invite.create",
      "opportunity.approve",
    ]);
    return {
      id: nid("au"),
      tenantId: "eee",
      actorUid: actor.uid,
      actorName: actor.displayName,
      actorRole: actor.role,
      action,
      targetType: action.split(".")[0]!,
      targetId: nid("t"),
      targetLabel: t.words(4),
      diff: null,
      ip: null,
      userAgent: null,
      at: daysAgo(i / 3),
      expiresAt: daysAhead(365),
    };
  });

  const stats: PublicStats = {
    students: students.length,
    alumni: alumni.length,
    teachers: teachers.length,
    papers: papers.filter((p) => p.status === "published").length,
    events: events.length,
    projects: projects.filter((p) => p.status === "published").length,
    researchAreas: researchAreas.length,
    updatedAt: nowIso,
  };

  const settings: SiteSettings = {
    name: "Materials Research and Simulation Lab",
    shortName: "MRSL",
    tagline: "Dept. of EEE · IIUC",
    heroTitle: "Materials Research and Simulation Lab",
    heroSubtitle:
      "A research group of the Department of EEE at IIUC, directed by Dr. Md. Zahid Hasan and Md. Rasheduzzaman, where students study and simulate materials from thesis project to graduate school.",
    contactEmail: "mrsl@example.edu",
    contactPhone: "+880 0000-000000",
    address:
      "Department of Electrical and Electronic Engineering, International Islamic University Chittagong",
    social: {
      facebook: "https://facebook.com",
      linkedin: "https://linkedin.com",
      youtube: "https://youtube.com",
      twitter: "",
    },
    features: { publicSignUp: true, opportunities: true, gallery: true, projectsShowcase: true },
    updatedAt: nowIso,
    updatedBy: null,
  };

  return {
    researchAreas,
    // Real MRSL roster (no emails) appended after all fake data is wired, so papers and events never reference it.
    people: [...people, ...buildMrslPeople(nowIso)],
    users,
    papers,
    events,
    news,
    projects,
    achievements,
    albums,
    opportunities,
    messages,
    auditLogs,
    stats,
    settings,
  };
}
