import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import Breadcrumbs from "@/app/components/Breadcrumbs";
import { FaqJsonLd } from "@/app/guide/components/GuideJsonLd";
import { pageSeo } from "@/lib/seo";
import {
  getAllCaseSlugs,
  getSeriesCaseBySlug,
  SERIES_METHOD_URL,
  type SeriesFace,
} from "../data/series-data";
import styles from "../series.module.css";

const EXTENSION_URL =
  "https://chromewebstore.google.com/detail/eyecard/fdmglgodmnjklcbkdjmnlbphccjcppdp";

export function generateStaticParams() {
  return getAllCaseSlugs().map((slug) => ({ case: slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ case: string }>;
}): Promise<Metadata> {
  const { case: slug } = await params;
  const c = getSeriesCaseBySlug(slug);
  if (!c) {
    return { title: "Кейс не найден — серия eyeCARD" };
  }

  // ogImage: false — картинку даёт файловое соглашение сегмента
  // (./opengraph-image.tsx), как в статьях справочника.
  return pageSeo({
    path: `/odin-tovar-6-auditoriy/${c.slug}`,
    title: c.title,
    description: c.description,
    keywords: c.keywords,
    ogImage: false,
  });
}

function FaceBlock({ face }: { face: SeriesFace }) {
  return (
    <section className={styles.face}>
      <div className={styles.faceImage}>
        <Image
          src={face.image}
          alt={face.imageAlt}
          width={900}
          height={1200}
          sizes="(max-width: 860px) 100vw, 420px"
        />
      </div>
      <div>
        <h2 className={styles.faceTitle}>
          <span className={styles.num}>{face.num}.</span> «{face.title}»
        </h2>

        <div className={styles.chips}>
          <span className={styles.chip}>
            <strong>архетип: </strong>
            {face.archetypeBase}
          </span>
          <span className={styles.chip}>
            <strong>оттенок: </strong>
            {face.archetypeShade}
          </span>
          <span className={styles.chip}>
            <strong>радикал: </strong>
            {face.radical}
          </span>
          <span className={styles.chip}>
            <strong>квадрант: </strong>
            {face.quadrant}
          </span>
        </div>

        <p className={styles.def}>
          <b>Кто покупает.</b> {face.segment}
        </p>
        <p className={styles.def}>
          <b>Работа товара (JTBD).</b> {face.jtbd}
        </p>

        <div className={styles.axes}>
          {face.axes.map((a) => (
            <div key={a.axis} className={styles.axis}>
              <span className={styles.axisName}>{a.axis.toUpperCase()}</span>
              <span className={styles.faded}>{a.from}</span>
              {" → "}
              <span className={styles.dominant}>{a.to}</span>
            </div>
          ))}
        </div>

        <div className={styles.offer}>{face.offer}</div>

        <table className={styles.layers}>
          <thead>
            <tr>
              <th>Слой</th>
              <th>Что должно быть</th>
              <th>Чего не должно быть</th>
            </tr>
          </thead>
          <tbody>
            {face.layers.map((l) => (
              <tr key={l.name}>
                <td className={styles.layerName}>{l.name}</td>
                <td className={styles.should}>{l.should}</td>
                <td className={styles.shouldNot}>{l.shouldNot}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <details className={styles.prompt}>
          <summary>Промт, по которому сгенерирована эта карточка</summary>
          <pre>{face.prompt}</pre>
        </details>
      </div>
    </section>
  );
}

export default async function SeriesCasePage({
  params,
}: {
  params: Promise<{ case: string }>;
}) {
  const { case: slug } = await params;
  const c = getSeriesCaseBySlug(slug);
  if (!c) notFound();

  const faq = [
    {
      question: "Зачем одному товару шесть разных карточек?",
      answer:
        "Потому что один товар обслуживает несколько сегментов, а универсальная карточка не принадлежит ни одному. Шесть лиц — это A/B-тест позиционирования без изменения самого товара: за 7–14 дней при 1000+ показов на вариант видно, какое лицо даёт лучший CTR и конверсию.",
    },
    {
      question: "Менять при этом сам товар?",
      answer:
        "Нет, если товар универсален и разные сегменты ищут в нём разные выгоды. Менять ассортимент нужно в другом случае: когда сегментам требуются разные товары — «кроссовки для бега» и «кроссовки для прогулок» это разные товары, а не разные лица одного.",
    },
    {
      question: "Почему карточки отличаются не только цветом?",
      answer:
        "Психотип считывается комплексом маркеров: цвет, композиция, шрифты, фото-контекст, инфографика и текст. Если менять только цветовую гамму, радикал не поменяется — карточка останется транслировать тот же смысл в другой обёртке.",
    },
    {
      question: "Можно ли взять промты из кейса для своего товара?",
      answer:
        "Да, но не как шаблон с подстановкой слова, а как разбор: сначала определите ось, архетип и радикал своего сегмента, затем соберите шесть слоёв визуала и перепишите промт под свой референс. Промт работает ровно настолько, насколько точно выбрана колода до него.",
    },
  ];

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "Главная", href: "/" },
          {
            label: "Один товар — 6 аудиторий",
            href: "/odin-tovar-6-auditoriy",
          },
          { label: c.name },
        ]}
      />
      <div className="container">
        <section className={styles.hero}>
          <h1>
            {c.name}: один товар —{" "}
            <span className="accent-text">{c.faces.length} аудитории</span>
          </h1>
          <p className={styles.lead}>
            Полный разбор метода{" "}
            <a href={SERIES_METHOD_URL}>«Один товар — несколько лиц»</a> на
            живом товаре: шесть обложек, у каждой — своя смысловая ось,
            архетип, радикал и шесть слоёв визуала. Ниже каждая карточка
            показана вместе с колодой, которая её породила, и промтом, по
            которому она сгенерирована.
          </p>
          <p className={styles.productNote}>{c.productNote}</p>
        </section>

        {c.faces.map((face) => (
          <FaceBlock key={face.num} face={face} />
        ))}

        <section className={styles.protocol}>
          <h2>Как прогнать это на своём товаре</h2>
          <ol>
            <li>
              Выберите до трёх сегментов с разными JTBD — не «мужчины/женщины»,
              а «не ошибиться» / «получить кайф быстро» / «понять устройство».
            </li>
            <li>
              Для каждого соберите колоду: ось → архетип (база + оттенок) →
              радикал → шесть слоёв. Только потом — обещание и картинку.
            </li>
            <li>
              Тестируйте варианты как отдельные карточки: 7–14 дней, ≥1000
              показов на вариант, метрики — CTR, CR, CPA.
            </li>
            <li>
              Победителя масштабируйте, остальные лица оставьте резервными для
              других аудиторий и креативов.
            </li>
          </ol>
        </section>

        <FaqJsonLd items={faq} />

        <section className={styles.cta}>
          <h2>Какое лицо транслирует ваша карточка сейчас?</h2>
          <p>
            Анализ eyeCARD разбирает реальную карточку по тем же шести слоям и
            показывает, какому сегменту она продаёт — и каких покупателей не
            видит.
          </p>
          <a
            href={EXTENSION_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary"
            style={{ padding: "16px 48px" }}
          >
            Установить расширение
          </a>
        </section>
      </div>
    </>
  );
}
