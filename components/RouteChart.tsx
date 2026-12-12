"use client";

import { useEffect, useState } from "react";

// stage -1: calm idle flight. 0: reading. 1: cancellation hits. 2: alternatives. 3: carbon. 4: compensation. 5 and 6: rerouted and landed.
type Props = { stage: number };

const NODES = {
  DEL: { x: 100, y: 320, coords: "28.56 N  77.10 E" },
  LHR: { x: 610, y: 300, coords: "51.47 N  0.45 W" },
  EDI: { x: 800, y: 130, coords: "55.95 N  3.37 W" },
};

const ORIGINAL = "M100,320 Q355,60 610,300";
const CONNECTION = "M610,300 Q740,230 800,130";
const ALTS = [
  { d: "M100,320 Q355,190 610,300", color: "#0e8a8f", tag: "direct", tx: 355, ty: 252 },
  { d: "M100,320 Q330,400 610,300", color: "#2b6cb0", tag: "1 stop", tx: 342, ty: 356 },
  { d: "M100,320 Q355,-60 610,300", color: "#6b4fb3", tag: "next day", tx: 355, ty: 125 },
];

function Plane({ rotate = 0 }: { rotate?: number }) {
  return (
    <g transform={`rotate(${rotate}) scale(1.5)`}>
      <path d="M-14,0 L-4,-3 L-8,-12 L-4,-12 L6,-3 L16,-3 Q20,0 16,3 L6,3 L-4,12 L-8,12 L-4,3 Z" fill="#12304d" stroke="#fbfdff" strokeWidth="1.2" />
    </g>
  );
}

function Leaf({ x, y, delay }: { x: number; y: number; delay: number }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <g className="pop" style={{ animationDelay: `${delay}ms` }}>
        <circle r="11" fill="#fbfdff" stroke="#1c8a55" strokeWidth="1.5" />
        <path d="M-5,4 C-5,-5 2,-6 6,-6 C6,0 3,6 -5,4 Z M-5,4 L1,-2" fill="#1c8a55" stroke="#fbfdff" strokeWidth="0.8" />
      </g>
    </g>
  );
}

