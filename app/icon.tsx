import { ImageResponse } from "next/og";

export const runtime = "edge";
export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          fontSize: 18,
          background: "#0F172A",
          border: "2px solid #334155",
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#F8FAFC",
          borderRadius: 6,
          fontWeight: 800,
          letterSpacing: "-0.02em",
        }}
      >
        C
      </div>
    ),
    { ...size }
  );
}
