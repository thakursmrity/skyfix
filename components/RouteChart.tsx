"use client";

import { geoInterpolate, geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import land110 from "world-atlas/land-110m.json";
import { airport, type Airport } from "@/lib/airports";

const topology = land110 as unknown as Topology<{ land: GeometryCollection }>;
const LAND = feature(topology, topology.objects.land);
const W = 900;
const H = 440;

type Leg = { from: string; to: string };
type Props = { from?: string; to?: string; connections: Leg[]; vias: string[]; stage: number };

export default function RouteChart({ from, to, connections, vias, stage }: Props) {
  const a = airport(from);
  const b = airport(to);
  if (!a || !b) return null;
  const onward = connections.map((c) => [airport(c.from), airport(c.to)]).filter((p): p is Airport[] => Boolean(p[0] && p[1]));
  const via = vias.map((v) => airport(v)).filter((p): p is Airport => Boolean(p));
  const points = [a, b, ...onward.flat(), ...via];

  // Centre the projection on the route so flights across the Pacific stay in one piece.
  const middle = geoInterpolate([a.lon, a.lat], [b.lon, b.lat])(0.5);
  const projection = geoMercator()
    .rotate([-middle[0], 0])
    .fitExtent([[110, 90], [W - 110, H - 80]], { type: "MultiPoint", coordinates: points.map((p) => [p.lon, p.lat]) });
  const path = geoPath(projection);
  const arc = (p: Airport, q: Airport) => path({ type: "LineString", coordinates: [[p.lon, p.lat], [q.lon, q.lat]] }) ?? "";
  const main = arc(a, b);

  return (
    <div className="chart-frame">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Map of the cancelled flight from ${a.city} to ${b.city}`} className="block h-auto w-full">
        <path d={path(LAND) ?? ""} fill="#d3dee7" stroke="#9fb3c4" strokeWidth="0.8" />
        <path d={main} fill="none" stroke="#c01f6b" strokeWidth="3" strokeDasharray="4 8" strokeLinecap="round" />
        {onward.map(([p, q]) => (
          <path key={p.code + q.code} d={arc(p, q)} fill="none" stroke="#d98e04" strokeWidth="3" strokeDasharray="7 6" />
        ))}
        {stage >= 3 &&
          via.map((v) => (
            <g key={v.code}>
              <path d={arc(a, v)} pathLength={1} className="draw" fill="none" stroke="#0e8a8f" strokeWidth="2.5" />
              <path d={arc(v, b)} pathLength={1} className="draw" fill="none" stroke="#0e8a8f" strokeWidth="2.5" />
            </g>
          ))}
        {stage >= 3 && stage < 6 && (
          <g>
            <animateMotion dur="3s" repeatCount="indefinite" rotate="auto" path={main} />
            <path d="M-12,0 L-4,-3 L-7,-11 L-3,-11 L5,-3 L13,-3 Q17,0 13,3 L5,3 L-3,11 L-7,11 L-4,3 Z" fill="#12304d" />
          </g>
        )}
        {points.filter((p, i) => points.findIndex((q) => q.code === p.code) === i).map((p) => {
          const [x, y] = projection([p.lon, p.lat]) ?? [0, 0];
          // When two airports nearly touch, the lower one is labelled to its right.
          const crowded = points.some((q) => {
            if (q.code === p.code) return false;
            const [qx, qy] = projection([q.lon, q.lat]) ?? [0, 0];
            return Math.hypot(qx - x, qy - y) < 60 && qy < y;
          });
          return (
            <g key={p.code} transform={`translate(${x},${y})`}>
              {(p.code === a.code || p.code === b.code) && <circle className="pulse-ring" r="14" fill="none" stroke="#c01f6b" strokeWidth="2" />}
              <circle r="6" fill="#fbfdff" stroke="#12304d" strokeWidth="3" />
              <text x={crowded ? 14 : 0} y={crowded ? 6 : -14} textAnchor={crowded ? "start" : "middle"} fontSize="18" fontWeight="800" fill="#12304d" stroke="#fbfdff" strokeWidth="4" paintOrder="stroke">{p.code}</text>
              {!crowded && <text y="24" textAnchor="middle" fontSize="12" fill="#12304d" stroke="#fbfdff" strokeWidth="3" paintOrder="stroke">{p.city}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
