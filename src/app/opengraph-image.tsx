import { ImageResponse } from "next/og";
import { sl } from "@/messages/sl";

// One 1200×630 share image for every route (child segments inherit it).
export const alt = sl.og.alt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Tokens from the dealt :root block in layout.tsx (inverse ground).
const BG = "#26251e";
const INK = "#dfdedb";
const MUTED = "#9e9d99";
const ACCENT = "#2456d6";

export default function Image() {
  const [hand, fence] = sl.og.arms;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: BG,
          color: INK,
          padding: "72px 80px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 20, height: 20, background: ACCENT }} />
          <div style={{ fontSize: 40, fontWeight: 600, letterSpacing: "-0.02em" }}>{sl.brand}</div>
          <div style={{ fontSize: 24, color: MUTED, marginLeft: 12 }}>{sl.og.kicker}</div>
        </div>
        <div style={{ display: "flex", fontSize: 72, lineHeight: 1.08, letterSpacing: "-0.035em", maxWidth: 1000 }}>
          {sl.og.headline}
        </div>
        <div style={{ display: "flex", gap: 24, fontSize: 28 }}>
          <div style={{ display: "flex", border: `2px solid ${MUTED}`, color: MUTED, padding: "14px 22px" }}>{hand}</div>
          <div style={{ display: "flex", background: ACCENT, color: "#ffffff", padding: "16px 24px" }}>{fence}</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
