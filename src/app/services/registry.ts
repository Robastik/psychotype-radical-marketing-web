/**
 * Реестр услуг — единственный источник правды для навигации сайта.
 *
 * Отсюда питаются: выпадающее меню Header, колонка «Услуги» Footer,
 * ряд бейжей под hero в CommercialPageTemplate и staticRoutes в sitemap.
 * Новый URL услуги = одна запись здесь; расхождения механики (меню живёт,
 * а страница 404) становятся невозможны по построению.
 *
 * Состав меню — решение пользователя 23.12.2026 (research/updates/00-index.md),
 * корректировка 25.12.2026: «Создание карточек» — выпадающий список из пяти
 * пунктов; мониторинг цен вне меню (страница готовится под зрелость индекса).
 */

export type ServiceGroup = "create" | "platform";

export interface ServiceEntry {
  /** Путь без домена, совпадает с папкой в src/app. */
  path: string;
  /** Короткая метка для меню и бейжей. */
  label: string;
  /** Полный title для футера и подписей. */
  title: string;
  description: string;
  /** create — пункты выпадающего списка «Создание карточек». */
  group: ServiceGroup;
  /** Показывать в выпадающем меню Header. */
  inMenu: boolean;
  /** Показывать в ряду бейжей под hero на прочих лендингах. */
  inBadges: boolean;
  /** Путь родительской услуги — в меню Header отображается её подпунктом. */
  parent?: string;
  /** Приоритет для sitemap.ts; undefined — страница ещё не готова, в sitemap не идёт. */
  sitemapPriority?: number;
}

export const services: ServiceEntry[] = [
  {
    path: "/sozdanie-kartochek",
    label: "Генерация",
    title: "Создание карточек товаров",
    description:
      "Психологические профили аудитории из архетипов конкурентов и отзывов — и карточки, собранные под выбранный профиль.",
    group: "create",
    inMenu: true,
    inBadges: true,
    sitemapPriority: 0.9,
  },
  {
    path: "/ekspress-generaciya-kartochek",
    label: "Экспресс-генерация",
    title: "Экспресс-генерация карточек",
    description:
      "Аудитория товара по естественной гравитации — профили, промпты и карточки без полного исследования конкурентов.",
    group: "create",
    inMenu: false,
    inBadges: false,
    parent: "/sozdanie-kartochek",
    sitemapPriority: 0.85,
  },
  {
    path: "/analiz-kartochek-konkurentov",
    label: "Анализ",
    title: "Сбор и анализ карточек конкурентов",
    description:
      "Карточки конкурентов с WB и Ozon в один клик: сводка по фотоворонке, характеристикам, описанию и отзывам с вопросами.",
    group: "create",
    inMenu: true,
    inBadges: true,
    sitemapPriority: 0.85,
  },
  {
    path: "/issledovanie-otzyvov-i-voprosov",
    label: "Отзывы",
    title: "Исследование отзывов и вопросов",
    description:
      "Поведенческие признаки и покупательский профиль из отзывов и вопросов — с разбором по психотипам.",
    group: "create",
    inMenu: true,
    inBadges: true,
    sitemapPriority: 0.85,
  },
  {
    path: "/sbor-klyuchey-seo",
    label: "SEO",
    title: "Сбор ключевых слов для карточек",
    description:
      "Ключевые фразы из вордстата и с конкурентных карточек — семантика, проверенная частотностями и реальной выдачей.",
    group: "create",
    inMenu: true,
    inBadges: true,
    sitemapPriority: 0.8,
  },
  {
    path: "/mcp-servis",
    label: "MCP",
    title: "eyeCARD для AI-агентов (MCP)",
    description:
      "MCP-сервер eyeCARD: анализ карточек и аудитории прямо из агентских рабочих процессов, оплата данными.",
    group: "create",
    inMenu: true,
    inBadges: true,
    sitemapPriority: 0.75,
  },
  {
    path: "/monitoring-cen",
    label: "Мониторинг цен",
    title: "Мониторинг цен конкурентов",
    description:
      "Отслеживание цен и динамическое ценообразование на маркетплейсах. Сервис готовится к запуску.",
    group: "platform",
    inMenu: false,
    inBadges: false,
    sitemapPriority: 0.8,
  },
];

/** Пункты выпадающего меню «Создание карточек». */
export const menuServices = services.filter((s) => s.inMenu);

/** Подпункты меню по пути родителя (задаётся полем parent). */
export const childServices: Record<string, ServiceEntry[]> = {};
for (const s of services) {
  if (s.parent) (childServices[s.parent] ??= []).push(s);
}

/** Бейжи перехода между услугами под hero (текущая страница исключается на месте). */
export const badgeServices = services.filter((s) => s.inBadges);
