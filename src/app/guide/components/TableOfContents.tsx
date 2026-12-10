"use client";

import Link from "next/link";
import styles from "../guide.module.css";
import type { GuideBlock } from "@/app/guide/data/types";
import { buildHeadingAnchors } from "@/lib/guide-toc";

interface TableOfContentsProps {
  blocks: GuideBlock[];
}

export default function TableOfContents({ blocks }: TableOfContentsProps) {
  // Индексы считаем по всему массиву блоков — так же, как MarkdownRenderer,
  // иначе id из оглавления разойдётся с id в тексте.
  const anchors = buildHeadingAnchors(blocks);
  const headings = blocks
    .map((block, index) => ({ block, index }))
    .filter(
      ({ block }) =>
        block.type === "heading" && block.level >= 2 && block.level <= 3
    )
    .map(({ block, index }) => ({
      text: (block as Extract<GuideBlock, { type: "heading" }>).text,
      level: (block as Extract<GuideBlock, { type: "heading" }>).level,
      id: anchors.get(index) ?? `h-${index}`,
    }));

  if (headings.length === 0) return null;

  return (
    <nav className={styles.toc}>
      <div className={styles.tocTitle}>На странице</div>
      <ul className={styles.tocList}>
        {headings.map((heading) => (
          <li
            key={heading.id}
            className={`${styles.tocItem} ${heading.level === 3 ? styles.tocItemLevel2 : ""}`}
          >
            <Link href={`#${heading.id}`}>{heading.text}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
