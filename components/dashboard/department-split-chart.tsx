"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface DepartmentSplitItem {
  id?: string;
  name: string;
  count: number;
  percent: number;
}

const MAX_VISIBLE = 15;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * 15 high-contrast, cohesive colors ordered to maximize hue separation
 * between adjacent shapes in the spiral cluster.
 */
const PALETTE = [
  "#7C3AED", // Violet (brand primary)
  "#F43F5E", // Rose
  "#14B8A6", // Teal
  "#F59E0B", // Amber
  "#3B82F6", // Royal Blue
  "#EC4899", // Pink
  "#10B981", // Emerald
  "#F97316", // Coral Orange
  "#6366F1", // Indigo
  "#84CC16", // Lime
  "#A855F7", // Orchid
  "#06B6D4", // Cyan
  "#FB7185", // Soft Rose
  "#0EA5E9", // Sky
  "#D946EF", // Fuchsia
];

function roundedPolygonPath(
  sides: number,
  radius: number,
  cornerFraction: number,
  rotationDeg: number
) {
  const rot = (rotationDeg * Math.PI) / 180;
  const pts = Array.from({ length: sides }, (_, i) => {
    const a = rot + (i * 2 * Math.PI) / sides;
    return { x: Math.cos(a) * radius, y: Math.sin(a) * radius };
  });

  const parts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const prev = pts[(i - 1 + sides) % sides];
    const curr = pts[i];
    const next = pts[(i + 1) % sides];

    const startX = curr.x + (prev.x - curr.x) * cornerFraction;
    const startY = curr.y + (prev.y - curr.y) * cornerFraction;
    const endX = curr.x + (next.x - curr.x) * cornerFraction;
    const endY = curr.y + (next.y - curr.y) * cornerFraction;

    parts.push(
      i === 0
        ? `M ${startX.toFixed(3)} ${startY.toFixed(3)}`
        : `L ${startX.toFixed(3)} ${startY.toFixed(3)}`
    );
    parts.push(
      `Q ${curr.x.toFixed(3)} ${curr.y.toFixed(3)} ${endX.toFixed(3)} ${endY.toFixed(3)}`
    );
  }
  parts.push("Z");
  return parts.join(" ");
}

function superellipsePath(rx: number, ry: number, exponent: number, rotationDeg = 0) {
  const steps = 40;
  const rot = (rotationDeg * Math.PI) / 180;
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  const parts: string[] = [];

  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const ct = Math.cos(t);
    const st = Math.sin(t);
    const lx = Math.sign(ct) * Math.pow(Math.abs(ct), 2 / exponent) * rx;
    const ly = Math.sign(st) * Math.pow(Math.abs(st), 2 / exponent) * ry;
    const x = lx * cosR - ly * sinR;
    const y = lx * sinR + ly * cosR;
    parts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(3)} ${y.toFixed(3)}`);
  }
  parts.push("Z");
  return parts.join(" ");
}

function lobePath(
  lobes: number,
  baseR: number,
  amp: number,
  rotationDeg = 0
) {
  const steps = 64;
  const rot = (rotationDeg * Math.PI) / 180;
  const parts: string[] = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const r = baseR + amp * Math.cos(lobes * (t - rot));
    const x = Math.cos(t) * r;
    const y = Math.sin(t) * r;
    parts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(3)} ${y.toFixed(3)}`);
  }
  parts.push("Z");
  return parts.join(" ");
}

/**
 * 15 distinct non-circle silhouettes normalized around (0, 0) within ~[-0.95, 0.95].
 */
const SHAPE_PATHS: string[] = [
  // 0: Soft squircle
  superellipsePath(0.84, 0.84, 3.6, 8),
  // 1: Rounded hexagon
  roundedPolygonPath(6, 0.94, 0.28, -30),
  // 2: Soft rounded diamond
  roundedPolygonPath(4, 0.96, 0.34, 0),
  // 3: Rounded pentagon
  roundedPolygonPath(5, 0.95, 0.3, -90),
  // 4: Organic pebble A
  "M 0.12 -0.88 C 0.68 -0.86 0.94 -0.36 0.86 0.22 C 0.78 0.74 0.28 0.92 -0.22 0.86 C -0.74 0.80 -0.96 0.28 -0.86 -0.24 C -0.76 -0.74 -0.36 -0.90 0.12 -0.88 Z",
  // 5: Soft rounded triangle
  roundedPolygonPath(3, 1.0, 0.36, -90),
  // 6: Rounded octagon
  roundedPolygonPath(8, 0.92, 0.26, 22.5),
  // 7: Tilted pill / stadium
  superellipsePath(0.92, 0.64, 2.8, -18),
  // 8: Soft teardrop / leaf
  "M 0.56 -0.68 C 0.90 -0.18 0.82 0.56 0.22 0.84 C -0.36 1.04 -0.88 0.54 -0.84 -0.06 C -0.80 -0.62 -0.14 -0.94 0.38 -0.78 C 0.46 -0.76 0.52 -0.73 0.56 -0.68 Z",
  // 9: Soft quatrefoil / clover
  lobePath(4, 0.78, 0.16, 45),
  // 10: Shield / kite
  "M 0 -0.92 C 0.48 -0.92 0.84 -0.68 0.84 -0.18 C 0.84 0.42 0.38 0.82 0 0.94 C -0.38 0.82 -0.84 0.42 -0.84 -0.18 C -0.84 -0.68 -0.48 -0.92 0 -0.92 Z",
  // 11: Tilted tall squircle
  superellipsePath(0.68, 0.92, 3.2, 20),
  // 12: Rounded heptagon
  roundedPolygonPath(7, 0.93, 0.28, -90),
  // 13: Soft 5-lobe flower
  lobePath(5, 0.78, 0.14, -90),
  // 14: Organic pebble B
  "M -0.18 -0.84 C 0.36 -0.96 0.92 -0.58 0.90 -0.04 C 0.88 0.48 0.44 0.92 -0.14 0.88 C -0.64 0.84 -0.96 0.46 -0.90 -0.08 C -0.84 -0.56 -0.58 -0.76 -0.18 -0.84 Z",
];

