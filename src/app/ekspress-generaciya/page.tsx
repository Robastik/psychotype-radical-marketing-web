import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import Header from "../components/Header";
import Footer from "../components/Footer";

/**
 * Рабочая страница экспресс-генерации — заглушка до этапа реализации.
 * Индексация закрыта (noindex): страница не услуга, а будущий инструмент.
 */
export const metadata: Metadata = {
  title: "Экспресс-генерация карточек — запуск | eyeCARD",
  robots: { index: false, follow: false },
};

export default function EkspressGeneraciyaAppPage() {
  return (
    <div style={{ backgroundColor: "var(--bg-secondary)", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header />
      <main className="main-content" style={{ flex: 1, display: "flex", alignItems: "center" }}>
        <div className="container" style={{ maxWidth: "760px", padding: "96px 24px" }}>
          <article className="card" style={{ padding: "48px 44px", borderLeft: "3px solid var(--primary)" }}>
            <span className="technical-data" style={{ display: "block", marginBottom: "14px", fontSize: "11px", letterSpacing: "1.5px", textTransform: "uppercase", color: "var(--accent)" }}>
              [ status ]: готовится к запуску
            </span>
            <h1 style={{ fontSize: "30px", fontWeight: "700", lineHeight: "1.25", marginBottom: "18px", color: "var(--primary)" }}>
              Экспресс-генерация карточек
            </h1>
            <p style={{ fontSize: "16px", lineHeight: "1.7", color: "var(--text-secondary, #4b5563)", marginBottom: "14px" }}>
              Инструмент запускается следующим этапом: определение естественной гравитации товара,
              варианты психологических профилей, промпты и генерация карточек — в один проход.
            </p>
            <p style={{ fontSize: "16px", lineHeight: "1.7", color: "var(--text-secondary, #4b5563)" }}>
              О том, как устроен экспресс-вариант, — на странице сервиса. Новости о запуске —
              в Telegram-канале eyeCARD.
            </p>
            <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", marginTop: "28px" }}>
              <Link href="/ekspress-generaciya-kartochek" className="btn-primary" style={{ padding: "14px 28px" }}>
                Как это работает
              </Link>
              <a href="https://t.me/eyeCARD_official" target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ color: "var(--primary)", borderColor: "var(--border-color)" }}>
                Следить в Telegram
              </a>
            </div>
          </article>
        </div>
      </main>
      <Footer />
    </div>
  );
}
