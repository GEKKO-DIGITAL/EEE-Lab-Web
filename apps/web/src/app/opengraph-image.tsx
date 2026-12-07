import { ImageResponse } from "next/og";

import { LAB_MARK } from "@/components/eee/logo";

/** Branded share preview (Facebook, WhatsApp, LinkedIn, X) for every page without its own. */
export const alt = "Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#dce7ff";
const ACCENT = "#6cb8ff";

/** Faint honeycomb for the background, like the site hero. */
function lattice() {
  const a = 34;
  const dx = a * Math.sqrt(3);
  const lines: Array<[number, number, number, number]> = [];
  for (let r = -1; r < 14; r++) {
    for (let c = -1; c < 22; c++) {
      const x = c * dx + (r % 2 ? dx / 2 : 0);
      const y = r * a * 1.5;
      lines.push([x, y, x, y + a], [x, y, x - dx / 2, y - a / 2], [x, y, x + dx / 2, y - a / 2]);
    }
  }
  return lines;
}

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        background: "linear-gradient(135deg, #0a1f6b, #12308f 55%, #1d5fc0)",
        color: "white",
        fontFamily: "serif",
      }}
    >
      <svg width="1200" height="630" style={{ position: "absolute", top: 0, left: 0 }}>
        {lattice().map(([x1, y1, x2, y2], i) => (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="rgba(190,212,255,0.09)"
            strokeWidth="1.2"
          />
        ))}
      </svg>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 90px",
          gap: 28,
          position: "relative",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
          <svg width="150" height="119" viewBox="4 8 58 46">
            {(["ink", "accent"] as const).map((part) => {
              const color = part === "ink" ? INK : ACCENT;
              const m = LAB_MARK[part];
              return [
                ...m.bonds.map(([x1, y1, x2, y2]) => (
                  <line
                    key={`${part}-b-${x2}-${y2}`}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={color}
                    strokeWidth={part === "ink" ? 2.8 : 2.2}
                    strokeLinecap="round"
                  />
                )),
                ...m.atoms.map(([cx, cy, r]) => (
                  <circle key={`${part}-a-${cx}-${cy}`} cx={cx} cy={cy} r={r} fill={color} />
                )),
              ];
            })}
          </svg>
          <div style={{ fontSize: 96, fontWeight: 700, letterSpacing: -2 }}>MRSL</div>
        </div>
        <div style={{ fontSize: 54, fontWeight: 600, lineHeight: 1.1, maxWidth: 1040 }}>
          Materials Research and Simulation Lab
        </div>
        <div
          style={{
            fontSize: 22,
            color: "#bcd6ff",
            letterSpacing: 3,
            textTransform: "uppercase",
            fontFamily: "sans-serif",
          }}
        >
          Department of EEE · International Islamic University Chittagong
        </div>
      </div>
    </div>,
    { ...size },
  );
}