interface PlacedNode {
  item: DepartmentSplitItem;
  index: number;
  x: number;
  y: number;
  r: number;
  color: string;
  shapePath: string;
}

function computeClusterLayout(items: DepartmentSplitItem[]): PlacedNode[] {
  const n = items.length;
  if (n === 0) return [];

  const maxCount = Math.max(...items.map((d) => d.count), 1);

  // Base radius shrinks smoothly as the number of teams grows so 10–15 fit comfortably.
  const scaleByCount =
    n === 1
      ? 26
      : n === 2
        ? 23
        : n === 3
          ? 21
          : Math.max(9.8, 35 / Math.sqrt(n + 0.5));

  const nodes = items.map((item, i) => {
    // Square-root scaling makes visual area proportional to headcount,
    // with a floor so small teams remain easy to spot and hover.
    const weight = Math.max(0.58, Math.sqrt(Math.max(1, item.count) / maxCount));
    const r = scaleByCount * weight;

    if (n === 1) {
      return { x: 50, y: 50, r, item, index: i };
    }
    if (n === 2) {
      const secondWeight = Math.max(0.58, Math.sqrt(Math.max(1, items[1].count) / maxCount));
      const dist = (scaleByCount + scaleByCount * secondWeight) * 0.72;
      return {
        x: i === 0 ? 50 - dist * 0.44 : 50 + dist * 0.56,
        y: i === 0 ? 48 : 53,
        r,
        item,
        index: i,
      };
    }
    if (n === 3) {
      const angles = [-Math.PI / 2, (5 * Math.PI) / 6, Math.PI / 6];
      const spread = scaleByCount * 0.88;
      return {
        x: 50 + Math.cos(angles[i]) * spread,
        y: 52 + Math.sin(angles[i]) * spread,
        r,
        item,
        index: i,
      };
    }

    const angle = i * GOLDEN_ANGLE - Math.PI / 2;
    const dist = i === 0 ? 0 : scaleByCount * 0.85 * Math.sqrt(i);
    return {
      x: 50 + Math.cos(angle) * dist,
      y: 50 + Math.sin(angle) * dist,
      r,
      item,
      index: i,
    };
  });

  if (n > 2) {
    // Controlled overlap factor keeps shapes cozy & layered without burying smaller ones.
    const overlapFactor = n <= 3 ? 0.74 : n <= 6 ? 0.79 : 0.83;
    for (let iter = 0; iter < 150; iter++) {
      for (const a of nodes) {
        a.x += (50 - a.x) * 0.03;
        a.y += (50 - a.y) * 0.03;
      }
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.01;
          const target = (a.r + b.r) * overlapFactor;
          if (dist < target) {
            const push = ((target - dist) / dist) * 0.5;
            const total = a.r + b.r;
            const wa = b.r / total;
            const wb = a.r / total;
            a.x -= dx * push * wa;
            a.y -= dy * push * wa;
            b.x += dx * push * wb;
            b.y += dy * push * wb;
          }
        }
      }
    }
  }

  const minX = Math.min(...nodes.map((a) => a.x - a.r));
  const maxX = Math.max(...nodes.map((a) => a.x + a.r));
  const minY = Math.min(...nodes.map((a) => a.y - a.r));
  const maxY = Math.max(...nodes.map((a) => a.y + a.r));
  const w = maxX - minX;
  const h = maxY - minY;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const maxSpan = n === 1 ? 58 : n === 2 ? 78 : n === 3 ? 82 : 90;
  const fit = Math.min(n <= 2 ? 1.15 : 2.2, maxSpan / Math.max(w, h, 1));

  return nodes.map((node, i) => ({
    item: node.item,
    index: i,
    x: 50 + (node.x - cx) * fit,
    y: 50 + (node.y - cy) * fit,
    r: node.r * fit,
    color: PALETTE[i % PALETTE.length],
    shapePath: SHAPE_PATHS[i % SHAPE_PATHS.length],
  }));
}

