"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { speedToColor } from "@/components/ride-map";
import { formatDuration, formatDate } from "@/lib/utils";
import { formatCo2Saved } from "@/lib/co2";
import type { BoschActivityDetail, BoschActivitySummary } from "@/types/bosch";

type Format = "story" | "square";

// ── Typography: DIN is Bosch's typeface (German engineering precision)
const FONT_VALUE  = (px: number) => `800 ${px}px "DIN Alternate","DIN Condensed","Arial Black",Impact,sans-serif`;
const FONT_LABEL  = (px: number) => `600 ${px}px "DIN Condensed","Arial Narrow Bold","Arial Narrow",Arial,sans-serif`;
const FONT_UNIT   = (px: number) => `500 ${px}px "DIN Condensed","Arial Narrow",Arial,sans-serif`;

// ── CARTO @2x tiles
const TILE_SIZE = 512;

// ── Layout: all positional constants in one object per format
const CARD = {
  story: {
    W: 1080, H: 1920, PAD: 80,
    TOP_H: 280, BOT_Y: 1150,
    // Logo: logo-dark.png drawn directly; LOGO_Y is top-edge, LOGO_H is height
    LOGO_Y: 46, LOGO_H: 96,
    PILL_Y: 58, PILL_H: 58,
    S1_LBL: 1310, S1_VAL: 1428,
    S2_LBL: 1510, S2_VAL: 1628,
    COL2:   540,
    V_PX: 96, L_PX: 29, U_PX: 43,
    DOT_R: 7,
  },
  square: {
    W: 1080, H: 1080, PAD: 80,
    TOP_H: 200, BOT_Y: 530,
    LOGO_Y: 40, LOGO_H: 70,
    PILL_Y: 46, PILL_H: 48,
    S1_LBL: 634, S1_VAL: 710,
    S2_LBL: 766, S2_VAL: 842,
    COL2:   540,
    V_PX: 68, L_PX: 22, U_PX: 30,
    DOT_R: 5,
  },
} as const;

type C = {
  W: number; H: number; PAD: number; TOP_H: number; BOT_Y: number;
  LOGO_Y: number; LOGO_H: number;
  PILL_Y: number; PILL_H: number;
  S1_LBL: number; S1_VAL: number; S2_LBL: number; S2_VAL: number; COL2: number;
  V_PX: number; L_PX: number; U_PX: number; DOT_R: number;
};

// ── Component ─────────────────────────────────────────────────────────────────

interface ShareRideButtonProps {
  activity: BoschActivitySummary;
  details: BoschActivityDetail[];
}

