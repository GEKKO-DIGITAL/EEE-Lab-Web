import { IiucCrest, LAB_MARK } from "@/components/eee/logo";

/**
 * First-visit intro, told as a tiny materials simulation:
 *
 *   1. Melt → crystal: scattered atoms settle into a hexagonal (graphene-like) lattice and bonds
 *      form, as in a molecular-dynamics cooling run. A readout cools 1200 K → 300 K.
 *   2. The lattice dims and the MRSL molecules assemble in front of it.
 *   3. The lab name and IIUC affiliation rise; the readout reports "structure converged".
 *   4. The screen fades and the mark flies into the header logo's exact spot, so the intro hands
 *      over to the page. About 3.3s, once per browser session; Escape or "Skip intro" ends it.
 *
 * Server-rendered but hidden by default. The inline script runs while the HTML is parsed on a
 * full page load and adds `intro-play` to <html> only when the intro has not played this session
 * and the visitor has not asked for reduced motion. Client-side navigations never run it, so the
 * intro never replays inside the site, and hydration is untouched because the node always stays
 * in the DOM. Without JavaScript nothing shows.
 */
const SCRIPT = `(function(){var d=document.documentElement,k="mrsl-intro";try{if(sessionStorage.getItem(k)||matchMedia("(prefers-reduced-motion: reduce)").matches)return;sessionStorage.setItem(k,"1")}catch(e){return}d.classList.add("intro-play");var done=false,timers=[];var end=function(){if(done)return;done=true;timers.forEach(clearTimeout);d.classList.remove("intro-play","intro-docking")};var dock=function(ms){if(done||d.classList.contains("intro-docking"))return;var m=document.querySelector(".intro-mark"),h=document.querySelector("header .lab-mark");if(m&&h){var a=m.getBoundingClientRect(),b=h.getBoundingClientRect();if(b.width&&a.width){m.style.setProperty("--dock-x",(b.left+b.width/2-(a.left+a.width/2))+"px");m.style.setProperty("--dock-y",(b.top+b.height/2-(a.top+a.height/2))+"px");m.style.setProperty("--dock-s",String(b.height/a.height));m.style.setProperty("--dock-ms",ms+"ms")}}d.classList.add("intro-docking");timers.push(setTimeout(end,ms+60))};timers.push(setTimeout(function(){dock(760)},2550));timers.push(setTimeout(end,4200));var skip=function(){if(d.classList.contains("intro-play"))dock(420)};document.addEventListener("click",function(e){if(e.target&&e.target.closest&&e.target.closest("[data-intro-skip]"))skip()});document.addEventListener("keydown",function(e){if(e.key==="Escape")skip()})})();`;

/** Deterministic pseudo-random numbers, so server output is identical on every request. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

type Site = { x: number; y: number; dx: number; dy: number; delay: number };

/** A hexagonal lattice (two-atom basis), clipped to an ellipse around the centre. */
function buildLattice() {
  const a = 46; // bond length in viewBox units
  const rand = rng(7);
  const sites: Site[] = [];
  const W = 640;
  const H = 380;
  for (let row = -6; row <= 6; row++) {
    for (let col = -8; col <= 8; col++) {
      const cx = col * a * Math.sqrt(3) + (row % 2 ? (a * Math.sqrt(3)) / 2 : 0);
      const cy = row * a * 1.5;
      for (const [ox, oy] of [
        [0, -a / 2],
        [0, a / 2],
      ] as const) {
        const x = cx + ox;
        const y = cy + oy;
        if ((x / (W / 2)) ** 2 + (y / (H / 2)) ** 2 > 1) continue;
        sites.push({
          x,
          y,
          // Start displaced, like atoms in a hot melt.
          dx: (rand() - 0.5) * 150,
          dy: (rand() - 0.5) * 150,
          delay: 0.05 + rand() * 0.35,
        });
      }
    }
  }
  const bonds: Array<[number, number, number, number, number]> = [];
  for (let i = 0; i < sites.length; i++) {
    for (let j = i + 1; j < sites.length; j++) {
      const p = sites[i]!;
      const q = sites[j]!;
      if (Math.hypot(p.x - q.x, p.y - q.y) < a * 1.05) {
        bonds.push([p.x, p.y, q.x, q.y, Math.max(p.delay, q.delay) + 0.45]);
      }
    }
  }
  return { sites, bonds };
}

const LATTICE = buildLattice();
const r1 = (n: number) => Math.round(n * 10) / 10;

export function IntroSplash({ nonce }: { nonce?: string }) {
  let i = 0;
  const mark = (["ink", "accent"] as const).map((part) => {
    const color = part === "ink" ? "var(--logo-ink)" : "var(--logo-accent)";
    const m = LAB_MARK[part];
    return (
      <g key={part}>
        {m.bonds.map(([x1, y1, x2, y2]) => (
          <line
            key={`b${x2}-${y2}`}
            className="intro-bond"
            style={{ "--d": `${1.25 + i++ * 0.06}s` } as React.CSSProperties}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            pathLength={1}
            stroke={color}
            strokeWidth={part === "ink" ? 2.8 : 2.2}
            strokeLinecap="round"
          />
        ))}
        {m.atoms.map(([cx, cy, r], n) => (
          <circle
            key={`a${cx}-${cy}`}
            className="intro-atom"
            style={{ "--d": `${(part === "ink" ? 1.45 : 1.7) + n * 0.06}s` } as React.CSSProperties}
            cx={cx}
            cy={cy}
            r={r}
            fill={color}
          />
        ))}
      </g>
    );
  });

  return (
    <>
      <div className="intro-splash" aria-hidden="true">
        <div className="intro-bg" />
        <svg
          className="intro-lattice"
          viewBox="-320 -190 640 380"
          preserveAspectRatio="xMidYMid meet"
        >
          <g className="intro-lattice-bonds">
            {LATTICE.bonds.map(([x1, y1, x2, y2, d], n) => (
              <line
                key={n}
                x1={r1(x1)}
                y1={r1(y1)}
                x2={r1(x2)}
                y2={r1(y2)}
                pathLength={1}
                style={{ "--d": `${r1(d)}s` } as React.CSSProperties}
              />
            ))}
          </g>
          <g className="intro-lattice-atoms">
            {LATTICE.sites.map((s, n) => (
              <circle
                key={n}
                cx={r1(s.x)}
                cy={r1(s.y)}
                r={3.2}
                style={
                  {
                    "--dx": `${r1(s.dx)}px`,
                    "--dy": `${r1(s.dy)}px`,
                    "--d": `${r1(s.delay)}s`,
                  } as React.CSSProperties
                }
              />
            ))}
          </g>
        </svg>

        <div className="intro-stage">
          <svg viewBox="4 8 58 46" className="intro-mark">
            {mark}
          </svg>
          <div className="intro-words">
            <span className="intro-title font-display">MRSL</span>
            <span className="intro-sub">Materials Research and Simulation Lab</span>
            <span className="intro-aff">
              <IiucCrest size={22} />
              Dept. of EEE · IIUC
            </span>
          </div>
        </div>

        <div className="intro-readout font-mono">
          <span>MD relaxation · hexagonal lattice</span>
          <span>
            T = <span className="intro-temp" /> K
          </span>
          <span className="intro-converged">structure converged ✓</span>
        </div>

        <button type="button" data-intro-skip tabIndex={-1} className="intro-skip">
          Skip intro
        </button>
      </div>
      <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SCRIPT }} />
    </>
  );
}
