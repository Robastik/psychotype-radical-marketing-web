/**
 * Фаза 8 (SEO): якоря и ключи оглавления справочника.
 *
 * Дефект 10.12.2026: `slugify` в MarkdownRenderer и TableOfContents вырезал
 * кириллицу (`[^\w\s-]` без флага `u`), из-за чего 354 заголовка корпуса получали
 * id "-", 56 — id "" и «На странице» ссылалось на первый совпавший заголовок.
 * Дефект оглавления хаба: два подраздела с одним номером («I.1» и «I.1») из-за
 * группировки по посимвольному совпадению названия.
 */

import {
  slugifyHeading,
  buildHeadingAnchors,
  isEchoSubsection,
  subsectionKey,
} from "@/lib/guide-toc";
import type { GuideBlock, GuideSubsection } from "@/app/guide/data/types";

const heading = (text: string, level = 2): GuideBlock => ({ type: "heading", level, text });
const paragraph = (text = "текст"): GuideBlock => ({
  type: "paragraph",
  content: [{ type: "text", content: text }],
});
const doc = (code: string, shortTitle: string) =>
  ({ code, shortTitle }) as GuideSubsection["docs"][number];
const sub = (code: string, title: string, docs: GuideSubsection["docs"]): GuideSubsection => ({
  code,
  title,
  docs,
});

describe("slugifyHeading", () => {
  it("транслитерирует кириллицу, а не вырезает её", () => {
    expect(slugifyHeading("Портрет")).toBe("portret");
    expect(slugifyHeading("Быстрый мозг и медленный мозг")).toBe("bystryy-mozg-i-medlennyy-mozg");
    expect(slugifyHeading("Что это значит для карточки")).toBe("chto-eto-znachit-dlya-kartochki");
  });

  it("не даёт пустого id на заголовках со знаками и стрелками", () => {
    expect(slugifyHeading("Путь «показ → взгляд → клик»")).toBe("put-pokaz-vzglyad-klik");
    expect(slugifyHeading("«Дорого-богато» и цыганский дизайн: анатомия провала")).toBe(
      "dorogo-bogato-i-tsyganskiy-dizayn-anatomiya-provala"
    );
    expect(slugifyHeading("—")).toBe("");
  });

  it("режет по границе слова и укладывается в 60 символов", () => {
    const long = slugifyHeading(
      "Антипаттерны социального доказательства: накрутки, фейки, селлерские ловушки"
    );
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith("-")).toBe(false);
    expect(long).not.toMatch(/[а-яё]/i);
  });
});

describe("buildHeadingAnchors", () => {
  it("присваивает уникальный id каждому заголовку документа", () => {
    const blocks = [
      heading("Что делать"),
      paragraph(),
      heading("Что делать"),
      heading("Портрет"),
      heading("Портрет"),
      heading("Портрет"),
    ];
    const anchors = buildHeadingAnchors(blocks);
    const ids = [...anchors.values()];
    expect(ids).toEqual(["chto-delat", "chto-delat-2", "portret", "portret-2", "portret-3"]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("ключи карты — индексы блоков, нефильтрованные по уровню", () => {
    // h4 с тем же текстом, что и h2, тоже обязан получить суффикс: «На странице»
    // показывает только 2–3 уровень, и без полного прохода id столкнулись бы в DOM.
    const blocks = [heading("Радикалы", 2), heading("Радикалы", 4)];
    const anchors = buildHeadingAnchors(blocks);
    expect(anchors.get(0)).toBe("radikaly");
    expect(anchors.get(1)).toBe("radikaly-2");
  });

  it("полностью кириллические заголовки не схлопываются в дефис", () => {
    const blocks = [
      heading("Быстрый мозг и медленный мозг"),
      heading("Что это значит для карточки"),
      heading("Путь «показ → взгляд → клик»"),
    ];
    const ids = [...buildHeadingAnchors(blocks).values()];
    expect(ids).not.toContain("-");
    expect(ids).not.toContain("");
    expect(new Set(ids).size).toBe(3);
  });

  it("даёт хотя бы один якорь на каждый заголовок 2–3 уровня (для «На странице»)", () => {
    const blocks = [heading("Суть"), paragraph(), heading("", 3)];
    const anchors = buildHeadingAnchors(blocks);
    expect(anchors.get(0)).toBe("sut");
    // пустой текст заголовка не должен рождать id="" — иначе href="#" ведёт наверх
    expect(anchors.get(2)).toBeTruthy();
  });
});

describe("isEchoSubsection", () => {
  // Правило структурное: эхо тогда, когда единственная статья несёт код
  // подразделения. Совпадение слов больше ни на что не влияет.
  it("гасит подпись группы, которую повторяет единственная статья с её кодом", () => {
    expect(
      isEchoSubsection(sub("III.2", "III.2 ПАРАНОЙЯЛЬНЫЙ: покупатель-Цель", [
        doc("III.2", "ПАРАНОЙЯЛЬНЫЙ: покупатель-Цель"),
      ]))
    ).toBe(true);
    expect(
      isEchoSubsection(sub("IX.4", "IX.4 Шпаргалки", [doc("IX.4", "Шпаргалки для печати")]))
    ).toBe(true);
    expect(
      isEchoSubsection(sub("V.5", "V.5 Блок АРХЕТИПЫ", [doc("V.5", "Блок АРХЕТИПЫ: основной, оттеночный, радар")]))
    ).toBe(true);
  });

  it("сохраняет подпись группы-контейнера: статья на уровень ниже", () => {
    expect(
      isEchoSubsection(sub("V.9", "V.9 Evidence-блоки", [
        doc("V.9.1", "Словарь формулировок evidence-блоков"),
      ]))
    ).toBe(false);
    expect(
      isEchoSubsection(sub("V.10", "V.10 Кейсы разбора", [
        doc("V.10.1", "Кейс: когда комфорт «хороший», а вердикт «противоречит»"),
      ]))
    ).toBe(false);
  });

  it("не смотрит на текст подписи (лексика ушла из правила)", () => {
    // Подпись слово в слово повторяет название статьи, но код глубже — значит
    // это группа, а не дубль ссылки: гасить её нельзя.
    expect(
      isEchoSubsection(sub("VI.1", "VI.1 Быстрый старт", [doc("VI.1.1", "Быстрый старт")]))
    ).toBe(false);
  });

  it("не трогает многодокументные группы", () => {
    expect(
      isEchoSubsection(
        sub("I.1", "I.1 Что происходит в голове покупателя", [
          doc("I.1.1", "Что происходит в голове покупателя"),
          doc("I.1.2", "Кликабельность — это психология"),
        ])
      )
    ).toBe(false);
    // Статья с кодом группы рядом с соседями — дефект корпуса, его отлавливает
    // сборщик; здесь важно, что проверка не гасит заголовок и не оставляет
    // соседей без родителя молча.
    expect(
      isEchoSubsection(
        sub("V.4", "V.4 Блок СМЫСЛЫ", [doc("V.4", "Блок СМЫСЛЫ в паспорте"), doc("V.4.2", "Вектор смысла")])
      )
    ).toBe(false);
  });
});

describe("subsectionKey", () => {
  it("различает группы с одним кодом — старый дубль «I.1» + «I.1»", () => {
    const a = sub("I.1", "I.1 Что происходит в голове покупателя", [doc("I.1.1", "x")]);
    const b = sub("I.1", "I.1 Введение: как покупатель «читает» карточку", [doc("I.1.5", "y")]);
    expect(subsectionKey(a)).not.toBe(subsectionKey(b));
  });
});
