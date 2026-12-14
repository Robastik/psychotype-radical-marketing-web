/**
 * Фаза 8 (SEO): якоря «На странице» на реальном корпусе.
 *
 * До 10.12.2026 354 заголовка из 559 имели id "-", 56 — id "": slugify вырезал
 * кириллицу, и пункты оглашения вели к первому совпадению. Этот тест гоняет
 * боевую реализацию по всем 112 документам сгенерированных данных.
 *
 * guide-data.ts — артефакт `npm run build:guide`, в git не попадает, а CI запускает
 * `npm test` до сборки: если файла нет, тест пропускается (полную проверку корпуса
 * делает docs/testing/phase8_seo/verify_guide_data.mjs после сборки).
 */

import fs from "node:fs";
import path from "node:path";
import { buildHeadingAnchors, isEchoSubsection } from "@/lib/guide-toc";

const DATA_FILE = path.join(process.cwd(), "src", "app", "guide", "data", "guide-data.ts");
const hasData = fs.existsSync(DATA_FILE);

(hasData ? describe : describe.skip)("guide: якоря и оглавление на корпусе", () => {
  it("все 112 документов загружаются", async () => {
    const { guideData } = await import("../guide/data/guide-data");
    expect(guideData.docs.length).toBe(112);
  });

  it("ни один заголовок не получает пустой id или голый дефис", async () => {
    const { guideData } = await import("../guide/data/guide-data");
    const broken: string[] = [];
    let total = 0;
    for (const doc of guideData.docs) {
      for (const id of buildHeadingAnchors(doc.blocks).values()) {
        total++;
        if (!id || id === "-" || /^-+$/.test(id) || /^-\d/.test(id)) broken.push(`${doc.code}: "${id}"`);
      }
    }
    expect(total).toBeGreaterThan(500);
    expect(broken).toEqual([]);
  });

  it("внутри статьи якоря уникальны (иначе «На странице» ведёт не туда)", async () => {
    const { guideData } = await import("../guide/data/guide-data");
    const collisions: string[] = [];
    for (const doc of guideData.docs) {
      const ids = [...buildHeadingAnchors(doc.blocks).values()];
      if (new Set(ids).size !== ids.length) collisions.push(doc.code);
    }
    expect(collisions).toEqual([]);
  });

  it("в оглавлении нет двух блоков с одним номером и дублирующихся ключей", async () => {
    const { guideData } = await import("../guide/data/guide-data");
    for (const section of guideData.sections) {
      const codes = section.subsections.map((s) => s.code);
      expect(codes).toHaveLength(new Set(codes).size);
      const titles = section.subsections.map((s) => s.title);
      expect(titles).toHaveLength(new Set(titles).size);
    }
  });

  it("подпись подразделения начинается с его кода и не задаётся диапазоном", async () => {
    const { guideData } = await import("../guide/data/guide-data");
    for (const section of guideData.sections) {
      for (const sub of section.subsections) {
        const m = sub.title.match(/^([IVX]+)\.(\d+)(\s*[–-]\s*[IVX]*\.?\d+)?/);
        if (!m) continue; // чисто смысловые подписи допускаются
        expect(`${m[1]}.${m[2]}`).toBe(sub.code);
        // «IV.2–IV.4 Независимость» рисовал в оглавлении несуществующий пункт:
        // номер из подписи не совпадал ни с одной статьёй.
        expect(m[3]).toBeUndefined();
      }
    }
  });

  // Уровень статьи задаёт правило гашения подписи (см. isEchoSubsection), поэтому
  // он должен быть единообразен во всём корпусе, а не в одной секции.
  it("структура оглавления единая: якорь `X.Y` или дети `X.Y.Z`", async () => {
    const { guideData } = await import("../guide/data/guide-data");
    for (const section of guideData.sections) {
      for (const sub of section.subsections) {
        if (sub.docs.length >= 2) {
          // Статья с кодом группы погасила бы подпись и оставила соседей без родителя.
          expect(sub.docs.some((d) => d.code === sub.code)).toBe(false);
        }
        for (const d of sub.docs) {
          expect(d.code === sub.code || d.code.startsWith(sub.code + ".")).toBe(true);
        }
      }
    }
  });

  it("эхо-подразделы гасятся, а осмысленные группы сохраняются", async () => {
    const { guideData } = await import("../guide/data/guide-data");
    const echoed = guideData.sections.flatMap((s) =>
      s.subsections.filter(isEchoSubsection).map((x) => `${s.code}/${x.code}`)
    );
    // III.2…III.8 (7 персоналий), вход IV.1 и одиночные статьи V + справочный аппарат
    expect(echoed).toEqual(
      expect.arrayContaining([
        "III/III.2", "III/III.8", "IV/IV.1", "V/V.1", "V/V.2",
        "V/V.5", "V/V.6", "V/V.7", "IX/IX.4",
      ])
    );
    // Группы-контейнеры (V.9 Evidence-блоки, V.10 Кейсы разбора) скрывать нельзя:
    // в них запланированы следующие статьи, подпись задаёт уровень.
    expect(echoed).not.toContain("V/V.9");
    expect(echoed).not.toContain("V/V.10");
    expect(echoed).toHaveLength(18);
  });

  it("ни одна видимая строка оглавления не печатается дважды", async () => {
    const { guideData } = await import("../guide/data/guide-data");
    const dupes: string[] = [];
    for (const section of guideData.sections) {
      for (const sub of section.subsections) {
        if (isEchoSubsection(sub)) continue;
        for (const d of sub.docs) {
          // Компоненты печатают заголовок группы как `sub.title`, а ссылку —
          // как `${doc.code} ${doc.shortTitle}`. Совпадение = дубль строки.
          if (sub.title.trim() === `${d.code} ${d.shortTitle}`.trim()) {
            dupes.push(`${section.code}/${sub.code}: «${sub.title}»`);
          }
        }
      }
    }
    expect(dupes).toEqual([]);
  });
});
