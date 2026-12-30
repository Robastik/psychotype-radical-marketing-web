import React from "react";
import type { Metadata } from "next";
import Header from "../components/Header";
import Footer from "../components/Footer";
import ExpressDemo from "./ExpressDemo";

/**
 * Рабочая страница экспресс-генерации — макет процесса (mock-only).
 * Спецификация: docs/EXPRESS-WEB-UI.md (§2–§7); данные и симулятор — ./mock.ts,
 * форма объектов = черновик контракта §8.
 * Индексация закрыта (noindex): снятие — только на боевом запуске с бэкендом.
 */
export const metadata: Metadata = {
  title: "Экспресс-генерация карточек — запуск | eyeCARD",
  description:
    "Экспресс-процесс eyeCARD: фото и технические данные товара → сегменты целевой аудитории → варианты позиционирования → готовые карточки в один проход.",
  robots: { index: false, follow: false },
};

export default function EkspressGeneraciyaAppPage() {
  return (
    <div style={{ backgroundColor: "var(--bg-primary)", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header />
      <main className="main-content" style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        <ExpressDemo />
      </main>
      <Footer />
    </div>
  );
}
