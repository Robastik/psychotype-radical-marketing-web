import React from "react";
import Image from "next/image";

/**
 * Строка «Подписка на новости» с всплывающим баланом мессенджеров.
 * Чистый CSS (hover/focus-within) — серверный компонент, без JS.
 * Логотипы — PNG из public/icons (файлы предоставлены владельцем сайта).
 */

export interface SubscribeItem {
  label: string;
  href: string;
  icon: "telegram" | "vk";
}

const marks: Record<SubscribeItem["icon"], { src: string; size: number }> = {
  telegram: { src: "/icons/telegram.png", size: 16 },
  vk: { src: "/icons/vk.png", size: 16 },
};

/** Каналы подписки — единый источник для балунов страниц и футера. */
export const subscribeItems: SubscribeItem[] = [
  { icon: "telegram", label: "Telegram", href: "https://t.me/eyeCARD_official" },
  { icon: "vk", label: "ВКонтакте", href: "https://vk.ru/eyecard" },
];

export default function SubscribeBalloon({
  label = "Подписка на новости",
  items = subscribeItems,
}: {
  label?: string;
  items?: SubscribeItem[];
}) {
  return (
    <div className="subscribe-note" tabIndex={0}>
      <span className="subscribe-label technical-data">{label}</span>
      <div className="subscribe-balloon technical-data" role="menu">
        {items.map((item) => {
          const mark = marks[item.icon];
          return (
            <a key={item.icon} href={item.href} className="subscribe-item" role="menuitem">
              <Image src={mark.src} alt="" width={mark.size} height={mark.size} className="subscribe-icon" />
              <span>{item.label}</span>
            </a>
          );
        })}
      </div>
    </div>
  );
}
