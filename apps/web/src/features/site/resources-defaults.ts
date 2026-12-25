import type {
  GuideResource,
  HardwareResource,
  ResourceLicenseType,
  SiteSettings,
  SoftwareResource,
} from "@eee/schemas";

export const RESOURCE_LICENSE_LABEL: Record<ResourceLicenseType, string> = {
  "open-source": "Open Source",
  licensed: "Licensed",
  academic: "Academic",
};

export const DEFAULT_ONBOARDING = {
  enabled: true,
  heading: "How prospective EEE students join a thesis team",
  summary:
    "MRSL recruits motivated undergraduate EEE students at IIUC for thesis research and computational materials projects. Prior simulation experience is helpful but not mandatory — strong fundamentals and willingness to learn matter most.",
  steps: [
    "Review our active research areas and recent publications to identify a topic that matches your interests.",
    "Build baseline familiarity with at least one simulation or scripting workflow (DFT basics, SCAPS-1D, COMSOL, MATLAB, or Python).",
    "Contact the lab through the Admissions form (or meet one of the Joint Directors during office hours) with your batch, CGPA, and area of interest.",
    "Once accepted into a thesis team, use the Join button in the top bar to claim your MRSL Member Portal account.",
  ],
  prerequisites: [
    "Density Functional Theory (DFT) basics",
    "SCAPS-1D / Solar cell modelling",
    "COMSOL Multiphysics",
    "Silvaco TCAD",
    "MATLAB",
    "Python (NumPy / Matplotlib)",
    "Linux / WSL command line",
    "OriginPro & LaTeX writing",
  ],
};

export const DEFAULT_RESOURCES: {
  intro: string;
  software: SoftwareResource[];
  hardware: HardwareResource[];
  guides: GuideResource[];
} = {
  intro:
    "MRSL is a computational materials and device simulation laboratory. Below are the simulation codes, compute workstations, and shared guides used across our thesis teams and collaborations.",
  software: [
    {
      name: "CASTEP / Materials Studio",
      category: "First-Principles DFT",
      license: "licensed",
      description:
        "Plane-wave density functional theory for structural, electronic, optical, elastic, and thermodynamic properties of perovskites and intermetallics.",
      url: "https://www.castep.org/",
    },
    {
      name: "Quantum ESPRESSO",
      category: "First-Principles DFT",
      license: "open-source",
      description:
        "Open-source plane-wave DFT and DFPT suite for band structures, phonon dispersion, and electronic transport studies.",
      url: "https://www.quantum-espresso.org/",
    },
    {
      name: "WIEN2k",
      category: "First-Principles DFT",
      license: "academic",
      description:
        "Full-potential linearized augmented plane-wave (FP-LAPW) code for high-precision electronic structure, magnetism, and optical spectra.",
      url: "http://www.wien2k.at/",
    },
    {
      name: "SCAPS-1D",
      category: "Device Simulation",
      license: "academic",
      description:
        "One-dimensional solar cell capacitance simulator for modelling perovskite, tandem, and thin-film photovoltaic device architectures.",
      url: "https://scaps.elis.ugent.be/",
    },
    {
      name: "COMSOL Multiphysics",
      category: "Device & Multiphysics",
      license: "licensed",
      description:
        "Finite-element modelling for coupled thermal, electromagnetic, photonic, and semiconductor device simulations.",
      url: "https://www.comsol.com/",
    },
    {
      name: "Silvaco TCAD",
      category: "Device Simulation",
      license: "licensed",
      description:
        "Physics-based semiconductor process and device simulation (Atlas/Athena) for heterostructures, sensors, and optoelectronic devices.",
      url: "https://silvaco.com/",
    },
    {
      name: "VESTA & XCrySDen",
      category: "Crystal Visualization",
      license: "academic",
      description:
        "3D visualization of crystal structures, volumetric charge densities, electron localization functions (ELF), and Fermi surfaces.",
      url: "https://jp-minerals.org/vesta/en/",
    },
    {
      name: "Python (NumPy, SciPy, pymatgen)",
      category: "Data & Plotting",
      license: "open-source",
      description:
        "Post-processing scripts for simulation output, with Matplotlib figures for manuscripts and theses.",
      url: "https://pymatgen.org/",
    },
    {
      name: "MATLAB & OriginPro",
      category: "Data & Plotting",
      license: "licensed",
      description: "Numerical analysis and publication-ready figures for manuscripts and theses.",
      url: "https://www.mathworks.com/products/matlab.html",
    },
  ],
  hardware: [
    {
      name: "MRSL High-Core Simulation Workstations",
      specs:
        "Multi-core Intel Xeon / AMD workstation nodes · 64–128 GB ECC RAM · NVMe scratch storage",
      role: "Primary lab compute for parallel DFT geometry relaxations, optical spectra, and elastic-constant calculations.",
    },
    {
      name: "Device Modelling & Visualization Stations",
      specs: "Dedicated Windows/Linux dual-boot workstations · High-resolution displays",
      role: "Interactive SCAPS-1D, COMSOL, Silvaco TCAD, VESTA structure building, and manuscript preparation.",
    },
    {
      name: "Collaborative & Institutional HPC Access",
      specs: "Shared cluster allocations via national and international research partners",
      role: "Large-supercell DFT, molecular dynamics, and high-throughput materials screening for joint publications.",
    },
  ],
  guides: [
    {
      title: "IIUC EEE / MRSL Thesis Template (LaTeX & Word)",
      category: "Template",
      description:
        "Formatted B.Sc. thesis layout with pre-configured chapters, equation numbering, nomenclature, and IEEE/Elsevier bibliography styles.",
      url: "",
    },
    {
      title: "Citation, DOI & Reference Management Guide",
      category: "Writing Guide",
      description:
        "Best practices for Zotero/Mendeley libraries, BibTeX cleanup, journal quartile checks, and adding papers to the MRSL Portal via DOI.",
      url: "",
    },
    {
      title: "Publication-Grade Plotting Scripts (Python & Origin)",
      category: "Scripts",
      description:
        "Reusable scripts for DOS/PDOS, band structure, optical absorption, J–V/QE curves, and consistent DPI/typography across journal figures.",
      url: "",
    },
    {
      title: "DFT & SCAPS-1D Starter Checklist",
      category: "Onboarding Guide",
      description:
        "Convergence testing (k-point mesh, cutoff energy), CIF structure verification, and common pitfalls for first-time simulation students.",
      url: "",
    },
  ],
};

export function resolveOnboarding(settings: SiteSettings | null) {
  const o = settings?.onboarding;
  return {
    enabled: o?.enabled ?? DEFAULT_ONBOARDING.enabled,
    heading: o?.heading?.trim() || DEFAULT_ONBOARDING.heading,
    summary: o?.summary?.trim() || DEFAULT_ONBOARDING.summary,
    steps: o?.steps?.length ? o.steps : DEFAULT_ONBOARDING.steps,
    prerequisites: o?.prerequisites?.length ? o.prerequisites : DEFAULT_ONBOARDING.prerequisites,
  };
}

export function resolveResources(settings: SiteSettings | null) {
  const r = settings?.resources;
  return {
    intro: r?.intro?.trim() || DEFAULT_RESOURCES.intro,
    software: r?.software?.length ? r.software : DEFAULT_RESOURCES.software,
    hardware: r?.hardware?.length ? r.hardware : DEFAULT_RESOURCES.hardware,
    guides: r?.guides?.length ? r.guides : DEFAULT_RESOURCES.guides,
    isDefaultSoftware: !r?.software?.length,
    isDefaultHardware: !r?.hardware?.length,
    isDefaultGuides: !r?.guides?.length,
  };
}
