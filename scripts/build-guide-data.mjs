import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT = path.resolve(__dirname, "..");
const PARENT_DOCS_DIR = path.resolve(ROOT, "..", "docs", "reference", "Tasks");
const LOCAL_DOCS_DIR = path.resolve(ROOT, "docs", "reference", "Tasks");

async function docsDir() {
  try {
    await fs.access(PARENT_DOCS_DIR);
    return PARENT_DOCS_DIR;
  } catch {
    return LOCAL_DOCS_DIR;
  }
}

const DOCS_DIR = await docsDir();
const OUT_DIR = path.resolve(ROOT, "src", "app", "guide", "data");
const OUT_FILE = path.join(OUT_DIR, "guide-data.ts");

// Даты документа из git-истории (E-E-A-T: честные publishedAt/updatedAt).
// publishedAt = дата ПЕРВОГО коммита файла (--follow учитывает переименования),
// updatedAt = дата ПОСЛЕДНЕГО коммита. В shallow-клоне (CI без fetch-depth: 0)
// история неполна и даты фиктивны — тогда откат на фиксированную дату.
const FALLBACK_PUBLISHED = "2026-10-15";
const gitDatesCache = new Map();
let shallowRepo = null;

function isShallowRepo(cwd) {
  if (shallowRepo === null) {
    try {
      shallowRepo =
        execFileSync("git", ["rev-parse", "--is-shallow-repository"], {
          cwd,
          encoding: "utf8",
        }).trim() === "true";
    } catch {
      shallowRepo = true; // git недоступен — считаем историю недостоверной
    }
  }
  return shallowRepo;
}

function gitFileDates(filePath) {
  const fallback = { first: FALLBACK_PUBLISHED, last: FALLBACK_PUBLISHED };
  if (!filePath) return fallback;
  if (gitDatesCache.has(filePath)) return gitDatesCache.get(filePath);

  let dates = fallback;
  try {
    const cwd = path.dirname(filePath);
    if (!isShallowRepo(cwd)) {
      // %as = author date в формате YYYY-MM-DD; вывод git log — от новых к старым
      const log = execFileSync(
        "git",
        ["log", "--follow", "--format=%as", "--", filePath],
        { cwd, encoding: "utf8" }
      );
      const list = log.trim().split("\n").filter(Boolean);
      if (list.length > 0) {
        dates = { first: list[list.length - 1], last: list[0] };
      }
    }
  } catch {
    // файл вне git или ошибка git — остаётся fallback
  }
  gitDatesCache.set(filePath, dates);
  return dates;
}

