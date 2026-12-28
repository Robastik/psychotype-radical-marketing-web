import Link from "next/link";
import Image from "next/image";
import { menuServices } from "@/app/services/registry";
import { subscribeItems } from "@/app/components/SubscribeBalloon";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-content">
        <div className="footer-top">
          <div className="footer-brand">
            <span className="technical-data footer-logo">eyeCARD</span>
            <span className="footer-tagline">ИИ-аналитика карточек товаров для продавцов маркетплейсов.</span>
            <div className="footer-subscribe technical-data" aria-label="Мы в мессенджерах">
              {subscribeItems.map((item) => (
                <a key={item.icon} href={item.href} className="footer-subscribe-item">
                  <Image
                    src={item.icon === "telegram" ? "/icons/telegram.png" : "/icons/vk.png"}
                    alt=""
                    width={16}
                    height={16}
                    className="subscribe-icon"
                  />
                  <span>{item.label}</span>
                </a>
              ))}
            </div>
          </div>
          <nav className="technical-data footer-nav" aria-label="Дополнительная навигация">
            <div className="footer-nav-group">
              <span className="footer-nav-title">Создание карточек</span>
              <div className="footer-nav-links">
                {menuServices.map((service) => (
                  <Link key={service.path} href={service.path} className="footer-link">
                    {service.title}
                  </Link>
                ))}
              </div>
            </div>
            <div className="footer-nav-group">
              <span className="footer-nav-title">О нас</span>
              <div className="footer-nav-links">
                <Link href="/terms" className="footer-link">Пользовательское соглашение</Link>
                <Link href="/privacy" className="footer-link">Политика конфиденциальности</Link>
                <Link href="/consent" className="footer-link">Согласие на обработку персональных данных</Link>
              </div>
            </div>
          </nav>
        </div>
        <div className="footer-bottom">
          <div className="footer-copyright">
            <span className="technical-data">© {new Date().getFullYear()} eyeCARD</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