export function ShareRideButton({ activity, details }: ShareRideButtonProps) {
  const [open, setOpen]     = useState(false);
  const [format, setFormat] = useState<Format>("story");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const points = details
    .filter((d) => d.latitude && d.longitude)
    .map((d) => ({ lat: d.latitude, lng: d.longitude, speed: d.speed ?? 0 }));

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    void drawCard(canvas, format, activity, points);
  }, [format, activity, points]);

  useEffect(() => { if (open) draw(); }, [open, draw]);

  if (points.length < 2) return null;

  const dateStr  = activity.startTime.slice(0, 10);
  const slug     = (activity.title || "ebike-ride").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const fileName = `${dateStr}-${slug}.png`;

  async function handleShare() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: activity.title || "eBike Ride",
          text: `My ride: ${(activity.distance / 1000).toFixed(1)} km 🚴` }); }
        catch (err) { if ((err as Error)?.name !== "AbortError") downloadCanvas(canvas, fileName); }
      } else { downloadCanvas(canvas, fileName); }
    }, "image/png");
  }

  return (
    <>
      <Button variant="outline" size="sm" className="cursor-pointer text-xs" onClick={() => setOpen(true)}>
        <ShareIcon />Share
      </Button>

      {open && (
        <div className="fixed inset-0 z-[2000] bg-background flex flex-col items-center justify-start pt-14 p-4 overflow-auto">
          <button type="button" onClick={() => setOpen(false)}
            className="absolute top-4 right-4 bg-white text-black rounded-lg px-3 py-2 text-sm font-medium shadow-lg cursor-pointer hover:bg-gray-100 transition-colors flex items-center gap-1.5">
            <CloseIcon />Close
          </button>

          <div className="flex gap-1 bg-secondary rounded-lg p-1 mb-4">
            {(["story", "square"] as Format[]).map((f) => (
              <button key={f} type="button" onClick={() => setFormat(f)}
                className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer transition-colors ${
                  format === f ? "bg-emerald-500 text-white" : "text-muted-foreground hover:bg-secondary-foreground/10"
                }`}>
                {f === "story" ? "Story 9:16" : "Square 1:1"}
              </button>
            ))}
          </div>

          <canvas ref={canvasRef}
            className="rounded-xl shadow-2xl border border-border block max-h-[68vh] max-w-[92vw] w-auto h-auto" />

          <div className="flex gap-3 mt-5">
            <Button onClick={handleShare} className="cursor-pointer"><ShareIcon />Share</Button>
            <Button variant="outline" onClick={() => { const c = canvasRef.current; if(c) downloadCanvas(c, fileName); }} className="cursor-pointer">
              <DownloadIcon />Download
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

// ── Canvas utilities ──────────────────────────────────────────────────────────

function downloadCanvas(canvas: HTMLCanvasElement, fileName: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = fileName; a.click();
    URL.revokeObjectURL(url);
  }, "image/png");
}

// ── Web Mercator ──────────────────────────────────────────────────────────────

const mercX = (lon: number) => (lon + 180) / 360;
const mercY = (lat: number) => {
  const r = lat * Math.PI / 180;
  return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2;
};

function pickZoom(
  minLat: number, maxLat: number, minLon: number, maxLon: number,
  rW: number, rH: number,
): number {
  for (let z = 16; z >= 3; z--) {
    const n  = Math.pow(2, z) * TILE_SIZE;
    const dx = (mercX(maxLon) - mercX(minLon)) * n;
    const dy = (mercY(minLat) - mercY(maxLat)) * n;
    if (dx <= rW * 0.62 && dy <= rH * 0.62) return z;
  }
  return 5;
}

async function loadTile(z: number, x: number, y: number): Promise<HTMLImageElement | null> {
  const max = Math.pow(2, z);
  if (x < 0 || y < 0 || x >= max || y >= max) return null;
  const sub = ["a","b","c","d"][Math.abs(x+y) % 4];
  // dark_all: dark background WITH street labels — most authentic GPS-app look
  const url = `https://${sub}.basemaps.cartocdn.com/dark_all/${z}/${x}/${y}@2x.png`;
  return new Promise((resolve) => {
    const img = new Image(); img.crossOrigin = "anonymous";
    img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = url;
  });
}

// ── Main render ───────────────────────────────────────────────────────────────

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function drawCard(
  canvas: HTMLCanvasElement, format: Format,
  activity: BoschActivitySummary,
  pts: { lat: number; lng: number; speed: number }[],
) {
  const c = CARD[format];
  canvas.width = c.W; canvas.height = c.H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Load the full Bosch logo (circular icon + red BOSCH wordmark) in parallel with tiles
  const [boschLogo] = await Promise.all([
    loadImage("/brand/logo-dark.png"),
  ]);

  // 1 ── Deep dark base
  ctx.fillStyle = "#080C14";
  ctx.fillRect(0, 0, c.W, c.H);

  // 2 ── Map tiles (full bleed) + route
  const gotTiles = await drawMapAndRoute(ctx, pts, c.W, c.H);
  if (!gotTiles) drawRouteFallback(ctx, pts, c.PAD, Math.round(c.TOP_H * 0.9), c.W - c.PAD*2, Math.round(c.BOT_Y * 0.8));

  // 3 ── Top scrim
  const tg = ctx.createLinearGradient(0, 0, 0, c.TOP_H);
  tg.addColorStop(0,    "rgba(5,10,20,0.94)");
  tg.addColorStop(0.42, "rgba(5,10,20,0.82)");
  tg.addColorStop(0.78, "rgba(5,10,20,0.38)");
  tg.addColorStop(1,    "rgba(5,10,20,0)");
  ctx.fillStyle = tg; ctx.fillRect(0, 0, c.W, c.TOP_H);

  // 4 ── Bottom scrim (steep fade for readability)
  const bg = ctx.createLinearGradient(0, c.BOT_Y, 0, c.H);
  bg.addColorStop(0,    "rgba(5,10,20,0)");
  bg.addColorStop(0.16, "rgba(5,10,20,0.68)");
  bg.addColorStop(0.40, "rgba(5,10,20,0.90)");
  bg.addColorStop(1,    "rgba(5,10,20,0.98)");
  ctx.fillStyle = bg; ctx.fillRect(0, c.BOT_Y, c.W, c.H - c.BOT_Y);

  // 5 ── Bosch logo: real brand asset (white circular icon + red BOSCH wordmark).
  //   logo-dark.png is purpose-made for dark backgrounds — draw it directly with
  //   no CSS filter so the brand red (#E2001A) is preserved.
  let logoRight: number;
  if (boschLogo) {
    const logoW = c.LOGO_H * (boschLogo.width / boschLogo.height); // ~4.47×height
    ctx.drawImage(boschLogo, c.PAD, c.LOGO_Y, logoW, c.LOGO_H);
    logoRight = c.PAD + logoW;
  } else {
    // Fallback: programmatic icon + red wordmark if the asset fails to load.
    const logoCX = c.PAD + c.LOGO_H / 2;
    const logoCY = c.LOGO_Y + c.LOGO_H / 2;
    const logoR  = c.LOGO_H / 2;
    drawBoschIcon(ctx, logoCX, logoCY, logoR);
    ctx.fillStyle = "#E2001A";  // Bosch brand red
    ctx.font = FONT_VALUE(Math.round(logoR * 1.30));
    ctx.textBaseline = "middle";
    ctx.fillText("BOSCH", logoCX + logoR + Math.round(logoR * 0.36), logoCY);
    ctx.textBaseline = "alphabetic";
    logoRight = logoCX + logoR + Math.round(logoR * 0.36) + ctx.measureText("BOSCH").width;
  }

  // 6 ── Date pill (top right, glass) — returns its left edge for CO₂ placement
  const pillLeft = drawDatePill(ctx, c, formatDate(activity.startTime));

  // 7 ── CO₂ saved, compact, in the top gap between logo and date pill
  drawCo2Top(ctx, c, formatCo2Saved(activity.distance), logoRight, pillLeft);

  // 8 ── Bosch-red separator above stats
  ctx.strokeStyle = "#E2001A";
  ctx.lineWidth = format === "story" ? 3 : 2.5;
  ctx.lineCap = "round";
  const sepY = c.S1_LBL - (format === "story" ? 44 : 34);
  ctx.beginPath(); ctx.moveTo(c.PAD, sepY); ctx.lineTo(c.W - c.PAD, sepY); ctx.stroke();

  // 9 ── Stats grid (no title)
  const distKm  = (activity.distance / 1000).toFixed(1);
  const timeStr = formatDuration(activity.durationWithoutStops / 60);
  const maxSpd  = activity.speed.maximum.toFixed(1);
  const avgSpd  = activity.speed.average.toFixed(1);

  drawStat(ctx, c.PAD,  c.S1_LBL, c.S1_VAL, "DISTANCE",  distKm,  "km",   "#00E5B0", c);
  drawStat(ctx, c.COL2, c.S1_LBL, c.S1_VAL, "TIME",      timeStr, "",     "#4DA8FF", c);
  drawStat(ctx, c.PAD,  c.S2_LBL, c.S2_VAL, "MAX SPEED", maxSpd,  "km/h", "#FFB800", c);
  drawStat(ctx, c.COL2, c.S2_LBL, c.S2_VAL, "AVG SPEED", avgSpd,  "km/h", "#FF7B3A", c);
}

// ── Map + route (full bleed, no clip) ─────────────────────────────────────────

async function drawMapAndRoute(
  ctx: CanvasRenderingContext2D,
  pts: { lat: number; lng: number; speed: number }[],
  W: number, H: number,
): Promise<boolean> {
  const lats = pts.map(p => p.lat), lons = pts.map(p => p.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLon = Math.min(...lons), maxLon = Math.max(...lons);
  const cLat = (minLat+maxLat)/2, cLon = (minLon+maxLon)/2;

  const z  = pickZoom(minLat, maxLat, minLon, maxLon, W, H);
  const n  = Math.pow(2, z) * TILE_SIZE;
  const cx = mercX(cLon) * n, cy = mercY(cLat) * n;

  const left = cx - W/2, top = cy - H/2;
  const minTX = Math.floor(left/TILE_SIZE), maxTX = Math.floor((left+W)/TILE_SIZE);
  const minTY = Math.floor(top/TILE_SIZE),  maxTY = Math.floor((top+H)/TILE_SIZE);

  if ((maxTX-minTX+1)*(maxTY-minTY+1) > 36) return false;

  const fetches = [] as Promise<{img:HTMLImageElement|null;tx:number;ty:number}>[];
  for (let tx=minTX; tx<=maxTX; tx++)
    for (let ty=minTY; ty<=maxTY; ty++)
      fetches.push(loadTile(z,tx,ty).then(img=>({img,tx,ty})));

  const tiles  = await Promise.all(fetches);
  const loaded = tiles.filter(t=>t.img!==null);
  if (loaded.length === 0) return false;

  // Draw tiles at 70% opacity
  ctx.globalAlpha = 0.70;
  for (const {img,tx,ty} of loaded) {
    if (!img) continue;
    ctx.drawImage(img, tx*TILE_SIZE-left, ty*TILE_SIZE-top, TILE_SIZE, TILE_SIZE);
  }
  ctx.globalAlpha = 1;

  // Route projection helpers
  const toX = (lon: number) => mercX(lon) * n - left;
  const toY = (lat: number) => mercY(lat) * n - top;
  const step = Math.max(1, Math.floor(pts.length/500));

  // Pass 1: glow (wide, blurred via globalAlpha + thick stroke)
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 26; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (let i=0; i<pts.length-step; i+=step) {
    const p1=pts[i], p2=pts[Math.min(i+step,pts.length-1)];
    ctx.strokeStyle = speedToColor(p1.speed);
    ctx.beginPath(); ctx.moveTo(toX(p1.lng),toY(p1.lat)); ctx.lineTo(toX(p2.lng),toY(p2.lat)); ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Pass 2: crisp route
  ctx.lineWidth = 9; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (let i=0; i<pts.length-step; i+=step) {
    const p1=pts[i], p2=pts[Math.min(i+step,pts.length-1)];
    ctx.strokeStyle = speedToColor(p1.speed);
    ctx.beginPath(); ctx.moveTo(toX(p1.lng),toY(p1.lat)); ctx.lineTo(toX(p2.lng),toY(p2.lat)); ctx.stroke();
  }

  // Start/end markers with white ring
  drawMarker(ctx, toX(pts[0].lng), toY(pts[0].lat), "#22c55e", 14);
  drawMarker(ctx, toX(pts[pts.length-1].lng), toY(pts[pts.length-1].lat), "#ef4444", 14);

  return true;
}

function drawMarker(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, r: number) {
  // White halo
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath(); ctx.arc(x,y,r+3,0,Math.PI*2); ctx.fill();
  // Colored fill
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
}

/** Equirectangular fallback route (no tiles). */
function drawRouteFallback(
  ctx: CanvasRenderingContext2D,
  pts: { lat: number; lng: number; speed: number }[],
  rx: number, ry: number, rw: number, rh: number,
) {
  const pad = 48;
  const cosLat = Math.cos(((Math.min(...pts.map(p=>p.lat))+Math.max(...pts.map(p=>p.lat)))/2)*(Math.PI/180));
  const px = pts.map(p=>({x:p.lng*cosLat, y:p.lat, speed:p.speed}));
  const minX=Math.min(...px.map(p=>p.x)), maxX=Math.max(...px.map(p=>p.x));
  const minY=Math.min(...px.map(p=>p.y)), maxY=Math.max(...px.map(p=>p.y));
  const sc = Math.min((rw-pad*2)/(maxX-minX||1e-6),(rh-pad*2)/(maxY-minY||1e-6));
  const ox = rx+(rw-(maxX-minX)*sc)/2, oy = ry+(rh-(maxY-minY)*sc)/2;
  const tx=(x:number)=>ox+(x-minX)*sc, ty=(y:number)=>oy+(maxY-y)*sc;
  const step=Math.max(1,Math.floor(px.length/400));
  ctx.lineWidth=8; ctx.lineCap="round"; ctx.lineJoin="round";
  for (let i=0;i<px.length-step;i+=step) {
    const p1=px[i],p2=px[Math.min(i+step,px.length-1)];
    ctx.strokeStyle=speedToColor(p1.speed);
    ctx.beginPath();ctx.moveTo(tx(p1.x),ty(p1.y));ctx.lineTo(tx(p2.x),ty(p2.y));ctx.stroke();
  }
  drawMarker(ctx,tx(px[0].x),ty(px[0].y),"#22c55e",11);
  drawMarker(ctx,tx(px[px.length-1].x),ty(px[px.length-1].y),"#ef4444",11);
}

// ── UI elements ───────────────────────────────────────────────────────────────

/** Draws the Bosch circular logo (two rings + H shape) in white. */
function drawBoschIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  const lw = Math.max(2, r * 0.085);
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.fillStyle   = "rgba(255,255,255,0.95)";
  ctx.lineWidth   = lw;
  ctx.lineCap     = "butt";

  // Outer ring
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.98, 0, Math.PI*2); ctx.stroke();
  // Inner ring
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.72, 0, Math.PI*2); ctx.stroke();

  // H-shape
  const bw = r * 0.175, bh = r * 0.56, hg = r * 0.20, ch = lw * 1.5;
  ctx.fillRect(cx-hg-bw, cy-bh/2, bw, bh);   // left bar
  ctx.fillRect(cx+hg,    cy-bh/2, bw, bh);   // right bar
  ctx.fillRect(cx-hg,    cy-ch/2, hg*2, ch); // crossbar

  ctx.restore();
}

/** Glass pill for the date. Returns the pill's left x edge. */
function drawDatePill(ctx: CanvasRenderingContext2D, c: C, text: string): number {
  const fontSize = Math.round(c.V_PX * 0.27);
  ctx.font = FONT_LABEL(fontSize);
  const tw = ctx.measureText(text).width;
  const pw = tw + 44, ph = c.PILL_H, px = c.W - c.PAD - pw, py = c.PILL_Y;
  const pr = ph / 2;

  ctx.fillStyle = "rgba(255,255,255,0.11)";
  ctx.beginPath(); ctx.roundRect(px, py, pw, ph, pr); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.24)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(px, py, pw, ph, pr); ctx.stroke();

  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.textBaseline = "middle";
  ctx.fillText(text, px + 22, py + ph/2);
  ctx.textBaseline = "alphabetic";
  return px;
}

/**
 * Compact CO₂-saved readout placed in the top band, centered in the gap between
 * the logo (gapLeft) and the date pill (gapRight). Plain text — no box/border.
 * Renders "🌱 <value> CO₂": value in eco-teal, the CO₂ suffix dimmer.
 */
function drawCo2Top(
  ctx: CanvasRenderingContext2D, c: C, value: string,
  gapLeft: number, gapRight: number,
) {
  const midY = c.LOGO_Y + c.LOGO_H / 2;
  const gapW = gapRight - gapLeft;
  if (gapW < 60) return; // no room — skip rather than overlap

  const leaf = "🌱 ";
  const suffix = " CO₂";

  // Auto-fit: shrink the type until the whole line fits the gap with margin.
  let px = Math.round(c.LOGO_H * 0.42);
  let lw: number;
  for (;;) {
    ctx.font = FONT_VALUE(px);
    const w = ctx.measureText(leaf + value).width;
    ctx.font = FONT_LABEL(Math.round(px * 0.72));
    lw = w + ctx.measureText(suffix).width;
    if (lw <= gapW - 24 || px <= 18) break;
    px -= 2;
  }

  const startX = gapLeft + (gapW - lw) / 2;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  // 🌱 + value (eco teal)
  ctx.fillStyle = "rgba(0,229,176,0.95)";
  ctx.font = FONT_VALUE(px);
  ctx.fillText(leaf + value, startX, midY);
  const vw = ctx.measureText(leaf + value).width;

  // CO₂ suffix (dim white)
  ctx.fillStyle = "rgba(255,255,255,0.50)";
  ctx.font = FONT_LABEL(Math.round(px * 0.72));
  ctx.fillText(suffix, startX + vw, midY);

  ctx.textBaseline = "alphabetic";
}

function drawStat(
  ctx: CanvasRenderingContext2D,
  x: number, lblY: number, valY: number,
  label: string, value: string, unit: string, color: string, c: C,
) {
  // Colored accent dot
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x + c.DOT_R, lblY - c.DOT_R, c.DOT_R, 0, Math.PI*2); ctx.fill();

  // Label
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = FONT_LABEL(c.L_PX);
  ctx.textBaseline = "alphabetic";
  ctx.fillText(label, x + c.DOT_R*2 + 9, lblY);

  // Value
  ctx.fillStyle = color;
  ctx.font = FONT_VALUE(c.V_PX);
  const vw = ctx.measureText(value).width;
  ctx.fillText(value, x, valY);

  // Unit
  if (unit) {
    ctx.fillStyle = "rgba(255,255,255,0.48)";
    ctx.font = FONT_UNIT(c.U_PX);
    ctx.fillText(unit, x + vw + 11, valY);
  }
}

// ── Icons ─────────────────────────────────────────────────────────────────────

function ShareIcon() {
  return <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>;
}
function DownloadIcon() {
  return <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>;
}
function CloseIcon() {
  return <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>;
}
