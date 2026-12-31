"use client";

/**
 * Макет рабочей страницы экспресс-генерации (docs/EXPRESS-WEB-UI.md §2–§7).
 * Всё на моках `./mock.ts`: ни одного запроса на бэкенд. Формы данных =
 * черновик контракта §8, чтобы живой шаг 3 подменял моки без переделки UI.
 *
 * Терминология §1 (юридическое правило): никаких «Войти» / «Авторизация» /
 * «Привязать» — только «Куда отправить результат», «Выбрать куда».
 * «Гравитация» — внутренний термин, в UI: «Сегменты целевой аудитории».
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import styles from "./express.module.css";
import {
  COMPUTE_LINES,
  GENERATE_LINES,
  type Generation,
  type Variant,
  makeGenerations,
  pickVariants,
  runScriptedPhase,
} from "./mock";

/* ── Константы макета ──────────────────────────────────────────── */

const TG_BOT_URL = "https://t.me/eyeCARD_bot";
const VK_DIALOG_URL = "https://vk.com/im?sel=-244617415";
const DRAFT_KEY = "ekspre…t-v1";
const DEMO_QUOTA = 25; // потолок DEMO_CAPS.express (§6) — отображение, не расчёт
const MOCK_BALANCE = 85; // «баланс» после первой оплаты (макет)
const MAX_PHOTOS = 2;
const MAX_TITLE = 200;
const MAX_FILE_MB = 1;
const DOWNSCALE_PX = 1024;
const OK_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_REPEATS = 2;

type Stage = "form" | "computing" | "variants" | "generating" | "done" | "error";
type StepId = "product" | "gravity" | "cards";
type Channel = "telegram" | "vk";

interface Draft {
  title: string;
  category: string;
  price: string;
  description: string;
}

const EMPTY_DRAFT: Draft = { title: "", category: "", price: "", description: "" };

interface PickedImage {
  url: string; // dataURL downscaled превью
  name: string;
  id: string; // уникальность: один и тот же файл может быть добавлен дважды
}

/* ── Плейсхолдер генерации (image_url придёт с GCS-контрактом) ── */

function MockCard({ gen, caption }: { gen: Generation; caption?: boolean }) {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: `linear-gradient(160deg, ${gen.palette[0]}, ${gen.palette[1]})`,
      }}
    >
      <div className={styles.fanGlyph}>{gen.glyph}</div>
      {caption && (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
          <div className={styles.fanCaption} style={{ margin: 10 }}>{gen.description.slice(0, 90)}…</div>
        </div>
      )}
    </div>
  );
}

/* ── Компонент страницы ────────────────────────────────────────── */

