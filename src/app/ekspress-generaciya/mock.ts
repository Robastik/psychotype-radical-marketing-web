/**
 * Мок данных и симулятор джоба для макета «/ekspress-generaciya».
 *
 * Формы объектов — черновик контракта §8 (docs/EXPRESS-WEB-UI.md):
 *   GET /api/v1/express/jobs/{id} → { status, stage, active_steps[], completed_count, variants[], generations[] }
 * При интеграции бэкенда (шаг 3 плана) этот файл заменяется поллером реального
 * джоба; типы Variant/Generation остаются как клиентская модель контракта.
 *
 * Тарификация (price) — открытый вопрос §9: числа условные, в макете ничего
 * не списывается. «Гравитация» — внутренний термин: в пользовательских
 * строках — «сегменты целевой аудитории».
 */

export type Stage = "computing" | "variants" | "generating" | "done";

/** Вариант позиционирования — карточка шага «Сегменты целевой аудитории». */
export interface Variant {
  id: string;
  face: string; // «лицо» аудитории, напр. «Подарок близкому»
  motif: string; // полный мотив (титул карточки, правится инлайн)
  motifShort: string; // краткий мотив (подпись над изображением)
  emphasis: string[]; // что подчеркнуть
  axis: string; // смысл позиционирования (ось — внутреннее название поля)
  archetypes: string[];
  radicals: string[];
  story: string; // история: контекст, use case сегмента
  match: number; // % совпадения с сегментом
  reasoning: string; // обоснование (раскрывается по ▾)
  adjacent: boolean; // смежный — замок 👑 до первой оплаты
  price: number; // 🪙 (условно, см. §9)
}

