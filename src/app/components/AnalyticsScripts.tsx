'use client';

import { useEffect } from 'react';
import Script from 'next/script';

const GA_ID = "G-JLVE7DW2ML";
const METRIKA_ID = "111669639";

export default function AnalyticsScripts() {
  // Делегирование ловит все подходящие ссылки на сайте, включая лендинги и будущие.
  // 1) «переход к установке расширения» — клик по ссылке на Chrome Web Store;
  // 2) «клик по подписке на новости» — строки Telegram/ВК в балунах и футере.
  useEffect(() => {
    const STORE = "chromewebstore.google.com";
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      if (!a) return;
      const href = a.getAttribute("href") || "";
      const w = window as unknown as { gtag?: (...args: unknown[]) => void; ym?: (...args: unknown[]) => void };
      const base = {
        link_url: href,
        page_path: location.pathname,
        cta_text: (a.textContent || "").trim().slice(0, 60),
      };
      if (href.includes(STORE)) {
        if (typeof w.gtag === "function") w.gtag("event", "install_extension_click", base);
        if (typeof w.ym === "function") w.ym(METRIKA_ID, "reachGoal", "install_extension_click");
        return;
      }
      const cls = a.className || "";
      if (cls.includes("subscribe-item") || cls.includes("footer-subscribe-item")) {
        const channel = href.includes("t.me") ? "telegram" : href.includes("vk") ? "vk" : "other";
        const params = { ...base, channel };
        if (typeof w.gtag === "function") w.gtag("event", "subscribe_channel_click", params);
        if (typeof w.ym === "function") w.ym(METRIKA_ID, "reachGoal", "subscribe_channel_click");
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return (
    <>
      {/* Google Analytics 4 */}
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
        strategy="afterInteractive"
      />
      <Script id="google-analytics" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          window.gtag = gtag;
          gtag('js', new Date());
          gtag('config', '${GA_ID}', { page_path: window.location.pathname });
        `}
      </Script>

      {/* Yandex.Metrika */}
      <Script id="yandex-metrika" strategy="afterInteractive">
        {`
          (function(m,e,t,r,i,k,a){
              m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
              m[i].l=1*new Date();
              for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
              k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)
          })(window, document,'script','https://mc.yandex.ru/metrika/tag.js?id=${METRIKA_ID}', 'ym');

          ym(${METRIKA_ID}, 'init', {
              ssr: true,
              webvisor: true,
              clickmap: true,
              ecommerce: "dataLayer",
              referrer: document.referrer,
              url: location.href,
              accurateTrackBounce: true,
              trackLinks: true
          });
        `}
      </Script>
      <noscript>
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`https://mc.yandex.ru/watch/${METRIKA_ID}`}
            style={{ position: 'absolute', left: '-9999px' }}
            alt=""
          />
        </div>
      </noscript>
    </>
  );
}