export function DepartmentSplitChart({ items }: { items: DepartmentSplitItem[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const visibleItems = useMemo(
    () =>
      [...items]
        .filter((item) => item.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, MAX_VISIBLE),
    [items]
  );

  const hiddenCount = useMemo(() => {
    const valid = items.filter((item) => item.count > 0).length;
    return Math.max(0, valid - MAX_VISIBLE);
  }, [items]);

  const nodes = useMemo(() => computeClusterLayout(visibleItems), [visibleItems]);

  const activeIdx = hoveredIdx ?? pinnedIdx;
  const activeNode = activeIdx !== null ? nodes[activeIdx] ?? null : null;

  useEffect(() => {
    if (pinnedIdx === null) return;
    function handleOutside(e: MouseEvent | TouchEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPinnedIdx(null);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, [pinnedIdx]);

  if (nodes.length === 0) {
    return (
      <div className="flex h-[200px] items-center justify-center text-[13px] text-gray-400">
        No department data yet
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <div
        ref={containerRef}
        className="relative mx-auto aspect-square w-full max-w-[270px] select-none"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {nodes.map((node) => {
          const isActive = activeIdx === node.index;
          const isDimmed = activeIdx !== null && !isActive;
          const diameterPct = node.r * 2;
          const countLabel = `${node.item.count} ${node.item.count === 1 ? "member" : "members"}`;

          return (
            <button
              key={node.item.id ?? `${node.item.name}-${node.index}`}
              type="button"
              aria-label={`${node.item.name}: ${countLabel} (${node.item.percent}%)`}
              onFocus={() => setHoveredIdx(node.index)}
              onBlur={() => setHoveredIdx((prev) => (prev === node.index ? null : prev))}
              onClick={() =>
                setPinnedIdx((prev) => (prev === node.index ? null : node.index))
              }
              className={cn(
                "pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-0 bg-transparent p-0 transition-transform duration-200 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]/60 focus-visible:ring-offset-2",
                isActive ? "scale-[1.12]" : "scale-100"
              )}
              style={{
                left: `${node.x}%`,
                top: `${node.y}%`,
                width: `${diameterPct}%`,
                height: `${diameterPct}%`,
                // Larger items sit lower so smaller overlapping teams remain visible & clickable.
                zIndex: isActive ? 40 : node.index + 1,
                opacity: isDimmed ? 0.58 : 1,
                transitionProperty: "transform, opacity",
              }}
            >
              <svg
                viewBox="-1.12 -1.12 2.24 2.24"
                className="pointer-events-none h-full w-full overflow-visible"
                style={{
                  filter: isActive
                    ? `drop-shadow(0 8px 14px ${node.color}55)`
                    : "drop-shadow(0 2px 5px rgba(15,23,42,0.12))",
                }}
                aria-hidden="true"
              >
                <path
                  d={node.shapePath}
                  fill={node.color}
                  fillOpacity={isActive ? 1 : 0.94}
                  stroke="#ffffff"
                  strokeWidth={2}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  className="pointer-events-auto cursor-pointer transition-[fill-opacity] duration-150"
                  onMouseEnter={() => setHoveredIdx(node.index)}
                  onMouseLeave={() =>
                    setHoveredIdx((prev) => (prev === node.index ? null : prev))
                  }
                />
              </svg>
            </button>
          );
        })}

        {activeNode && (
          <div
            role="tooltip"
            className={cn(
              "pointer-events-none absolute z-50 w-max max-w-[196px] rounded-xl border border-gray-900/10 bg-[#14131F]/95 px-3 py-2 text-white shadow-[0_12px_28px_-8px_rgba(20,19,31,0.55)] backdrop-blur-sm transition-opacity duration-150",
              activeNode.x < 28
                ? "left-0"
                : activeNode.x > 72
                  ? "right-0"
                  : "-translate-x-1/2"
            )}
            style={{
              ...(activeNode.x >= 28 && activeNode.x <= 72
                ? { left: `${activeNode.x}%` }
                : {}),
              ...(activeNode.y < 44
                ? { top: `min(calc(${activeNode.y + activeNode.r}% + 8px), calc(100% - 56px))` }
                : { bottom: `min(calc(${100 - (activeNode.y - activeNode.r)}% + 8px), calc(100% - 56px))` }),
            }}
          >
            <div className="flex items-center gap-2">
              <svg
                viewBox="-1.1 -1.1 2.2 2.2"
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              >
                <path d={activeNode.shapePath} fill={activeNode.color} />
              </svg>
              <span className="truncate text-[12px] font-semibold leading-tight text-white">
                {activeNode.item.name}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-3 text-[11px] text-white/75">
              <span>
                {activeNode.item.count}{" "}
                {activeNode.item.count === 1 ? "employee" : "employees"}
              </span>
              <span className="font-semibold text-white">
                {activeNode.item.percent}%
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-[11px] text-gray-400">
        <span>Hover or tap a shape</span>
        {hiddenCount > 0 && (
          <span className="font-medium text-gray-500">+{hiddenCount} more</span>
        )}
      </div>
    </div>
  );
}
