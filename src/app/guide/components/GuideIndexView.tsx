"use client";

import { useState } from "react";
import Link from "next/link";
import Header from "@/app/components/Header";
import Footer from "@/app/components/Footer";
import Breadcrumbs from "@/app/components/Breadcrumbs";
import { guideData } from "@/app/guide/data/guide-data";
import GuideSidebar from "@/app/guide/components/GuideSidebar";
import { isEchoSubsection, subsectionKey } from "@/lib/guide-toc";
import styles from "../guide.module.css";

/**
 * Визуальная часть хаба `/guide`. Вынесена из `page.tsx`, потому что
 * client-компонент не может экспортировать `metadata`: пока страница была
 * `"use client"`, хаб наследовал метаданные корневого layout — включая
 * canonical на главную.
 */
export default function GuideIndexView() {
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  return (
    <div className={styles.guidePage}>
      <Header />
      <Breadcrumbs items={[
        { label: "Главная", href: "/" },
        { label: "Методический справочник" },
      ]} />
      <div className={styles.guideContainer}>
        <GuideSidebar />
        <main className={styles.guideMain}>
          <div className={styles.guideContent}>
            <h1 className={styles.guideTitle}>Методический справочник eyeCARD</h1>
            <p className={styles.paragraph}>
              Пошаговое руководство по методу: от теории до практики. Каждый документ — один
              узкий вопрос, 1–3 экрана чтения.
            </p>

            <div className={styles.indexGrid}>
              {guideData.sections.map((section) => (
                <div key={section.code} className={styles.indexCard}>
                  <h2 className={styles.indexCardTitle}>{section.title}</h2>
                  <ul className={styles.indexDocList}>
                    {section.subsections.map((subsection) => (
                      <li key={subsectionKey(subsection)}>
                        {!isEchoSubsection(subsection) && (
                          <div className={styles.indexSubsectionTitle}>{subsection.title}</div>
                        )}
                        <ul className={styles.indexSubsectionDocList}>
                          {subsection.docs.map((doc) => (
                            <li key={doc.code}>
                              <Link
                                href={`/guide/${doc.slug}`}
                                className={styles.inlineLink}
                              >
                                <span className={styles.indexDocCode}>{doc.code}</span>{" "}
                                {doc.shortTitle}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
      <Footer />
      <button
        className={styles.mobileSidebarToggle}
        onClick={() => setIsMobileNavOpen(!isMobileNavOpen)}
        aria-label="Открыть навигацию"
      >
        ☰
      </button>
      {isMobileNavOpen && (
        <div
          className={styles.mobileSidebarOverlay}
          onClick={() => setIsMobileNavOpen(false)}
        >
          <div className={styles.mobileSidebar} onClick={(e) => e.stopPropagation()}>
            <GuideSidebar />
          </div>
        </div>
      )}
    </div>
  );
}
