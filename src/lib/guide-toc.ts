import type { GuideBlock, GuideSubsection } from "@/app/guide/data/types";

/**
 * Якоря и ключи оглавления справочника.
 *
 * Раньше `slugify` был скопирован в два компонента (`MarkdownRenderer` и
 * `TableOfContents`) и вырезал всю кириллицу: класс `[^\w\s-]` без флага `u`
 * оставляет из «Портрет» пустую строку, а из «Быстрый мозг и медленный мозг» —
 * дефис. Из 559 заголовков корпуса 354 получали id `-`, 56 — id `""`, поэтому
 * в блоке «На странице» пункты вели к первому совпадению (или наверх), а HTML
 * был невалиден из-за повторяющихся id. Здесь одна реализация на оба компонента.
 *
 * Транслит совпадает со словарём `scripts/build-guide-data.mjs`: адрес статьи
 * и её якорь читаются одинаково.
 */
const TRANSLIT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z",
  и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
  с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh",
  щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

const ANCHOR_MAX = 60;

export function slugifyHeading(text: string): string {
  const lowered = String(text).toLowerCase();
  let out = "";
  // По границе слова: обрезка по разряду даёт «-feyki-sellerskie-lovus»-хвост.
  for (const word of lowered.split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
    const latin = Array.from(word)
      .map((ch) => (Object.prototype.hasOwnProperty.call(TRANSLIT, ch) ? TRANSLIT[ch] : ch))
      .join("")
      .replace(/[^a-z0-9]/g, "");
    if (!latin) continue;
    const next = out ? `${out}-${latin}` : latin;
    if (next.length > ANCHOR_MAX) break;
    out = next;
  }
  return out;
}

/**
 * id заголовков документа в порядке появления. Дедупликация обязательна: в одном
 * документе не редкость два «Что делать» — без суффикса второй перекрывал бы
 * первый и в DOM, и в «На странице».
 *
 * Считается по ВСЕМ заголовкам (а не только по 2–3 уровню, которые показывает
 * «На странице»), иначе заголовок h4 с тем же текстом получал бы тот же id,
 * не будучи видимым в оглавлении.
 *
 * @returns Map<индекс блока в массиве, id>
 */
export function buildHeadingAnchors(blocks: GuideBlock[]): Map<number, string> {
  const used = new Map<string, number>();
  const anchors = new Map<number, string>();

  blocks.forEach((block, index) => {
    if (block.type !== "heading") return;
    const base = slugifyHeading(block.text) || "section";
    const seen = used.get(base) || 0;
    used.set(base, seen + 1);
    anchors.set(index, seen === 0 ? base : `${base}-${seen + 1}`);
  });

  return anchors;
}

const STOP_WORDS = new Set([
  "как", "это", "для", "что", "и", "в", "на", "не", "с", "по", "от", "из",
  "или", "же", "бы", "при", "все", "весь", "один", "другой", "сам", "уже",
]);

function significantWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

/**
 * Подраздел из одного документа, озаглавленный той же фразой, что и сам
 * документ, — эхо: в сайдбаре и на /guide строка печатается дважды
 * («III.1 ПАРАНОЙЯЛЬНЫЙ: покупатель-Цель» и ниже та же ссылка). Такой заголовок
 * группы убираем, ссылка остаётся. Порог — общее слово или Jaccard ≥ 0.4:
 * ниже порога названия уже разные («V.8 Evidence-блоки» vs «Словарь
 * формулировок evidence-блоков») и заголовок нужен.
 */
export function isEchoSubsection(subsection: GuideSubsection): boolean {
  if (subsection.docs.length !== 1) return false;
  const heading = subsection.title.replace(/^[IVX]+\s*[.–-]\s*/i, "").replace(/\s+/g, " ").trim();
  const doc = subsection.docs[0];
  const a = significantWords(heading);
  const b = significantWords(doc.shortTitle);
  if (!a.length || !b.length) return false;

  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  const union = new Set([...A, ...B]).size || 1;

  const aText = a.join(" ");
  const bText = b.join(" ");
  const contained = aText.includes(bText) || bText.includes(aText);

  return contained || inter / union >= 0.4;
}

/**
 * Ключ блока подраздела для React. Одного `code` мало: до 10.12.2026 сборщик
 * умел выдать два подраздела с одним кодом (дубль «I.1» в оглавлении), и тогда
 * два однотипных узла получали одинаковый key.
 */
export function subsectionKey(subsection: GuideSubsection): string {
  return `${subsection.code}::${subsection.title}`;
}
