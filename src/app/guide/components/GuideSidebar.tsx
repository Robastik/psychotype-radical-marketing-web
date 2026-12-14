"use client";

import Link from "next/link";
import styles from "../guide.module.css";
import { guideData } from "@/app/guide/data/guide-data";
import { isEchoSubsection, subsectionKey } from "@/lib/guide-toc";

interface GuideSidebarProps {
  currentCode?: string;
}

export default function GuideSidebar({ currentCode }: GuideSidebarProps) {
  return (
    <aside className={styles.guideSidebar}>
      {guideData.sections.map((section) => (
        <div key={section.code} className={styles.sidebarSection}>
          <div className={styles.sidebarSectionTitle}>{section.title}</div>
          {section.subsections.map((subsection) => (
            <div key={subsectionKey(subsection)} className={styles.sidebarSubsection}>
              {/* Если единственная статья подразделения несёт его код (III.2…III.8,
                  IV.1, V.1…), заголовок группы повторяет строку ссылки — печатаем
                  только ссылку. Группа-контейнер (V.9 со статьёй V.9.1) остаётся
                  с заголовком: уровень задан нумерацией, а не похожими словами. */}
              {!isEchoSubsection(subsection) && (
                <div className={styles.sidebarSubsectionTitle}>{subsection.title}</div>
              )}
              {subsection.docs.map((doc) => (
                <Link
                  key={doc.code}
                  href={`/guide/${doc.slug}`}
                  className={`${styles.sidebarDoc} ${
                    doc.code === currentCode ? styles.sidebarDocActive : ""
                  }`}
                >
                  <span className={styles.sidebarDocCode}>{doc.code}</span>
                  <span className={styles.sidebarDocTitle}>{doc.shortTitle}</span>
                </Link>
              ))}
            </div>
          ))}
        </div>
      ))}
    </aside>
  );
}
