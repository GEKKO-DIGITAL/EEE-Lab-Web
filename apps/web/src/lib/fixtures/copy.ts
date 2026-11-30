import type { Faker } from "@faker-js/faker";

/**
 * Dummy prose for fixtures. Original, EEE-flavoured sentences assembled from small phrase banks so
 * demo content reads like a real department site instead of lorem ipsum. Everything is deterministic
 * for a given faker seed.
 */

const SUBJECTS = [
  "The proposed converter",
  "Our grid-forming controller",
  "A low-noise sensing front end",
  "The microgrid testbed",
  "This work",
  "The measurement campaign",
  "A modular inverter design",
  "The adaptive filter",
  "Our MIMO receiver prototype",
  "The battery management stack",
  "A wearable ECG patch",
  "The protection scheme",
  "Field data from rooftop PV arrays",
  "The laboratory rig",
  "The reduced-order model",
  "An FPGA-based controller",
];

const VERBS = [
  "improves",
  "reduces",
  "stabilises",
  "characterises",
  "tracks",
  "suppresses",
  "estimates",
  "balances",
  "extends",
  "validates",
];

const OBJECTS = [
  "harmonic distortion under unbalanced loading",
  "voltage ripple across a wide input range",
  "frequency deviation during islanded operation",
  "power-factor correction at partial load",
  "signal-to-noise ratio in low-light sensing",
  "state-of-charge estimation error over temperature",
  "bit-error rate in fading channels",
  "fault-clearing time on a distribution feeder",
  "settling time of the current loop",
  "conversion efficiency at light load",
  "thermal rise in the power stage",
  "sampling-clock jitter in the ADC chain",
];

const CLAUSES = [
  "while keeping switching losses within the design budget",
  "and was verified on a 5 kW hardware-in-the-loop setup",
  "with less than two percent deviation from simulation",
  "across 1,200 hours of logged field operation",
  "using only commodity components available locally",
  "under the grid codes followed in South Asia",
  "even when the supply sags by thirty percent",
  "at a fraction of the cost of commercial instruments",
  "without any retuning between test conditions",
  "and is released with schematics and firmware for replication",
];

const SOLO = [
  "Students build, measure and debug real circuits from the first semester.",
  "Lab sessions pair every theory topic with a bench experiment and a short design report.",
  "Faculty supervise final-year work from schematic capture through to a tested prototype.",
  "Open-source firmware and PCB files are shared so other groups can reproduce the results.",
  "Oscilloscope captures, Bode plots and efficiency curves are included in the supplementary data.",
  "The seminar covers protection coordination, load flow and renewable integration.",
  "Registration is free for department members and closes once the bench slots are full.",
  "Bring a laptop with a simulation tool installed and a notebook for lab sketches.",
];

const WORDS = [
  "inverter",
  "feeder",
  "rectifier",
  "harmonics",
  "microgrid",
  "bandwidth",
  "firmware",
  "impedance",
  "converter",
  "waveform",
  "sensor",
  "transformer",
  "amplifier",
  "controller",
  "spectrum",
  "protection",
  "resonance",
  "telemetry",
  "substation",
  "oscillator",
];

export function eeeCopy(f: Faker) {
  const pick = <T>(items: readonly T[]): T => f.helpers.arrayElement(items as T[]);

  /** `approxWords` is a hint: short asks skip the trailing clause, long asks always add one. */
  function sentence(approxWords = 14): string {
    if (f.number.int({ min: 0, max: 5 }) === 0) return pick(SOLO);
    const withClause =
      approxWords >= 16 || (approxWords > 10 && f.number.int({ min: 0, max: 1 }) === 0);
    const tail = withClause ? ` ${pick(CLAUSES)}` : "";
    return `${pick(SUBJECTS)} ${pick(VERBS)} ${pick(OBJECTS)}${tail}.`;
  }

  function sentences(count: number): string {
    return Array.from({ length: count }, () => sentence()).join(" ");
  }

  function paragraphs(count: number, separator = "\n\n"): string {
    return Array.from({ length: count }, () => sentences(f.number.int({ min: 3, max: 4 }))).join(
      separator,
    );
  }

  function words(count: number): string {
    return Array.from({ length: count }, () => pick(WORDS)).join(" ");
  }

  return { sentence, sentences, paragraphs, words };
}

export type EeeCopy = ReturnType<typeof eeeCopy>;
