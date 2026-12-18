import { ImageResponse } from "next/og";

/** The app's icon for the home screen (manifest.ts), drawn like the header's logo: "OL" on ink. */

const SIZES = new Set([180, 192, 512]);

export function generateStaticParams() {
  return [...SIZES].map((size) => ({ size: String(size) }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  if (!SIZES.has(size)) return new Response("Not found", { status: 404 });
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#1f1c17",
          color: "#f8f4eb",
          fontSize: size * 0.4,
          fontWeight: 600,
          letterSpacing: -size * 0.01,
        }}
      >
        OL
      </div>
    ),
    { width: size, height: size },
  );
}
