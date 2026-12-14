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

/**
 * Подраздел из одной статьи, где статья несёт код подразделения, — эхо: строка
 * заголовка и строка ссылки совпадают («V.5» над «V.5 Блок АРХЕТИПЫ»), и в
 * сайдбаре она печатается дважды. Такой заголовок группы убираем, ссылка
 * остаётся.
 *
 * Правило структурное, а не лексическое (с 14.12.2026). раньше подпись гасилась
 * по совпадению слов с порогом Jaccard ≥ 0.4, и корпус жил по обе стороны
 * порога: «V.9 Evidence-блоки» vs «Словарь формулировок evidence-блоков» —
 * подпись нужна, «V.4 Блок СМЫСЛЫ» vs «Блок СМЫСЛЫ в паспорте» — нет. Ошибка
 * в пороге стоила либо дубля строки, либо потерянного заголовка группы. Теперь
 * уровень задаётся нумерацией: `X.Y` у единственной статьи — это сама группа,
 * `X.Y.Z` — часть группы с подписью. Сборщик (`buildSectionTree` в
 * scripts/build-guide-data.mjs) не даёт уровням перепутаться, поэтому сравнивать
 * тексты больше не нужно.
 *
 * Группа-контейнер остаётся с подписью: «V.9 Evidence-блоки» со статьёй `V.9.1`
 * — это обещание новых статей (в спеке V.9.2), а не дубль.
 */
export function isEchoSubsection(subsection: GuideSubsection): boolean {
  if (subsection.docs.length !== 1) return false;
  return subsection.docs[0].code.trim() === subsection.code.trim();
}

/**
 * Ключ блока подраздела для React. Одного `code` мало: до 10.12.2026 сборщик
 * умел выдать два подраздела с одним кодом (дубль «I.1» в оглавлении), и тогда
 * два однотипных узла получали одинаковый key.
 */
export function subsectionKey(subsection: GuideSubsection): string {
  return `${subsection.code}::${subsection.title}`;
}