/** Одна генерация внутри веера варианта. */
export interface Generation {
  id: string;
  variantId: string;
  attempt: number; // 1..≤2 повторов после оплаты
  prompt: string;
  description: string;
  /** Плейсхолдер вместо image_url (GCS придёт с бэкендом): градиент + глиф. */
  palette: [string, string];
  glyph: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Строки скользящего окна расчёта (имитация active_steps[]). */
export const COMPUTE_LINES = [
  "Загрузка изображений",
  "Распознавание товара по фото",
  "Разбор технического описания",
  "Выделение сегментов целевой аудитории",
  "Профили аудиторий · 7 радикалов",
  "Сборка вариантов позиционирования",
];

/** Строки генерации карточек. */
export const GENERATE_LINES = [
  "Промпт по выбранному профилю",
  "Генерация изображения",
  "Сборка текста карточки",
];

export interface RunOptions {
  /** Строка (0-based), на которой имитировать сбой (кнопка «Повторить»). */
  failAt?: number;
  onLine: (line: string, index: number, total: number) => void;
  /** Отмена: компонент уходит с шага / размонтируется. */
  cancelled: () => boolean;
}

/** Прогон имитации длинного шага. false = отменён или упал в failAt. */
export async function runScriptedPhase(lines: string[], opts: RunOptions): Promise<boolean> {
  for (let i = 0; i < lines.length; i++) {
    if (opts.cancelled()) return false;
    opts.onLine(lines[i], i, lines.length);
    await sleep(650 + i * 90);
    if (opts.failAt === i) return false;
  }
  return true;
}

/** Мок-выборка сегментов: 2 основных + 2 смежных (витрина с замком). */
export function pickVariants(): Variant[] {
  return [
    {
      id: "v_gift",
      face: "Подарок близкому",
      motif: "Тёплый подарок, который выбирают с заботой",
      motifShort: "Подарок с заботой",
      emphasis: ["забота", "тактильность", "повод"],
      axis: "забота ⟷ автономность",
      archetypes: ["Опекун", "Простодушный"],
      radicals: ["Эмотивный", "Гипертимный"],
      story:
        "Покупают не себе: выбирают заранее, оборачивают, вручают на праздник. Ошибиться с фактурой " +
        "страшнее, чем переплатить — вещь должна «говорить» за дарителя.",
      match: 82,
      reasoning:
        "Сигналы gift-аудитории доминируют: упоминания повода и близкого человека в отзывах аналогов, " +
        "визуал обложек конкурентов строится на эмоции вручения. Ось смещена к заботе — цена ниже " +
        "средней по подкатегории усиливает «не жалко подарить».",
      adjacent: false,
      price: 12,
    },
    {
      id: "v_practical",
      face: "Для себя, практично",
      motif: "Размер, состав и комплект — без сюрпризов",
      motifShort: "Честные факты",
      emphasis: ["состав", "размеры", "надёжность"],
      axis: "автономность ⟷ принадлежность",
      archetypes: ["Разумный", "Опекун"],
      radicals: ["Параноид", "Эпилептоид"],
      story:
        "Сравнивают карточки таблицей: состав, плотность, усадка после стирки. Решает не эмоция, " +
        "а отсутствие рисков — возврат из-за «не совпало» убивает доверие к бренду.",
      match: 71,
      reasoning:
        "Второй по совпадению сегмент: запросы с фактами (размерная сетка, материал) устойчивы, " +
        "радикал-профиль аудитории тяготеет к параноидальному запросу гарантий.",
      adjacent: false,
      price: 12,
    },
    {
      id: "v_status",
      face: "Эстетика и статус",
      motif: "Деталь, которая задаёт тон интерьеру",
      motifShort: "Эстетика и статус",
      emphasis: ["визуал", "стиль", "детали"],
      axis: "принадлежность ⟷ автономность",
      archetypes: ["Творец", "Правитель"],
      radicals: ["Истероид", "Гипертимный"],
      story:
        "Берут «как в pinterest»: важны ракурс, фактура крупным планом, сочетание с интерьером. " +
        "Карточка конкурирует не с товаром, а с картинкой из ленты.",
      match: 54,
      reasoning:
        "Смежный кластер: растёт на фото-запросах и в соцсетях, но в маркетплейс-выдаче уступает " +
        "подарочному и практичному лицам.",
      adjacent: true,
      price: 8,
    },
    {
      id: "v_family",
      face: "Уют для семьи",
      motif: "Домой, где всем тепло",
      motifShort: "Семейный уют",
      emphasis: ["дом", "комфорт", "совместность"],
      axis: "принадлежность ⟷ забота",
      archetypes: ["Славный малый", "Опекун"],
      radicals: ["Гипертимный", "Тревожный"],
      story:
        "Один на семью: мёрзнут все, нужен размер «на двоих» и чтобы пережить детей и животных. " +
        "Покупают сезонно, возвращаются за вторым — в подарок родителям.",
      match: 47,
      reasoning:
        "Смежный кластер сезонного спроса: высокая конверсия в период ноябрь–январь, " +
        "в остальное время совпадение с сегментом проседает.",
      adjacent: true,
      price: 8,
    },
  ];
}

const PALETTES: Array<[string, string]> = [
  ["oklch(34.25% 0.057 252.12)", "oklch(60% 0.11 252.12)"],
  ["oklch(45% 0.14 48.74)", "oklch(70% 0.16 65)"],
  ["oklch(40% 0.09 165)", "oklch(65% 0.12 150)"],
  ["oklch(38% 0.10 300)", "oklch(60% 0.13 310)"],
];

function mockPrompt(v: Variant, productTitle: string): string {
  return (
    `Product photo card, ${v.face.toLowerCase()} positioning. ` +
    `Motive: ${v.motif}. Emphasize: ${v.emphasis.join(", ")}. Tone: ${v.archetypes.join(" + ")}. ` +
    `Marketplace 3:4 composition, soft studio light, lifestyle scene, ` +
    `headline space top-third. Product: "${productTitle}".`
  );
}

/** Маркетинговое описание под позиционирование (демо-генерация). */
function mockDescription(v: Variant, productTitle: string): string {
  const emphasis = v.emphasis.map((e) => e.toLowerCase()).join(", ");
  return (
    `${productTitle} — ${v.motif.toLowerCase()}. ` +
    `В этой вещи важны ${emphasis}: они работают на то самое ощущение, ради которого её берут. ` +
    `${v.story} ` +
    `Профиль аудитории — ${v.archetypes.join(" и ").toLowerCase()}, ведущие радикалы — ${v.radicals
      .map((r) => r.toLowerCase())
      .join(" и ")}. ` +
    `Формулировки карточки построены по оси «${v.axis}»: заголовок собирает внимание, ` +
    `расширение снимает возражения, детали закрывают сделку.`
  );
}

/** Генерации для выбранного варианта; у первого варианта — история (веер 1/N). */
export function makeGenerations(selected: Variant[], productTitle: string): Generation[] {
  const out: Generation[] = [];
  selected.forEach((v, vi) => {
    const history = vi === 0; // демо: у первого варианта уже был черновой прогон
    const attempts = history ? [1, 2] : [1];
    attempts.forEach((a, ai) => {
      out.push({
        id: `g_${v.id}_${a}`,
        variantId: v.id,
        attempt: a,
        prompt: mockPrompt(v, productTitle),
        description: mockDescription(v, productTitle),
        palette: PALETTES[(vi + ai) % PALETTES.length],
        glyph: ["❄", "✦", "☗", "◍"][ai % 4],
      });
    });
  });
  return out;
}