const CROSS_LINK_REGEX = /\[((?:[^\]\n→]+?)\s*[→>]\s*)?([A-Z0-9]+(?:\.[0-9]+)*(?:[-–][A-Z0-9]+(?:\.[0-9]+)*)?)\]/;
function parseInline(text, validCodes = new Set()) {
  const segments = [];
  let i = 0;

  while (i < text.length) {
    const rest = text.slice(i);

    if (rest.startsWith("**")) {
      const end = text.indexOf("**", i + 2);
      if (end !== -1) {
        segments.push({ type: "strong", content: text.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }

    if (rest.startsWith("*") && !rest.startsWith("* ")) {
      const end = text.indexOf("*", i + 1);
      if (end !== -1) {
        segments.push({ type: "em", content: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    if (rest.startsWith("`")) {
      const end = text.indexOf("`", i + 1);
      if (end !== -1) {
        segments.push({ type: "code", content: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    const linkMatch = rest.match(/^\[([^\]]+)\]\(([^)]+)\)/);
    if (linkMatch) {
      segments.push({ type: "link", label: linkMatch[1], href: linkMatch[2] });
      i += linkMatch[0].length;
      continue;
    }

    const crossMatch = rest.match(CROSS_LINK_REGEX);
    if (crossMatch && crossMatch.index === 0) {
      const label = crossMatch[1] ? crossMatch[1].replace(/[\s→>]+$/, "").trim() : undefined;
      const code = crossMatch[2];
      if (validCodes.has(code)) {
        segments.push({ type: "crossLink", code, label });
      } else {
        segments.push({ type: "text", content: crossMatch[0] });
      }
      i += crossMatch[0].length;
      continue;
    }

    let nextSpecial = text.length;
    const specialIdxs = [
      text.indexOf("**", i),
      text.indexOf("*", i),
      text.indexOf("`", i),
      text.indexOf("[", i),
    ].filter((idx) => idx > i);
    if (specialIdxs.length > 0) {
      nextSpecial = Math.min(...specialIdxs);
    }

    segments.push({ type: "text", content: text.slice(i, nextSpecial) });
    i = nextSpecial;
  }

  return segments;
}

function parseInlineSegments(text, validCodes) {
  return parseInline(text, validCodes);
}

function parseTableRows(lines) {
  const rows = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("|")) {
      const cells = trimmed
        .split("|")
        .slice(1, -1)
        .map((c) => c.trim());
      rows.push(cells);
    }
  }
  return rows;
}

function collectListLines(lines, start) {
  const listLines = [];
  let i = start;
  let inItem = false;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === "") {
      let next = i + 1;
      while (next < lines.length && lines[next].trim() === "") next++;
      if (next >= lines.length) break;
      const nextTrimmed = lines[next].trim();
      if (nextTrimmed.match(/^[-*]\s+/) || nextTrimmed.match(/^\d+\.\s+/)) {
        i++;
        continue;
      }
      break;
    }

    if (trimmed.match(/^[-*]\s+/) || trimmed.match(/^\d+\.\s+/)) {
      listLines.push(line);
      inItem = true;
      i++;
    } else if (inItem) {
      listLines.push(line);
      i++;
    } else {
      break;
    }
  }

  return { lines: listLines, nextIndex: i };
}

function parseList(lines) {
  const items = [];
  let currentItem = [];
  let ordered = false;

  for (const line of lines) {
    const trimmed = line.trim();
    const unorderedMatch = trimmed.match(/^[-*]\s+(.*)$/);
    const orderedMatch = trimmed.match(/^\d+\.\s+(.*)$/);

    if (unorderedMatch || orderedMatch) {
      if (currentItem.length > 0) {
        items.push(currentItem.join("\n"));
        currentItem = [];
      }
      ordered = !!orderedMatch;
      currentItem.push(unorderedMatch ? unorderedMatch[1] : orderedMatch[1]);
    } else if (trimmed && currentItem.length > 0) {
      currentItem.push(line.trimStart());
    }
  }

  if (currentItem.length > 0) {
    items.push(currentItem.join("\n"));
  }

  return { items, ordered };
}

function parseBody(bodyLines, validCodes) {
  const blocks = [];
  let i = 0;

  while (i < bodyLines.length) {
    const line = bodyLines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed === "---") {
      blocks.push({ type: "divider" });
      i++;
      continue;
    }

    if (trimmed.startsWith("#")) {
      const match = trimmed.match(/^(#{1,6})\s+(.*)$/);
      if (match) {
        const text = match[2].trim();
        // Skip the structural "Основной текст" heading — it's noise in the rendered page.
        if (text.toLowerCase() === "основной текст") {
          i++;
          continue;
        }
        blocks.push({ type: "heading", level: match[1].length, text });
        i++;
        continue;
      }
    }

    if (trimmed.startsWith("```")) {
      const language = trimmed.slice(3).trim();
      const codeLines = [];
      i++;
      while (i < bodyLines.length && !bodyLines[i].trim().startsWith("```")) {
        codeLines.push(bodyLines[i]);
        i++;
      }
      blocks.push({ type: "code", language, code: codeLines.join("\n") });
      i++;
      continue;
    }

    if (trimmed.startsWith("|")) {
      const tableLines = [];
      while (i < bodyLines.length && bodyLines[i].trim().startsWith("|")) {
        tableLines.push(bodyLines[i]);
        i++;
      }
      const allRows = parseTableRows(tableLines);
      const header = (allRows[0] || []).map((cell) => parseInlineSegments(cell, validCodes));
      const rows = allRows
        .slice(2)
        .filter((row) => row.some((c) => c.trim()))
        .map((row) => row.map((cell) => parseInlineSegments(cell, validCodes)));
      blocks.push({ type: "table", header, rows });
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quoteLines = [];
      while (i < bodyLines.length && bodyLines[i].trim().startsWith(">")) {
        quoteLines.push(bodyLines[i].replace(/^>\s?/, ""));
        i++;
      }
      const content = quoteLines.join(" ").trim();
      blocks.push({ type: "blockquote", content: parseInlineSegments(content, validCodes) });
      continue;
    }

    if (trimmed.startsWith("- ") || trimmed.startsWith("* ") || /^\d+\.\s/.test(trimmed)) {
      const { lines: listLines, nextIndex } = collectListLines(bodyLines, i);
      const { items, ordered } = parseList(listLines);
      blocks.push({
        type: "list",
        ordered,
        items: items.map((item) => parseInlineSegments(item, validCodes)),
      });
      i = nextIndex;
      continue;
    }

    const paragraphLines = [line];
    i++;
    while (i < bodyLines.length && bodyLines[i].trim() && !bodyLines[i].trim().startsWith("#") && !bodyLines[i].trim().startsWith("- ") && !bodyLines[i].trim().startsWith("* ") && !/^\d+\.\s/.test(bodyLines[i].trim()) && !bodyLines[i].trim().startsWith("|") && !bodyLines[i].trim().startsWith("❌") && !bodyLines[i].trim().startsWith("✅")) {
      paragraphLines.push(bodyLines[i]);
      i++;
    }
    const text = paragraphLines.join(" ").trim();
    if (text) {
      blocks.push({ type: "paragraph", content: parseInlineSegments(text, validCodes) });
    }
  }

  return blocks;
}

function extractSpecialBlocks(blocks, validCodes) {
  const result = [];
  let currentEssence = null;
  let currentMyth = null;
  let currentMythBuffer = [];
  let currentAction = null;

  function flushEssence() {
    if (currentEssence) {
      result.push(currentEssence);
      currentEssence = null;
    }
  }

  function flushMyth() {
    if (!currentMyth) return;
    for (let k = 0; k < currentMythBuffer.length; k++) {
      const item = currentMythBuffer[k];
      const nextItem = currentMythBuffer[k + 1];
      if (item.type === "myth-statement" && nextItem && nextItem.type === "myth-truth") {
        currentMyth.items.push({
          statement: stripMythMarker(inlineToPlain(item.segments)),
          truth: stripMythMarker(inlineToPlain(nextItem.segments)),
        });
        k++;
      }
    }
    result.push(currentMyth);
    currentMyth = null;
    currentMythBuffer = [];
  }

  function flushAction() {
    if (currentAction) {
      result.push(currentAction);
      currentAction = null;
    }
  }

  function flushAll() {
    flushEssence();
    flushMyth();
    flushAction();
  }

  function isActionHeading(text) {
    return text.startsWith("Что делать") && !text.includes(":");
  }

  function isReadMore(block) {
    return (
      block.type === "paragraph" &&
      block.content.length > 0 &&
      inlineToPlain(block.content).startsWith("Читайте также:")
    );
  }

  for (const block of blocks) {
    // 1. Heading starts a new special block → flush all active blocks first.
    // Только заголовки уровня ≤2: вложенные секции вроде «### Как на самом деле: ...»
    // или «### Что делать при каждом уровне» — обычный контент, а не спец-блоки.
    const isSpecialHeading =
      block.type === "heading" && block.level <= 2;

    if (isSpecialHeading && block.text.startsWith("Суть за 30 секунд")) {
      flushAll();
      currentEssence = { type: "essence", content: [] };
      continue;
    }

    if (isSpecialHeading && block.text.startsWith("Как на самом деле")) {
      flushAll();
      currentMyth = { type: "myth", items: [] };
      currentMythBuffer = [];
      continue;
    }

    if (isSpecialHeading && isActionHeading(block.text)) {
      flushAll();
      currentAction = { type: "action", items: [] };
      continue;
    }

    // 2. Divider terminates special blocks (the <hr> itself is not rendered)
    if (block.type === "divider") {
      flushAll();
      continue;
    }

    // 3. Level-2 heading terminates special blocks
    if (block.type === "heading" && block.level <= 2) {
      flushAll();
      result.push(block);
      continue;
    }

    // 4. ReadMore terminates special blocks
    if (isReadMore(block)) {
      flushAll();
      const links = [];
      // Подписи в markdown пишутся СНАРУЖИ скобок: «анонс → [КОД] · анос → [КОД]».
      // Накапливаем текст между ссылками и используем последний фрагмент (после «·»)
      // как анонс очередной ссылки.
      let pendingText = "";

      const resolveCode = (rawCode) => {
        if (validCodes.has(rawCode)) return rawCode;
        // Диапазон вида III.1–III.7 → первый код диапазона, если он существует
        const rangeMatch = rawCode.match(/^([A-Z0-9]+(?:\.[0-9]+)*)[–-]/);
        if (rangeMatch && validCodes.has(rangeMatch[1])) return rangeMatch[1];
        return null;
      };

      const takeLabel = () => {
        let t = pendingText;
        t = t.replace(/^\s*Читайте также:\s*/i, "");
        const parts = t.split("·");
        let label = parts[parts.length - 1].trim();
        label = label.replace(/[\s→>]+$/, "").trim();
        pendingText = "";
        return label;
      };

      for (const seg of block.content) {
        if (seg.type === "crossLink") {
          const code = resolveCode(seg.code);
          if (code) {
            const label = seg.label || takeLabel();
            links.push({ code, label: label || code });
          } else {
            pendingText = "";
          }
        } else if (seg.type === "text" || seg.type === "strong" || seg.type === "em") {
          // Скобочные коды, не превращённые в crossLink (диапазоны и т.п.), остаются в тексте
          const crossRegex = new RegExp(CROSS_LINK_REGEX.source, "g");
          let match;
          let lastIndex = 0;
          while ((match = crossRegex.exec(seg.content)) !== null) {
            pendingText += seg.content.slice(lastIndex, match.index);
            lastIndex = crossRegex.lastIndex;
            const code = resolveCode(match[2]);
            if (code) {
              const label = match[1] ? match[1].replace(/[\s→>]+$/, "").trim() : takeLabel();
              links.push({ code, label: label || code });
            }
          }
          pendingText += seg.content.slice(lastIndex);
        } else {
          pendingText = "";
        }
      }
      result.push({ type: "readMore", links });
      continue;
    }

    // 5. Content inside essence
    if (currentEssence) {
      currentEssence.content.push(block);
      continue;
    }

    // 6. Content inside myth
    if (currentMyth) {
      if (block.type === "paragraph") {
        const plain = inlineToPlain(block.content);
        if (plain.startsWith("❌")) {
          currentMythBuffer.push({ type: "myth-statement", segments: block.content });
        } else if (plain.startsWith("✅")) {
          currentMythBuffer.push({ type: "myth-truth", segments: block.content });
        }
      } else if (block.type === "list") {
        flushMyth();
        currentMyth = { type: "myth", items: [] };
        currentMythBuffer = [];
        for (let k = 0; k < block.items.length; k += 2) {
          const item = block.items[k];
          const nextItem = block.items[k + 1];
          currentMyth.items.push({
            statement: stripMythMarker(inlineToPlain(item)),
            truth: nextItem ? stripMythMarker(inlineToPlain(nextItem)) : "",
          });
        }
      }
      continue;
    }

    // 7. Content inside action
    if (currentAction) {
      if (block.type === "list") {
        currentAction.items.push(...block.items);
      }
      continue;
    }

    // 8. Regular block — pass through
    result.push(block);
  }

  // Flush any remaining active blocks at end of document
  flushAll();

  return result;
}

function stripMythMarker(text) {
  return text.replace(/^[❌✅]\s*/, "");
}

function inlineToPlain(segments) {
  if (typeof segments === "string") return segments;
  return segments
    .map((s) => {
      if (s.type === "text") return s.content;
      if (s.type === "strong") return s.content;
      if (s.type === "em") return s.content;
      if (s.type === "code") return s.content;
      if (s.type === "link") return s.label;
      if (s.type === "crossLink") return s.code;
      return "";
    })
    .join("");
}

function cleanMythStatement(statement) {
  let s = statement.trim();
  // Убираем служебный префикс
  s = s.replace(/^Популярное искажение:\s*/i, "");
  // Снимаем внешние кавычки «...»
  const quoted = s.match(/^«([\s\S]+)»\.?$/);
  if (quoted) s = quoted[1];
  // Убираем точку в конце
  s = s.replace(/\.$/, "").trim();
  return s;
}

function cleanMythTruth(truth) {
  return truth.trim().replace(/^Правильно:\s*/i, "").trim();
}

// Генерация FAQ из структурированных блоков статьи (essence / myth / action)
function buildFaq(specialBlocks, shortTitle, essence) {
  const faq = [];

  // 1. Вопрос о сути статьи
  if (essence && essence.length >= 40) {
    faq.push({
      question: `О чём статья «${shortTitle}»?`,
      answer: essence,
    });
  }

  // 2. Вопросы из мифов (не более 2)
  const mythBlock = specialBlocks.find((b) => b.type === "myth");
  if (mythBlock) {
    for (const item of mythBlock.items.slice(0, 2)) {
      const claim = cleanMythStatement(item.statement);
      const truth = cleanMythTruth(item.truth);
      if (!claim || !truth) continue;
      let question;
      if (claim.endsWith("?")) {
        // Утверждение уже в форме вопроса
        question = claim;
      } else {
        // Форма «{утверждение} — правда или миф?» сохраняет регистр
        // и корректна для любых утверждений (в т.ч. начинающихся с «Чтобы…»)
        let core = claim;
        if (core.includes(". ")) {
          // Многосоставное утверждение — берём первое предложение, если оно самодостаточное
          const firstSentence = core.split(". ")[0].trim();
          if (firstSentence.length >= 15) core = firstSentence;
        }
        question = `${core} — правда или миф?`;
      }
      faq.push({ question, answer: truth });
    }
  }

  // 3. Вопрос о практическом применении
  const actionBlock = specialBlocks.find((b) => b.type === "action");
  if (actionBlock && actionBlock.items.length > 0) {
    const steps = actionBlock.items
      .slice(0, 3)
      .map((segs, i) => `${i + 1}) ${inlineToPlain(segs)}`)
      .join(" ");
    if (steps.length > 40) {
      faq.push({
        question: "Как применить эти знания на практике?",
        answer: steps,
      });
    }
  }

  // FAQ имеет смысл только из 2+ вопросов
  return faq.length >= 2 ? faq : [];
}

function parseDocFile(content, validCodes, filePath) {
  const docDates = gitFileDates(filePath);
  const lines = content.split(/\r?\n/);
  const titleLine = lines.find((l) => l.trim().startsWith("# "));
  const rawTitle = titleLine ? titleLine.replace(/^#\s*/, "").trim() : "";
  // Remove leading "Документ " if present; keep the second mention of the doc number.
  const title = rawTitle.replace(/^Документ\s+/, "");
  // Derive a short title without the leading doc number for lists/sidebars.
  const shortTitle = title.replace(/^([A-Z0-9]+(?:\.[0-9]+)*)\.\s*/, "").trim();

  const codeLine = lines.find((l) => l.trim().startsWith("**Код:**"));
  const code = codeLine ? codeLine.replace("**Код:**", "").trim() : "";

  const sectionLine = lines.find((l) => l.trim().startsWith("**Раздел:**"));
  const section = sectionLine ? sectionLine.replace("**Раздел:**", "").trim() : "";

  const readingTimeLine = lines.find((l) => l.trim().startsWith("**Время чтения:**"));
  const readingTime = readingTimeLine ? readingTimeLine.replace("**Время чтения:**", "").trim() : "";

  const metaEnd = lines.findIndex((l) => l.trim() === "---");
  const bodyStart = metaEnd !== -1 ? metaEnd + 1 : 0;
  const bodyLines = lines.slice(bodyStart);

  const blocks = parseBody(bodyLines, validCodes);
  const specialBlocks = extractSpecialBlocks(blocks, validCodes);

  const essenceBlock = specialBlocks.find((b) => b.type === "essence");
  let essence = "";
  if (essenceBlock && essenceBlock.content.length > 0) {
    const first = essenceBlock.content[0];
    if (first.type === "paragraph") {
      essence = inlineToPlain(first.content);
    }
  }

  return {
    code,
    // Заполняется в assignSlugs (после сортировки по кодам) — адрес статьи.
    slug: "",
    section,
    sectionCode: section.split(".")[0],
    readingTime,
    title,
    shortTitle,
    essence,
    blocks: specialBlocks,
    // SEO поля (генерируются автоматически)
    seo: {
      // shortTitle, а не title: в <title> сниппета код статьи («I.1.1. …») —
      // мусор, который съедает место и портит совпадение с запросом. Сам код
      // остаётся в H1 и в сайдбаре, где он служит навигацией.
      title: `${shortTitle} — Методика eyeCARD`,
      description: essence || `${shortTitle}. Научная методология анализа карточек товаров от команды eyeCARD.`,
      keywords: [
        shortTitle.toLowerCase(),
        "анализ карточки товара",
        "методология eyeCARD",
        "психология покупателя",
        section.toLowerCase(),
      ].filter((k, i, arr) => arr.indexOf(k) === i), // уникальные
    },
    // Метаданные для E-E-A-T: даты из git-истории файла (см. gitFileDates).
    // updatedAt больше никогда не «сегодня»: раньше каждая пересборка
    // обновляла дату всех 112 статей — для Google это манипуляция свежестью.
    author: "Команда eyeCARD",
    publishedAt: docDates.first,
    updatedAt: docDates.last,
    // FAQ для структурированных данных (генерируется из essence / myth / action блоков)
    faq: buildFaq(specialBlocks, shortTitle, essence),
  };
}

/**
 * Слаг статьи — читаемый URL вместо кода (введено 2026-11-19).
 *
 * Код (`I.1.1`) остаётся внутренним ключом корпуса: на него ссылается разметка
 * `doc-*.md`, он виден в сайдбаре и в чипе «Читайте также». Но в URL он человеку,
 * который ищет «как снизить визуальный шум», не даёт ничего, а `/guide/III.8`
 * ещё и выглядит как служебный адрес. Поэтому адрес строится из заголовка.
 *
 * Детерминизм важен: slug — это адрес, по которому уже могут быть внешние ссылки,
 * и он не имеет права меняться от порядка обхода файловой системы. Источник —
 * только shortTitle, коллизии разрешаются по отсортированному по коду списку
 * (sort compareCodes выполняется до assignSlugs), так что пересборка на другой
 * машине даёт те же 112 адресов.
 */
const TRANSLIT = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z",
  и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
  с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh",
  щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};
const SLUG_MAX = 60;

// Хвост из предлога или союза («…-kartochka-ne», «…-kak-ne-popast-na») читается
// как обрезанное слово. Адрес живёт годами и на него ссылаются из лендингов,
// поэтому после усечения служебные слова с конца снимаем.
const SLUG_TAIL_STOP = new Set([
  "i", "a", "no", "ne", "na", "ot", "do", "bez", "u", "s", "v", "k", "to",
  "dlya", "vs", "kak", "ob", "pri", "iz", "od", "so", "mezhdu", "peready",
]);

function trimTrailingParticles(slug) {
  const words = slug.split("-");
  while (words.length > 1 && SLUG_TAIL_STOP.has(words[words.length - 1])) words.pop();
  return words.join("-");
}

function slugify(rawTitle) {
  const lowered = String(rawTitle).toLowerCase();
  const latin = Array.from(lowered)
    .map((ch) => (Object.prototype.hasOwnProperty.call(TRANSLIT, ch) ? TRANSLIT[ch] : ch))
    .join("");
  let out = "";
  // Режем по границе слова: «…-feyki-sellerskie-lovus» из обрезки по разряду
  // читается как опечатка, а длинных заголовков в корпусе всего четыре.
  for (const word of latin.split(/[^a-z0-9]+/).filter(Boolean)) {
    const next = out ? `${out}-${word}` : word;
    if (next.length > SLUG_MAX) break;
    out = next;
  }
  return trimTrailingParticles(out);
}

function assignSlugs(docs) {
  const seen = new Map();
  for (const doc of docs) {
    const base = slugify(doc.shortTitle);
    if (!base) throw new Error(`У документа ${doc.code} не получился слаг из заголовка «${doc.shortTitle}»`);
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    doc.slug = n === 1 ? base : `${base}-${n}`;
  }
}

/**
 * Оглавление строится из строк `**Раздел:** Раздел → Подраздел`, и до 10.12.2026
 * группы находили по **посимвольному совпадению названия**. Опечатка в одном
 * документе («I.1 Введение…» рядом с «I.1 Что происходит…») создавала вторую
 * группу с тем же кодом I.1: на /guide и в сайдбаре всех 112 страниц появлялись
 * два подраздела с одним номером, а нумерация внутри секции разрывалась
 * (I.2.2 оказывался после I.2.5). Ниже — группировка по объявленному **номеру**,
 * а название становится только подписью: вариант-дубль теперь физически не может
 * завести новый блок, он лишь проигрывает голосованию за подпись.
 */
const SUBSECTION_NUMBER_RE = /^([IVX]+)\s*\.\s*(\d+)/;

function subsectionIdentity(doc) {
  const parts = doc.section.split(" → ");
  const label = (parts[1] || "").trim();
  const declared = label.match(SUBSECTION_NUMBER_RE);
  const codePrefix = doc.code.split(".").slice(0, 2).join(".");
  if (declared) {
    // Объявлен номер — он и есть идентичность группы. Название обязано начинаться
    // с этого же номера: подписи-диапазоны («IV.2–IV.4 Независимость») раньше
    // заводили в оглавление несуществующий пункт, теперь их сторожит стража ниже.
    return { key: `${declared[1]}.${declared[2]}`, code: `${declared[1]}.${declared[2]}`, label };
  }
  if (label) {
    // Название без номера — группировка по нему (квадранты архетипов IV),
    // код группы берётся от первого по коду документа.
    return { key: `name:${label.toLocaleLowerCase("ru")}`, code: codePrefix, label };
  }
  return { key: `code:${codePrefix}`, code: codePrefix, label: "" };
}

// Подпись группы — самое частое объявленное название; при равенстве — название
// документа с наименьшим кодом (docs уже отсортированы по коду).
function pickLabel(entries, fallbackTitle) {
  const counts = new Map();
  for (const e of entries) {
    if (!e.label) continue;
    const prev = counts.get(e.label);
    counts.set(e.label, prev ? { n: prev.n + 1, first: prev.first } : { n: 1, first: entries.indexOf(e) });
  }
  if (counts.size === 0) return fallbackTitle;
  if (counts.size > 1) {
    const ranked = [...counts.entries()].sort((a, b) => b[1].n - a[1].n || a[1].first - b[1].first);
    const loser = ranked[1];
    console.warn(
      `⚠ подраздел ${entries[0].code}: название объявлено по-разному — ` +
      `взято «${ranked[0][0]}» (${ranked[0][1].n} из ${entries.length}), отвергнуто «${loser[0]}» (${loser[1].n}). ` +
      `Файлы: ${entries.map((e) => e.file).join(", ")}`
    );
  }
  return [...counts.entries()].sort((a, b) => b[1].n - a[1].n || a[1].first - b[1].first)[0][0];
}

function buildSectionTree(docs) {
  const sections = [];
  const byCode = {};
  const bySlug = {};

  for (const doc of docs) {
    byCode[doc.code] = doc;
    bySlug[doc.slug] = doc;
    let section = sections.find((s) => s.code === doc.sectionCode);

    const sectionTitle = doc.section.split(" → ")[0] || doc.section;

    if (!section) {
      section = {
        code: doc.sectionCode,
        title: sectionTitle,
        docs: [],
        subsections: [],
        _groups: new Map(),
        _titles: new Map(),
      };
      sections.push(section);
    }
    section.docs.push(doc);
    section._titles.set(sectionTitle, (section._titles.get(sectionTitle) || 0) + 1);

    const id = subsectionIdentity(doc);
    let group = section._groups.get(id.key);
    if (!group) {
      group = { code: id.code, entries: [] };
      section._groups.set(id.key, group);
    }
    group.entries.push({ ...id, file: doc.file, doc });
  }

  for (const section of sections) {
    // Название секции: большинство объявивших себя документов, расхождение —
    // ошибка сборки. Тише не становится: «Раздел:» уходит в хлебные крошки
    // (Breadcrumbs.tsx), в бейдж OG-превью и в seo.keywords.
    if (section._titles.size > 1) {
      const variants = [...section._titles]
        .sort((a, b) => b[1] - a[1])
        .map(([t, n]) => `«${t}» ×${n}`)
        .join(" | ");
      throw new Error(
        `Секция ${section.code}: документы объявляют разное название секции — ${variants}. ` +
        `Файлы: ${section.docs.map((d) => d.file).join(", ")}`
      );
    }
    section.title = [...section._titles.keys()][0];

    const groups = [...section._groups.values()];
    section.subsections = groups.map((g) => ({
      code: g.code,
      title: pickLabel(g.entries, section.title),
      docs: g.entries.map((e) => e.doc),
    }));

    // Код подразделения — ключ навигации и React-ключ на /guide и в сайдбаре.
    const seen = new Map();
    for (const sub of section.subsections) {
      if (seen.has(sub.code)) {
        throw new Error(
          `Секция ${section.code}: двойной номер подразделения ${sub.code} — ` +
          `«${seen.get(sub.code).title}» {${seen.get(sub.code).docs.map((d) => d.code)}} и ` +
          `«${sub.title}» {${sub.docs.map((d) => d.code)}}. ` +
          `Уравняйте строку «**Раздел:**» в этих документах.`
        );
      }
      seen.set(sub.code, sub);
    }

    // Одно правило на весь корпус (с 14.12.2026): подраздел с одной статьёй —
    // статья несёт код подразделения, и подпись группы не печатается
    // (`isEchoSubsection` в src/lib/guide-toc.ts); подраздел с несколькими
    // статьями — подпис `X.Y Название` печатается, статьи уходят на уровень `X.Y.Z`.
    // Отсюда два запрета ниже. Первый: статья с кодом группы не имеет права
    // стоять в многодокументном блоке — заголовок погаснет, а соседи останутся
    // без родителя (так выглядели дубли V.3/V.4/V.8 до этой волны).
    for (const sub of section.subsections) {
      if (sub.docs.length < 2) continue;
      const anchor = sub.docs.find((d) => d.code === sub.code);
      if (!anchor) continue;
      const rest = sub.docs.filter((d) => d.code !== sub.code).map((d) => d.code);
      throw new Error(
        `Секция ${section.code}: в подразделе ${sub.code} «${sub.title}» ${sub.docs.length} статьи, ` +
        `и одна из них (${anchor.code}) носит код группы — подпись подраздела погаснет, ` +
        `остальные (${rest.join(", ")}) останутся без родителя. ` +
        `Уведите статьи на уровень ниже (${sub.code}.1 …) либо дайте дублирующей статье её собственный код.`
      );
    }

    // Второй: подпись не может быть диапазоном («IV.2–IV.4 Независимость») — номер
    // из подписи тогда не совпадает ни с одной статьёй, и на /guide читается как
    // несуществующий пункт. Диапазону теперь соответствует код самой группы.
    const RANGE_IN_LABEL_RE = /^([IVX]+)\.(\d+)\s*[–-]\s*(?:[IVX]+\.?)?(\d+)/;
    for (const sub of section.subsections) {
      const m = sub.title.match(RANGE_IN_LABEL_RE);
      if (!m) continue;
      throw new Error(
        `Секция ${section.code}: подпись подраздела задана диапазоном «${sub.title}», ` +
        `а код группы — ${sub.code}. ` +
        `Напишите подпись одним номером: «${sub.code} …».`
      );
    }

    // docs внутри группы приходят уже отсортированными по коду (docs.sort в main),
    // но порядок групп задаём явно, поэтому сортировка и ниже по коду.
    section.subsections.sort((a, b) => compareCodes(a.code, b.code));

    // Нумерация в секции должна читаться сверху вниз без откатов: этот пункт
    // ловит «сиротский» документ, утянувший группу в конец секции.
    const flat = section.subsections.flatMap((s) => s.docs.map((d) => d.code));
    for (let i = 1; i < flat.length; i++) {
      if (compareCodes(flat[i - 1], flat[i]) > 0) {
        throw new Error(
          `Секция ${section.code}: нумерация идёт вразноброс — ${flat[i - 1]} стоит перед ${flat[i]} ` +
          `(подраздел «${section.subsections.find((s) => s.docs.some((d) => d.code === flat[i])).title}»). ` +
          `Обычно это подраздел, объявленный под чужим номером.`
        );
      }
    }

    // Префиксы кодов документов секции идут без провалов: дыра вроде III.5 при
    // живых III.6 означает, что документ переехал, а его группу не переименовали.
    // Стартовать разрешено и с 0 (вход секции), и с 1 — оба варианта легальны,
    // но только один на секцию (уникальность кодов групп выше это и сторожит).
    const prefixes = section.docs
      .map((d) => parseInt(d.code.split(".")[1], 10))
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b);
    const uniqNums = [...new Set(prefixes)];
    for (let i = 1; i < uniqNums.length; i++) {
      if (uniqNums[i] !== uniqNums[i - 1] + 1) {
        throw new Error(
          `Секция ${section.code}: пропущен подраздел ${section.code}.${uniqNums[i - 1] + 1} ` +
          `(есть ${uniqNums.join(", ")})`
        );
      }
    }

    delete section._groups;
    delete section._titles;
  }

  return { sections, byCode, bySlug };
}

function romanToInt(roman) {
  const map = { I: 1, V: 5, X: 10, L: 50, C: 100 };
  let result = 0;
  for (let i = 0; i < roman.length; i++) {
    const current = map[roman[i]] || 0;
    const next = map[roman[i + 1]] || 0;
    if (current < next) result -= current;
    else result += current;
  }
  return result;
}

function compareCodes(a, b) {
  const aParts = a.split(".");
  const bParts = b.split(".");
  const aSection = romanToInt(aParts[0]);
  const bSection = romanToInt(bParts[0]);
  if (aSection !== bSection) return aSection - bSection;
  for (let i = 1; i < Math.max(aParts.length, bParts.length); i++) {
    const aNum = parseInt(aParts[i] || "0", 10);
    const bNum = parseInt(bParts[i] || "0", 10);
    if (aNum !== bNum) return aNum - bNum;
  }
  return 0;
}

// Дополнение коротких анонсов «Читайте также» заголовком целевой статьи.
// Правила: анонс уже содержит заголовок цели (или сильно с ним пересекается) →
// заменяем на полный заголовок; иначе склеиваем «анонс — заголовок».
function enrichReadMoreLabels(docs) {
  const titleByCode = new Map(docs.map((d) => [d.code, d.shortTitle]));
  const norm = (s) => s.toLowerCase().replace(/[«»"'!?,;]/g, "").trim();

  for (const doc of docs) {
    for (const block of doc.blocks) {
      if (block.type !== "readMore") continue;
      block.links = block.links.map((link) => {
        const target = titleByCode.get(link.code);
        if (!target) return link;
        const label = link.label;
        // Анонса нет (fallback на код) → заголовок целевой статьи
        if (label === link.code) return { ...link, label: target };
        if (label.length >= 25) return link;
        const labelNorm = norm(label);
        const targetNorm = norm(target);
        if (targetNorm.includes(labelNorm)) return { ...link, label: target };
        // Совпадение ≥50% значимых слов → заголовок цели без дублирования
        const labelWords = labelNorm.split(/\s+/).filter((w) => w.length > 3);
        const overlap = labelWords.filter((w) => targetNorm.includes(w)).length;
        if (labelWords.length > 0 && overlap / labelWords.length >= 0.5) {
          return { ...link, label: target };
        }
        return { ...link, label: `${label} — ${target}` };
      });
    }
  }
}

/**
 * Ссылки вида `[КОД]` / `[→ КОД]` резолвятся только если код есть в корпусе:
 * parseInline() на неизвестный код отдаёт обычный текст, guideDocUrl() — /guide.
 * То есть опечатка в чужом «**Читайте также:**» не ломает сборку, а тихо лишает
 * статью перехода — ровно тот класс, из-за которого в 2026-10 чинили 80 мёртвых
 * ссылок в справочнике. Здесь он становится ошибкой сборки.
 */
const REF_RE = /\[\s*(?:[→>]\s*)?([IVX]{1,3}\.\d{1,2}(?:\.\d{1,2})?)\s*(?:[–-]\s*[IVX]{1,3}\.?\d{1,2})?\]/g;

function validateCrossLinks(rawDocs, validCodes) {
  const dangling = [];
  for (const { file, content } of rawDocs) {
    // Метаданные (первые строки) не содержат перекрёстных ссылок, тело — содержит.
    for (const m of content.matchAll(REF_RE)) {
      if (!validCodes.has(m[1])) dangling.push(`${file}: [${m[1]}]`);
    }
  }
  if (dangling.length) {
    throw new Error(
      `Неразрешимые перекрёстные ссылки на документы корпуса (${dangling.length}):\n  ` +
      dangling.join("\n  ") +
      "\nТакой код не соберётся в ссылку: «Читайте также» потеряет переход молча."
    );
  }
}

async function main() {

  const files = await fs.readdir(DOCS_DIR);
  const mdFiles = files.filter((f) => f.startsWith("doc-") && f.endsWith(".md"));

  const rawDocs = [];
  for (const file of mdFiles) {
    const content = await fs.readFile(path.join(DOCS_DIR, file), "utf-8");
    rawDocs.push({ file, content });
  }

  const validCodes = new Set(rawDocs.map((d) => parseDocFile(d.content, new Set()).code));

  const docs = rawDocs.map((d) =>
    parseDocFile(d.content, validCodes, path.join(DOCS_DIR, d.file))
  );
  // Имя исходника нужно только в сообщениях об ошибках сборки: несъёмое поле,
  // чтобы не уезжать в клиентский бандл вместе с остальными данными.
  rawDocs.forEach((d, i) =>
    Object.defineProperty(docs[i], "file", { value: d.file, enumerable: false, writable: true })
  );
  validateCrossLinks(rawDocs, validCodes);
  docs.sort((a, b) => compareCodes(a.code, b.code));
  enrichReadMoreLabels(docs);
  assignSlugs(docs);

  const { sections, byCode, bySlug } = buildSectionTree(docs);

  const data = {
    docs,
    sections,
    byCode,
    bySlug,
  };

  const ts = `// Auto-generated by scripts/build-guide-data.mjs
// Do not edit manually
import type { GuideData } from "./types";

export const guideData: GuideData = ${JSON.stringify(data, null, 2)};

export function getGuideDoc(code: string) {
  return guideData.byCode[code];
}

export function getGuideDocBySlug(slug: string) {
  return guideData.bySlug[slug];
}

export function getGuideSection(code: string) {
  return guideData.sections.find((s) => s.code === code);
}

export function getAllGuideCodes() {
  return guideData.docs.map((d) => d.code);
}

export function getAllGuideSlugs() {
  return guideData.docs.map((d) => d.slug);
}

/**
 * URL статьи по коду корпуса. Неизвестный код отдаёт /guide, а не несуществующий
 * /guide/<код>: битвая ссылка внутри собственного корпуса хуже, чем ссылка на хаб,
 * и она не должна тихонько уезжать в прод (проверяется verify_guide_data.mjs).
 */
export function guideDocUrl(code: string) {
  const doc = getGuideDoc(code);
  return doc ? \`/guide/\${doc.slug}\` : "/guide";
}
`;

  await fs.writeFile(OUT_FILE, ts, "utf-8");
  console.log(`Generated ${OUT_FILE} with ${docs.length} docs`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
