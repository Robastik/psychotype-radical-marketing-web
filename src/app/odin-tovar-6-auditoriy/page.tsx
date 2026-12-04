import type { Metadata } from "next";
import Link from "next/link";
import Breadcrumbs from "@/app/components/Breadcrumbs";
import { pageSeo } from "@/lib/seo";
import { seriesCases, upcomingCases, SERIES_METHOD_URL } from "./data/series-data";
import styles from "./series.module.css";

export const metadata: Metadata = pageSeo({
  path: "/odin-tovar-6-auditoriy",
  title:
    "Один товар — 6 аудиторий: серия кейсов перепозиционирования карточек | eyeCARD",
  description:
    "Серия кейсов eyeCARD: один и тот же товар получает шесть карточек под шесть психотипов покупателей. Каждое лицо — ось, архетип, радикал, шесть слоёв визуала и промт генерации. Первый кейс — термос.",
  keywords: [
    "перепозиционирование товара",
    "карточки для маркетплейсов примеры",
    "сегменты аудитории товара",
    "психотипы покупателей",
  ],
});

const EXTENSION_URL =
  "https://chromewebstore.google.com/detail/eyecard/fdmglgodmnjklcbkdjmnlbphccjcppdp";

export default function SeriesHubPage() {
  return (
    <>
      <Breadcrumbs
        items={[
          { label: "Главная", href: "/" },
          { label: "Один товар — 6 аудиторий" },
        ]}
      />
      <div className="container">
        <section className={styles.hero}>
          <h1>
            Один товар — <span className="accent-text">6 аудиторий</span>
          </h1>
          <p className={styles.lead}>
            У каждого товара есть «дефолтная гравитация» — смысл, к которому он
            тяготеет сам. Но покупателей у товара обычно несколько, и каждому
            нужен свой смысл. Серия кейсов eyeCARD берёт один реальный товар и
            собирает для него шесть карточек — по одной на каждое{" "}
            <a href={SERIES_METHOD_URL}>лицо метода</a>: своя смысловая ось,
            свой архетип, свой радикал восприятия. Это не «шесть цветовых схем»:
            меняется весь комплекс маркеров — цвет, композиция, шрифты, сюжет,
            инфографика и обещание.
          </p>
        </section>

        <section>
          <div className={styles.casesGrid}>
            {seriesCases.map((c) => (
              <Link
                key={c.slug}
                href={`/odin-tovar-6-auditoriy/${c.slug}`}
                className={styles.caseCard}
              >
                <h3>{c.name}</h3>
                <p>
                  {c.faces.length} лиц:{" "}
                  {c.faces.map((f) => f.title).join(", ")}
                </p>
                <span className={styles.caseMeta}>
                  {c.faces.length} карточки · полные разборы · промты
                </span>
              </Link>
            ))}
          </div>
          <p className={styles.upcoming}>
            В работе:{" "}
            {upcomingCases.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </p>
        </section>

        <section className={styles.protocol}>
          <h2>Зачем это продавцу</h2>
          <ol>
            <li>
              Шесть вариантов одного товара — это A/B-тест сегментов без
              изменения самого товара: за 7–14 дней при ≥1000 показов на вариант
              видно, какое лицо даёт лучший CTR и конверсию.
            </li>
            <li>
              Победитель масштабируется на основную карточку, проигравшие
              остаются резервными лицами для других аудиторий и рекламных
              креативов.
            </li>
            <li>
              Каждый разбор в серии повторяет шаги, которые делает анализ
              eyeCARD: ось → архетип → радикал → шесть слоёв визуала. Промты
              карточек — тоже часть разбора: их можно переработать под свой
              товар.
            </li>
          </ol>
        </section>

        <section className={styles.cta}>
          <h2>Проверить свою карточку</h2>
          <p>
            eyeCARD анализирует реальную карточку товара по тем же слоям и
            показывает, какое лицо она сейчас транслирует — и кому продаёт.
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