export default function ExpressDemo() {
  /* --- шаг 1: форма --- */
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [images, setImages] = useState<PickedImage[]>([]);
  const [formErr, setFormErr] = useState("");
  const [photoErr, setPhotoErr] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  /* --- машина аккордеона (§7) --- */
  const [stage, setStage] = useState<Stage>("form");
  const [openStep, setOpenStep] = useState<StepId | null>("product");
  const gravityRef = useRef<HTMLDetailsElement | null>(null);
  const cardsRef = useRef<HTMLDetailsElement | null>(null);

  /* --- шаг 2 --- */
  const [statusLines, setStatusLines] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [errMsg, setErrMsg] = useState("");
  const [variants, setVariants] = useState<Variant[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [edits, setEdits] = useState<Record<string, Partial<Record<EditField, string>>>>({});
  const [editing, setEditing] = useState<string | null>(null); // `${variantId}:${field}`

  /* --- шаг 3 --- */
  const [generations, setGenerations] = useState<Generation[]>([]);
  const [fanIndex, setFanIndex] = useState<Record<string, number>>({});
  const [lightbox, setLightbox] = useState<Generation | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  /* --- канал (§6) и отладка макета --- */
  const [channel, setChannel] = useState<Channel | null>(null);
  const [channelOpen, setChannelOpen] = useState(false);
  const [debugPaid, setDebugPaid] = useState(false);
  const [debugFail, setDebugFail] = useState(false);

  const cancelledRef = useRef(false);
  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  /* --- черновик формы: localStorage (§7.5, без сервера в макете) --- */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      // Статический экспорт: черновик подтягиваем пост-маунт (ленивый useState читал бы
      // window при сборке и дал бы hydration mismatch). Осознанное исключение правила.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setDraft({ ...EMPTY_DRAFT, ...JSON.parse(raw) });
    } catch {
      /* приватный режим / мусор — стартуем с чистой формы */
    }
  }, []);
  useEffect(() => {
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* не критично для макета */
    }
  }, [draft]);

  /* ── загрузка фото: валидация + downscale ≤1024 (§3) ── */
  const addFiles = useCallback(async (files: FileList | File[]) => {
    setPhotoErr("");
    let count = images.length;
    for (const f of Array.from(files)) {
      if (count + 1 > MAX_PHOTOS) {
        setPhotoErr(`Не больше ${MAX_PHOTOS} фото.`);
        break;
      }
      if (!OK_TYPES.includes(f.type)) {
        setPhotoErr(`Формат не подходит (${f.name}): нужны jpg, png или webp.`);
        continue;
      }
      if (f.size > MAX_FILE_MB * 1024 * 1024) {
        setPhotoErr(`Файл ${f.name} больше ${MAX_FILE_MB} MB.`);
        continue;
      }
      const url = await downscaleToDataUrl(f);
      count += 1;
      setImages((prev) =>
        prev.length >= MAX_PHOTOS
          ? prev
          : [...prev, { url, name: f.name, id: `${f.name}-${count}-${Date.now()}-${prev.length}` }],
      );
    }
  }, [images.length]);

  /* ── конвейер: расчёт (computing) ── */
  const startComputing = useCallback(async () => {
    setStage("computing");
    setOpenStep("gravity");
    setStatusLines([]);
    setProgress(0);
    setErrMsg("");
    requestAnimationFrame(() =>
      gravityRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
    const failAt = debugFail ? 3 : undefined;
    const ok = await runScriptedPhase(COMPUTE_LINES, {
      failAt,
      cancelled: () => cancelledRef.current,
      onLine: (line, i, total) => {
        setStatusLines((prev) => [...prev.slice(-1), line]); // окно: последние 2
        setProgress((i + 1) / total);
      },
    });
    if (cancelledRef.current) return;
    if (!ok && failAt !== undefined) {
      setStage("error");
      setErrMsg("Расчёт не завершён: модель не ответила. Форма сохранена — попробуйте ещё раз.");
      return;
    }
    const vs = pickVariants();
    setVariants(vs);
    setSelected(new Set(vs.filter((v) => !v.adjacent).map((v) => v.id)));
    setStage("variants");
  }, [debugFail]);

  const runExpress = useCallback(() => {
    if (!draft.title.trim()) {
      setFormErr("Укажите название товара — оно участвует в распознавании.");
      return;
    }
    if (images.length === 0) {
      setFormErr("Нужно фото товара.");
      return;
    }
    setFormErr("");
    void startComputing();
  }, [draft.title, images.length, startComputing]);

  /* ── конвейер: генерация карточек ── */
  const runGenerate = useCallback(async () => {
    const chosen = variants.filter((v) => selected.has(v.id));
    if (chosen.length === 0) return;
    setStage("generating");
    setOpenStep("cards");
    setStatusLines([]);
    setProgress(0);
    requestAnimationFrame(() =>
      cardsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
    const lines = chosen.flatMap((v) => GENERATE_LINES.map((l) => `${v.face}: ${l}`));
    await runScriptedPhase(lines, {
      cancelled: () => cancelledRef.current,
      onLine: (line, i, total) => {
        setStatusLines((prev) => [...prev.slice(-1), line]);
        setProgress((i + 1) / total);
      },
    });
    if (cancelledRef.current) return;
    const gens = makeGenerations(chosen, draft.title.trim() || "Товар");
    setGenerations(gens);
    setStage("done");
  }, [draft.title, selected, variants]);

  /* ── доступность шагов (машина §7.4) ── */
  const stepState: Record<StepId, "active" | "completed" | "inactive"> = {
    product: stage === "form" ? "active" : "completed",
    gravity: stage === "computing" || stage === "variants" || stage === "error" ? "active" : stage === "generating" || stage === "done" ? "completed" : "inactive",
    cards: stage === "generating" ? "active" : stage === "done" ? "completed" : "inactive",
  };
  const canOpen = (s: StepId) => stepState[s] !== "inactive";

  const onSummaryClick = (s: StepId) => (e: React.MouseEvent) => {
    e.preventDefault(); // переключение программное (§7.1)
    if (!canOpen(s)) return;
    // завершённый шаг можно закрыть; активный — нельзя; открыт ровно один
    if (openStep === s) {
      if (stepState[s] === "completed") setOpenStep(null);
      return;
    }
    setOpenStep(s);
  };

  /* ── шаг 2: выбор и правка сегментов ── */
  const toggleSelect = (v: Variant) => {
    if (v.adjacent && !debugPaid) return; // замок: только после «первой оплаты» (макет)
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(v.id)) next.delete(v.id);
      else next.add(v.id);
      return next;
    });
  };

  const totalSelectedPrice = variants
    .filter((v) => selected.has(v.id))
    .reduce((s, v) => s + v.price, 0);

  /* ── шаг 3: повтор генерации (после «оплаты», ≤2 на вариант) ── */
  const repeatCount = (vid: string) => generations.filter((g) => g.variantId === vid).length;

  const regenerate = (v: Variant) => {
    if (!debugPaid) return;
    if (repeatCount(v.id) >= MAX_REPEATS + 1) return;
    const mine = generations.filter((g) => g.variantId === v.id);
    const last = mine[mine.length - 1];
    if (!last) return;
    const next: Generation = {
      ...last,
      id: `r_${v.id}_${mine.length + 1}`, // префикс r_ — повтор; уникален счётчиком попыток
      attempt: mine.length + 1,
      palette: [last.palette[1], last.palette[0]],
      glyph: ["◈", "✺", "❖"][mine.length % 3],
    };
    setGenerations((prev) => [...prev, next]);
    setFanIndex((fi) => ({ ...fi, [v.id]: generations.length }));
  };

  /* ── рендер ── */

  const readOnlyProduct = stage !== "form";
  const showGenWindow = stage === "generating";
  const quotaText = debugPaid ? `Доступно ${MOCK_BALANCE} 🪙` : `Для демо доступно ${DEMO_QUOTA} 🪙`;
  const chanLabel = channel === "telegram" ? "Telegram" : channel === "vk" ? "VK" : null;

  return (
    <div className={styles.wrap}>
      <div className={styles.col}>
        <header className={styles.head}>
          <span className={styles.statusTag}>
            [ status ]: {stage === "form" ? "ожидает запуск" : stage === "done" ? "готово" : "в работе"}
          </span>
          <h1 className={styles.h1}>Экспресс-генерация карточек</h1>
          <p className={styles.sub}>
            Один проход, без ручной настройки: добавить товар → выбрать сегменты целевой
            аудитории → сгенерировать карточки.
          </p>
          <p className={styles.channelRow}>
            Куда отправить результат?
            {chanLabel ? (
              <>
                <span className={styles.chanDone}>✓ {chanLabel}</span>
                <button type="button" className={styles.channelLink} onClick={() => setChannelOpen(true)}>
                  изменить
                </button>
              </>
            ) : (
              <button type="button" className={styles.channelLink} onClick={() => setChannelOpen(true)}>
                Выбрать куда
              </button>
            )}
          </p>
        </header>

        <div className={styles.accordion}>
          {/* ═══ ШАГ 1 · ТОВАР ═══ */}
          <details open={openStep === "product"} data-open={openStep === "product"}>
            <summary
              className={`${styles.stepSummary} ${stepState.product === "active" ? styles.stateActive : styles.stateCompleted}`}
              onClick={onSummaryClick("product")}
            >
              <span className={styles.stepNum}>{stepState.product === "completed" ? "✓" : "1"}</span>
              <span className={styles.stepTitle}>Товар</span>
              <span className={styles.chevron}>▾</span>
            </summary>
            <div className={`${styles.stepBody} ${readOnlyProduct ? styles.readonly : ""}`}>
              <div className={styles.form}>
                <div
                  className={`${styles.dropzone} ${dragOver ? styles.dropzoneDrag : ""}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => fileRef.current?.click()}
                  onKeyDown={(e) => e.key === "Enter" && fileRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => { e.preventDefault(); setDragOver(false); void addFiles(e.dataTransfer.files); }}
                >
                  Фото товара — не больше {MAX_PHOTOS}
                  <span className={styles.dzHint}>
                    jpg / png / webp, до {MAX_FILE_MB} MB
                  </span>
                  <input
                    ref={fileRef}
                    type="file"
                    accept={OK_TYPES.join(",")}
                    multiple
                    hidden
                    onChange={(e) => e.target.files && void addFiles(e.target.files)}
                  />
                </div>
                {images.length > 0 && (
                  <div className={styles.previews}>
                    {images.map((im, i) => (
                      <div className={styles.thumb} key={im.id}>
                        <img src={im.url} alt={`Фото ${i + 1}`} />
                        {!readOnlyProduct && (
                          <button
                            type="button"
                            className={styles.thumbDel}
                            aria-label="Удалить фото"
                            onClick={() => setImages((prev) => prev.filter((x) => x.id !== im.id))}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {photoErr && <p className={styles.formErr}>{photoErr}</p>}

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="ex-title">Название <span className={styles.req}>*</span></label>
                  <input
                    id="ex-title"
                    className={styles.input}
                    maxLength={MAX_TITLE}
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    placeholder="Плед вязаный меланж 150×200"
                  />
                  <span className={styles.counter}>{draft.title.length}/{MAX_TITLE}</span>
                </div>

                <div className={styles.fieldRow}>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="ex-cat">Категория</label>
                    <input
                      id="ex-cat"
                      className={styles.input}
                      value={draft.category}
                      onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                      placeholder="Дом и интерьер"
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="ex-price">Цена, ₽</label>
                    <input
                      id="ex-price"
                      className={styles.input}
                      inputMode="numeric"
                      value={draft.price}
                      onChange={(e) => setDraft({ ...draft, price: e.target.value.replace(/[^\d]/g, "") })}
                      placeholder="2 490"
                    />
                  </div>
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="ex-desc">Описание — техническое</label>
                  <textarea
                    id="ex-desc"
                    className={styles.textarea}
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    placeholder="Технические данные для идентификации товара: состав, материал, размеры, комплектация. Без маркетинговых формулировок."
                  />
                </div>

                {formErr && <p className={styles.formErr}>{formErr}</p>}

                <div className={styles.quota}>{quotaText}</div>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnRun} ${stage === "computing" ? styles.pulse : ""}`}
                  disabled={stage !== "form"}
                  onClick={runExpress}
                >
                  ⚡ Запустить экспресс
                </button>
              </div>
            </div>
          </details>

          {/* ═══ ШАГ 2 · СЕГМЕНТЫ ЦЕЛЕВОЙ АУДИТОРИИ ═══ */}
          <details
            ref={gravityRef}
            open={openStep === "gravity"}
            data-open={openStep === "gravity"}
          >
            <summary
              className={`${styles.stepSummary} ${
                stepState.gravity === "active" ? styles.stateActive : stepState.gravity === "completed" ? styles.stateCompleted : styles.stateInactive
              }`}
              onClick={onSummaryClick("gravity")}
            >
              <span className={styles.stepNum}>{stepState.gravity === "completed" ? "✓" : "2"}</span>
              <span className={styles.stepTitle}>Сегменты целевой аудитории</span>
              {(stepState.gravity === "active" && stage === "computing") && <span className={`${styles.stepNum} ${styles.pulse}`}>…</span>}
              <span className={styles.chevron}>▾</span>
            </summary>
            {canOpen("gravity") && (
              <div className={`${styles.stepBody} ${stepState.gravity === "completed" ? styles.readonly : ""}`}>
                {/* скользящее окно статусов: последние 2 строки (§4) */}
                {(stage === "computing" || stage === "error") && (
                  <>
                    <div className={styles.statusWindow}>
                      {(statusLines.length ? statusLines : ["Инициализация"]).slice(-2).map((l, i, arr) => (
                        <div
                          key={`${l}-${i}`}
                          className={`${styles.statusLine} ${i === arr.length - 1 ? styles.statusActiveLine : ""} ${stage === "error" && i === arr.length - 1 ? styles.statusErr : ""}`}
                        >
                          {">"} {stage === "error" && i === arr.length - 1 ? errMsg : l}
                        </div>
                      ))}
                      {stage === "error" && (
                        <div className={styles.statusDim}>техническая причина — в консоли браузера (console)</div>
                      )}
                    </div>
                    <div className={styles.progressTrack}><div className={styles.progressFill} style={{ width: `${Math.round(progress * 100)}%` }} /></div>
                    {stage === "error" && (
                      <div className={styles.retryRow}>
                        <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={() => void startComputing()}>
                          ↻ Повторить
                        </button>
                      </div>
                    )}
                  </>
                )}

                {(stage === "variants" || stage === "generating" || stage === "done") && variants.length > 0 && (
                  <>
                    <p className={styles.varHeadline}>[ variants ]: варианты позиционирования — выберите нужные</p>
                    <div className={styles.varGrid}>
                      {variants.map((v) => (
                        <VariantCard
                          key={v.id}
                          v={v}
                          selected={selected.has(v.id)}
                          locked={v.adjacent && !debugPaid}
                          readOnly={stepState.gravity === "completed"}
                          edits={edits[v.id]}
                          editing={editing}
                          onStartEdit={(field) => setEditing(`${v.id}:${field}`)}
                          onCommitEdit={(field, value) => {
                            setEdits((prev) => ({ ...prev, [v.id]: { ...prev[v.id], [field]: value } }));
                            setEditing(null);
                          }}
                          onCancelEdit={() => setEditing(null)}
                          onToggle={() => toggleSelect(v)}
                        />
                      ))}
                    </div>

                    <p className={styles.selectSummary}>
                      Выбрано {selected.size} · {totalSelectedPrice} 🪙
                    </p>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnGo}`}
                      disabled={selected.size === 0 || stepState.gravity === "completed"}
                      onClick={() => void runGenerate()}
                    >
                      Сгенерировать <span className={styles.btnPrice}>{totalSelectedPrice} 🪙</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </details>

          {/* ═══ ШАГ 3 · КАРТОЧКИ (тёмный дашборд) ═══ */}
          <details ref={cardsRef} open={openStep === "cards"} data-open={openStep === "cards"}>
            <summary
              className={`${styles.stepSummary} ${
                stepState.cards === "active" ? styles.stateActive : stepState.cards === "completed" ? styles.stateCompleted : styles.stateInactive
              }`}
              onClick={onSummaryClick("cards")}
            >
              <span className={styles.stepNum}>{stepState.cards === "completed" ? "✓" : "3"}</span>
              <span className={styles.stepTitle}>Карточки</span>
              <span className={styles.chevron}>▾</span>
            </summary>
            {canOpen("cards") && (
              <div className={styles.dash}>
                {showGenWindow && (
                  <>
                    <div className={styles.statusWindow}>
                      {(statusLines.length ? statusLines : ["Старт генерации"]).slice(-2).map((l, i, arr) => (
                        <div key={`${l}-${i}`} className={`${styles.statusLine} ${i === arr.length - 1 ? styles.statusActiveLine : ""}`}>
                          {">"} {l}
                        </div>
                      ))}
                    </div>
                    <div className={styles.progressTrack}><div className={styles.progressFill} style={{ width: `${Math.round(progress * 100)}%` }} /></div>
                  </>
                )}
                {stage === "done" && (
                  <>
                    {variants
                      .filter((v) => selected.has(v.id))
                      .map((v) => (
                        <GenerationGroup
                          key={v.id}
                          v={variantWithEdits(v, edits)}
                          gens={generations.filter((g) => g.variantId === v.id)}
                          fanIdx={fanIndex[v.id] ?? null}
                          onFan={(i) => setFanIndex((prev) => ({ ...prev, [v.id]: i }))}
                          onLightbox={setLightbox}
                          paid={debugPaid}
                          repeatsLeft={Math.max(0, MAX_REPEATS + 1 - repeatCount(v.id))}
                          onRepeat={() => regenerate(v)}
                          copiedId={copiedId}
                          onCopy={(id) => {
                            void navigator.clipboard?.writeText(generations.find((g) => g.id === id)?.prompt ?? "");
                            setCopiedId(id);
                            setTimeout(() => setCopiedId(null), 1600);
                          }}
                        />
                      ))}
                    {/* скачать и (+) получить в мессенджер */}
                    <div className={styles.dashFoot}>
                      <ZipButton paid={debugPaid} />
                      <span className={styles.plusSep} aria-hidden="true">+</span>
                      <button type="button" className={styles.btnDark} onClick={() => setChannelOpen(true)}>
                        Куда: {chanLabel ?? "Telegram / VK"}
                      </button>
                    </div>
                    <div className={styles.bridges}>
                      <Link className={styles.bridgeLink} href="/issledovanie-otzyvov-i-voprosov">
                        Уточнить позиционирование отзывами →
                      </Link>
                      <Link className={styles.bridgeLink} href="/analiz-kartochek-konkurentov">
                        Сверить с карточками конкурентов →
                      </Link>
                      <Link className={styles.bridgeLink} href="/zakaz-integratsii">
                        Заказать интеграцию сервиса в вашу компанию →
                      </Link>
                    </div>
                  </>
                )}
                {stepState.cards === "active" && !showGenWindow && (
                  <div className={`${styles.statusLine} ${styles.statusDim}`}>Ожидание выбора вариантов…</div>
                )}
              </div>
            )}
          </details>
        </div>

        {/* отладка макета: показать поведение до/после первой оплаты и сбой */}
        <div className={styles.debugRow}>
          <span>макет · без бэкенда</span>
          <label>
            <input type="checkbox" checked={debugPaid} onChange={(e) => setDebugPaid(e.target.checked)} />
            симулировать первую оплату (откроет замки)
          </label>
          <label>
            <input type="checkbox" checked={debugFail} onChange={(e) => setDebugFail(e.target.checked)} />
            сбой при расчёте (следующий запуск)
          </label>
          {stage !== "form" && (
            <button type="button" className={styles.channelLink} onClick={() => { setStage("form"); setOpenStep("product"); setVariants([]); setSelected(new Set()); setGenerations([]); setStatusLines([]); setErrMsg(""); }}>
              сбросить макет
            </button>
          )}
        </div>
      </div>

      {/* модалка выбора канала (§1: не «войти», а «куда отправить результат») */}
      {channelOpen && (
        <div className={styles.modalBack} onClick={() => setChannelOpen(false)} role="dialog" aria-modal="true" aria-label="Канал для информирования">
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h2 className={styles.modalTitle}>Куда отправить результат?</h2>
            <p className={styles.modalText}>
              Выберите мессенджер для связи — в него придут все созданные материалы
              и отчёт о проделанной работе.
            </p>
            <div className={styles.chanBtns}>
              <a
                className={`${styles.btn} ${styles.chanBtn}`}
                href={TG_BOT_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setChannel("telegram")}
              >
                <Image src="/icons/telegram.png" alt="" width={18} height={18} className={styles.chanIcon} />
                Telegram
                {channel === "telegram" && <span className={styles.chanDone}>✓</span>}
              </a>
              <a
                className={`${styles.btn} ${styles.chanBtn}`}
                href={VK_DIALOG_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setChannel("vk")}
              >
                <Image src="/icons/vk.png" alt="" width={18} height={18} className={styles.chanIcon} />
                VK
                {channel === "vk" && <span className={styles.chanDone}>✓</span>}
              </a>
            </div>
            <button type="button" className={styles.modalClose} onClick={() => setChannelOpen(false)}>
              Позже
            </button>
          </div>
        </div>
      )}

      {/* лайтбокс генерации */}
      {lightbox && (
        <div className={styles.lightbox} onClick={() => setLightbox(null)} role="dialog" aria-modal="true" aria-label="Просмотр карточки">
          <div className={styles.lightboxInner} style={{ background: `linear-gradient(160deg, ${lightbox.palette[0]}, ${lightbox.palette[1]})` }}>
            <div className={styles.fanGlyph} style={{ fontSize: 96 }}>{lightbox.glyph}</div>
            <div className={styles.fanCaption} style={{ margin: "0 0 8px" }}>{lightbox.description}</div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Шаг 2 · карточка сегмента ─────────────────────────────────── */

type EditField = "motif" | "emphasis" | "axis" | "archetypes" | "radicals" | "story";

const EDIT_ROWS: Array<{ field: EditField; label: string }> = [
  { field: "motif", label: "Мотив" },
  { field: "emphasis", label: "Подчеркнуть" },
  { field: "axis", label: "Смысл" },
  { field: "archetypes", label: "Архетипы" },
  { field: "radicals", label: "Радикалы" },
  { field: "story", label: "История" },
];

function variantWithEdits(v: Variant, edits: Record<string, Partial<Record<EditField, string>>>): Variant {
  const e = edits[v.id];
  if (!e) return v;
  return {
    ...v,
    ...(e.motif !== undefined ? { motif: e.motif } : {}),
    ...(e.emphasis !== undefined ? { emphasis: e.emphasis.split(",").map((s) => s.trim()).filter(Boolean) } : {}),
    ...(e.axis !== undefined ? { axis: e.axis } : {}),
    ...(e.archetypes !== undefined ? { archetypes: e.archetypes.split(",").map((s) => s.trim()).filter(Boolean) } : {}),
    ...(e.radicals !== undefined ? { radicals: e.radicals.split(/[,·]/).map((s) => s.trim()).filter(Boolean) } : {}),
    ...(e.story !== undefined ? { story: e.story } : {}),
  };
}

function fieldValue(v: Variant, field: EditField): string {
  switch (field) {
    case "motif": return v.motif;
    case "emphasis": return v.emphasis.join(", ");
    case "axis": return v.axis;
    case "archetypes": return v.archetypes.join(", ");
    case "radicals": return v.radicals.join(" · ");
    case "story": return v.story;
  }
}

function VariantCard({
  v, selected, locked, readOnly, edits, editing, onStartEdit, onCommitEdit, onCancelEdit, onToggle,
}: {
  v: Variant;
  selected: boolean;
  locked: boolean;
  readOnly: boolean;
  edits?: Partial<Record<EditField, string>>;
  editing: string | null;
  onStartEdit: (f: EditField) => void;
  onCommitEdit: (f: EditField, value: string) => void;
  onCancelEdit: () => void;
  onToggle: () => void;
}) {
  const shown = variantWithEdits(v, edits ? { [v.id]: edits } : {});
  const [openReason, setOpenReason] = useState(false);
  return (
    <div className={`${styles.varCard} ${selected ? styles.varCardSelected : ""} ${locked ? styles.varCardLocked : ""}`}>
      <div className={styles.varTop}>
        <input
          type="checkbox"
          className={`${styles.varCheck} ${locked ? styles.varCheckLocked : ""}`}
          checked={selected}
          disabled={readOnly}
          aria-label={`Выбрать вариант ${shown.face}`}
          onChange={onToggle}
        />
        {locked ? (
          <span className={`${styles.faceTag} ${styles.faceTagLocked}`} aria-label="Доступно после первой оплаты">
            {shown.face} 👑
            <span className={styles.tip}>После первой оплаты</span>
          </span>
        ) : (
          <span className={`${styles.faceTag} ${!v.adjacent ? styles.faceTagMain : ""}`}>{shown.face}</span>
        )}
        {/* match % убран: в экспрессе оценки не считаем — только порядок выдачи и метка смежности */}
        <span className={styles.varPrice}>{shown.price} 🪙</span>
      </div>
      {EDIT_ROWS.map(({ field, label }) => {
        const key = `${v.id}:${field}`;
        const isEditing = editing === key && !readOnly;
        return (
          <div className={styles.vrow} key={field}>
            <span className={styles.vrowLabel}>{label}</span>
            {isEditing ? (
              <input
                autoFocus
                className={`${styles.input} ${styles.inlineEdit}`}
                defaultValue={fieldValue(shown, field)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onCommitEdit(field, (e.target as HTMLInputElement).value);
                  if (e.key === "Escape") onCancelEdit();
                }}
                onBlur={(e) => onCommitEdit(field, e.target.value)}
              />
            ) : (
              <>
                <span className={styles.vrowValue}>{fieldValue(shown, field)}</span>
                {!readOnly && (
                  <button type="button" className={styles.editBtn} onClick={() => onStartEdit(field)}>
                    править
                  </button>
                )}
              </>
            )}
          </div>
        );
      })}
      <button type="button" className={styles.reasonToggle} onClick={() => setOpenReason((o) => !o)}>
        обоснование {openReason ? "▴" : "▾"}
      </button>
      {openReason && <p className={styles.reasonText}>{shown.reasoning}</p>}
    </div>
  );
}

/* ── Шаг 3 · группа генераций сегмента (веер) ─────────────────── */

function GenerationGroup({
  v, gens, fanIdx, onFan, onLightbox, paid, repeatsLeft, onRepeat, copiedId, onCopy,
}: {
  v: Variant;
  gens: Generation[];
  fanIdx: number | null;
  onFan: (i: number) => void;
  onLightbox: (g: Generation) => void;
  paid: boolean;
  repeatsLeft: number;
  onRepeat: () => void;
  copiedId: string | null;
  onCopy: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (gens.length === 0) return null;
  const top = fanIdx === null ? gens.length - 1 : Math.min(fanIdx, gens.length - 1);
  const active = gens[top];
  const visible = [0, 1, 2].map((off) => (top - off + gens.length) % gens.length).filter((i, k, arr) => arr.indexOf(i) === k);
  return (
    <div className={styles.group}>
      <div className={styles.groupHead}>
        <span className={styles.groupTitle}>{v.motif}</span>
      </div>
      <div className={styles.groupBody}>
        <div>
          <div className={styles.motifShort}>{v.motifShort}</div>
          <div className={styles.fan}>
            {visible.map((gi, depth) => (
              <div
                key={gens[gi].id}
                className={styles.fanImg}
                style={{
                  transform: `translate(${depth * 7}px, ${depth * -7}px) scale(${1 - depth * 0.05})`,
                  zIndex: 10 - depth,
                  opacity: depth === 0 ? 1 : 0.55 - depth * 0.15,
                }}
                onClick={() => (depth === 0 ? onLightbox(gens[gi]) : onFan(gi))}
                role="button"
                tabIndex={depth === 0 ? -1 : 0}
                aria-label={depth === 0 ? "Открыть карточку" : `Показать генерацию ${gi + 1}`}
              >
                <MockCard gen={gens[gi]} caption={false} />
              </div>
            ))}
          </div>
          <div className={styles.fanNav}>
            <span className={styles.fanNavBtns}>
              <button
                type="button"
                className={styles.fanNavBtn}
                aria-label="Предыдущая генерация"
                onClick={() => onFan((top - 1 + gens.length) % gens.length)}
                disabled={gens.length < 2}
              >
                ‹
              </button>
              <span className={styles.fanCount}>{top + 1} / {gens.length}</span>
              <button
                type="button"
                className={styles.fanNavBtn}
                aria-label="Следующая генерация"
                onClick={() => onFan((top + 1) % gens.length)}
                disabled={gens.length < 2}
              >
                ›
              </button>
            </span>
            {/* метка повтора — справа от навигации веера */}
            {active.attempt > 1 && <span className={styles.attemptTag}>повтор {active.attempt}</span>}
          </div>
          {/* повтор варианта — под навигацией веера */}
          <div className={styles.groupActions}>
            <RepeatButton paid={paid} left={repeatsLeft} onRepeat={onRepeat} />
          </div>
          {/* копирование промпта — под кнопкой повтора */}
          <div className={`${styles.promptRow} ${styles.copyUnderFan}`}>
            <button type="button" className={styles.copyBtn} onClick={() => onCopy(active.id)}>
              {copiedId === active.id ? "скопировано ✓" : "промпт: копировать"}
            </button>
          </div>
        </div>
        <div className={styles.groupSide}>
          {/* сводка позиционирования (вместо бейджей) */}
          <div className={styles.posSummary}>
            <div className={styles.prow}><span className={styles.prowLabel}>Сегмент</span><span>{v.face}</span></div>
            <div className={styles.prow}><span className={styles.prowLabel}>Смысл</span><span>{v.axis}</span></div>
            <div className={styles.prow}><span className={styles.prowLabel}>Подчеркнуть</span><span>{v.emphasis.join(", ")}</span></div>
            <div className={styles.prow}><span className={styles.prowLabel}>Архетипы</span><span>{v.archetypes.join(", ")}</span></div>
            <div className={styles.prow}><span className={styles.prowLabel}>Радикалы</span><span>{v.radicals.join(", ")}</span></div>
            <div className={styles.prow}><span className={styles.prowLabel}>История</span><span>{v.story}</span></div>
          </div>
          {/* сгенерированное маркетинговое описание: развернуть/свернуть */}
          <div className={`${styles.descBlock} ${expanded ? "" : styles.descClamp}`}>
            {active.description}
          </div>
          <div className={styles.promptRow}>
            <button type="button" className={styles.copyBtn} onClick={() => setExpanded((e) => !e)}>
              {expanded ? "свернуть ▴" : "развернуть ▾"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Повтор ≤2/вариант: в демо — hover-символ замка (§5). */
function RepeatButton({ paid, left, onRepeat }: { paid: boolean; left: number; onRepeat: () => void }) {
  if (!paid) {
    return (
      <span className={styles.lockBadge} style={{ display: "inline-block" }} aria-label="Повтор доступен после первой оплаты">
        <button type="button" className={`${styles.btnDark} ${styles.btnDarkPaid}`} onClick={(e) => e.preventDefault()}>
          ↻ Повторить
        </button>
        <span className={styles.tip}>👑 После первой оплаты</span>
      </span>
    );
  }
  return (
    <button type="button" className={styles.btnDark} onClick={onRepeat} disabled={left <= 0}>
      ↻ Повторить {left > 0 ? `· осталось ${left}` : "· лимит вариантов"}
    </button>
  );
}

/** ZIP: платная опция — замок до первой оплаты (§5). */
function ZipButton({ paid }: { paid: boolean }) {
  if (!paid) {
    return (
      <span className={styles.lockBadge} aria-label="ZIP доступен после первой оплаты">
        <button type="button" className={`${styles.btnDark} ${styles.btnDarkPaid}`} onClick={(e) => e.preventDefault()}>
          ⤓ Скачать всё (ZIP)
        </button>
        <span className={styles.tip}>👑 После первой оплаты</span>
      </span>
    );
  }
  return (
    <button
      type="button"
      className={styles.btnDark}
      onClick={() => window.alert("Макет: сборка ZIP появится с бэкендом (§8).")}
    >
      ⤓ Скачать всё (ZIP)
    </button>
  );
}

/* ── downscale превью на клиенте (§3) ──────────────────────────── */

function downscaleToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read"));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("decode"));
      img.onload = () => {
        const scale = Math.min(1, DOWNSCALE_PX / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) { resolve(String(reader.result)); return; }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
