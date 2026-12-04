import { ImageResponse } from "next/og";
import { getAllCaseSlugs, getSeriesCaseBySlug } from "../data/series-data";

// OG-превью кейса серии: satori рендерит PNG на этапе сборки (force-static),
// файловое соглашение сегмента даёт абсолютный og:image без объявления в
// metadata — как в статьях справочника.
export const alt = "Серия eyeCARD «Один товар — 6 аудиторий»";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-static";

export function generateStaticParams() {
  return getAllCaseSlugs().map((slug) => ({ case: slug }));
}

export default async function CaseOgImage({
  params,
}: {
  params: Promise<{ case: string }>;
}) {
  const { case: slug } = await params;
  const c = getSeriesCaseBySlug(slug);
  const title = c ? `${c.name}: один товар — ${c.faces.length} аудитории` : slug;
  const faces = c ? c.faces.map((f) => f.title) : [];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0a0e1a",
          padding: "56px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 40,
              fontWeight: 800,
              color: "#F27318",
              letterSpacing: "0.05em",
            }}
          >
            eyeCARD
          </div>
          <div style={{ display: "flex", fontSize: 22, color: "#8b9bb4" }}>
            eyecard.ru
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              display: "flex",
              fontSize: 20,
              fontWeight: 600,
              color: "#8b9bb4",
              letterSpacing: "0.12em",
            }}
          >
            СЕРИЯ · ОДИН ТОВАР — 6 АУДИТОРИЙ
          </div>
          <div
            style={{
              display: "flex",
              fontSize: title.length > 46 ? 52 : 64,
              fontWeight: 700,
              color: "#e0e7ef",
              lineHeight: 1.15,
              maxWidth: 1050,
            }}
          >
            {title}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, maxWidth: 1050 }}>
            {faces.map((f) => (
              <div
                key={f}
                style={{
                  display: "flex",
                  fontSize: 22,
                  color: "#e0e7ef",
                  border: "1px solid rgba(139,155,180,0.5)",
                  borderRadius: 999,
                  padding: "6px 18px",
                }}
              >
                {f}
              </div>
            ))}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            fontSize: 24,
            fontWeight: 600,
            color: "#F27318",
          }}
        >
          {c ? `${c.faces.length} карточки · полные разборы · промты` : "eyeCARD"}
        </div>
      </div>
    ),
    { ...size },
  );
}