export default function RouteChart({ stage }: Props) {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(m.matches);
    const on = () => setReduce(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  const idle = stage < 0;
  const cancelled = stage >= 1;
  const rerouting = stage >= 5;

  return (
    <div className="chart-frame">
      <svg
        viewBox="0 0 900 420"
        role="img"
        aria-label="Route chart from Delhi to London to Edinburgh. When a flight is cancelled the route breaks and alternatives appear."
        className="block h-auto w-full"
        style={{ fontFamily: "var(--font-sans)" }}
      >
        <defs>
          <pattern id="grat" width="60" height="60" patternUnits="userSpaceOnUse">
            <path d="M60,0 L0,0 0,60" fill="none" stroke="#12304d" strokeOpacity="0.1" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="900" height="420" fill="url(#grat)" />

        {/* edge ticks */}
        {Array.from({ length: 14 }).map((_, i) => (
          <path key={i} d={`M${(i + 1) * 60},0 v8 M${(i + 1) * 60},420 v-8`} stroke="#12304d" strokeOpacity="0.4" />
        ))}

        {/* original route */}
        <path
          d={ORIGINAL}
          fill="none"
          stroke={cancelled ? "#c01f6b" : "#12304d"}
          strokeWidth="2.5"
          strokeDasharray={cancelled ? "3 8" : "0"}
          strokeLinecap="round"
          opacity={rerouting ? 0.35 : 1}
        />
        <path
          d={CONNECTION}
          fill="none"
          stroke={cancelled ? "#d98e04" : "#12304d"}
          strokeWidth="2.5"
          strokeDasharray={cancelled ? "6 6" : "0"}
          strokeLinecap="round"
          opacity={rerouting ? 0.5 : 1}
        />

        {/* alternatives */}
        {stage >= 2 &&
          ALTS.map((a, i) => (
            <g key={a.tag} opacity={rerouting && i !== 0 ? 0.22 : 1} style={{ transition: "opacity .6s" }}>
              <path
                d={a.d}
                pathLength={1}
                className="draw"
                style={{ animationDelay: `${i * 350}ms` }}
                fill="none"
                stroke={a.color}
                strokeWidth={rerouting && i === 0 ? 5 : 3}
                strokeLinecap="round"
              />
              <g className="fade-in" style={{ animationDelay: `${900 + i * 350}ms` }}>
                <rect x={a.tx - 30} y={a.ty - 11} width="60" height="22" rx="3" fill="#fbfdff" stroke={a.color} />
                <text x={a.tx} y={a.ty + 4.5} textAnchor="middle" fontSize="12" fontWeight="600" fill="#12304d">
                  {a.tag}
                </text>
              </g>
            </g>
          ))}

        {stage >= 3 && ALTS.map((a, i) => <Leaf key={a.tag} x={a.tx + 44} y={a.ty} delay={i * 220} />)}

        {/* airports */}
        {Object.entries(NODES).map(([code, n]) => {
          const risky = code === "EDI" && cancelled;
          return (
            <g key={code}>
              {risky && <circle className="pulse-ring" cx={n.x} cy={n.y} r="14" fill="none" stroke="#d98e04" strokeWidth="2" />}
              {code === "DEL" && stage === 0 && <circle className="pulse-ring" cx={n.x} cy={n.y} r="14" fill="none" stroke="#c01f6b" strokeWidth="2" />}
              <circle cx={n.x} cy={n.y} r="7" fill="#fbfdff" stroke={risky ? "#d98e04" : "#12304d"} strokeWidth="3" />
              <text x={n.x} y={n.y + (code === "EDI" ? -18 : 28)} textAnchor="middle" fontSize="17" fontWeight="800" fill="#12304d" style={{ fontStretch: "80%" }}>
                {code}
              </text>
              <text x={n.x} y={n.y + (code === "EDI" ? -33 : 43)} textAnchor="middle" fontSize="10.5" fill="#12304d" opacity="0.6" style={{ fontStretch: "112%" }}>
                {n.coords}
              </text>
            </g>
          );
        })}
        {stage >= 1 && (
          <g className="fade-in">
            <rect x="740" y="146" width="66" height="22" rx="3" fill="#d98e04" />
            <text x="773" y="161" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fbfdff">at risk</text>
          </g>
        )}
        {rerouting && (
          <g transform={`translate(${NODES.LHR.x},${NODES.LHR.y - 30})`}>
            <g className="check-in">
              <circle r="13" fill="#1c8a55" />
              <path d="M-6,0 L-2,5 L7,-5" fill="none" stroke="#fbfdff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        )}

        {/* cancellation mark */}
        {cancelled && (
          <g transform="translate(355,185)">
            <g className="pop">
              <circle r="18" fill="#c01f6b" />
              <path d="M-7,-7 L7,7 M7,-7 L-7,7" stroke="#fbfdff" strokeWidth="3.5" strokeLinecap="round" />
            </g>
          </g>
        )}
        {stage === 4 && (
          <g transform="translate(395,175)">
            <g className="coin">
              <circle r="13" fill="#d98e04" stroke="#fbfdff" strokeWidth="2" />
              <text y="5" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fbfdff">€</text>
            </g>
          </g>
        )}

        {/* planes */}
        {idle && (
          <g>
            {!reduce && (
              <animateMotion dur="11s" repeatCount="indefinite" rotate="auto" path={`${ORIGINAL} ${CONNECTION.replace("M610,300", "")}`} />
            )}
            <Plane />
          </g>
        )}
        {stage === 0 && (
          <g>
            {!reduce && <animateMotion dur="2.6s" repeatCount="indefinite" rotate="auto" path={ORIGINAL} />}
            <Plane />
          </g>
        )}
        {stage >= 1 && stage <= 4 && (
          <g transform="translate(298,190)">
            <g className="shudder">
              <Plane rotate={28} />
            </g>
          </g>
        )}
        {rerouting && (
          <g key="reroute">
            {reduce ? (
              <g transform={`translate(${NODES.LHR.x},${NODES.LHR.y})`}><Plane rotate={-30} /></g>
            ) : (
              <g>
                <animateMotion dur="2.4s" repeatCount="1" fill="freeze" rotate="auto" path={ALTS[0].d} />
                <Plane />
              </g>
            )}
          </g>
        )}
      </svg>
    </div>
  );
}
