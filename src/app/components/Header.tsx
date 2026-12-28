"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { menuServices, childServices } from "@/app/services/registry";

export default function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isServicesOpen, setIsServicesOpen] = useState(false);

  const toggleMenu = () => {
    setIsMenuOpen(!isMenuOpen);
  };

  return (
    <header className="header">
      <div className="container header-content">
        <Link href="https://eyecard.ru" target="_blank" rel="noopener noreferrer" className="logo-section">
          <Image src="/logo.png" alt="eyeCARD Logo" height={32} width={32} priority className="logo-image" />
          <span className="technical-data logo-text">
            eyeCARD
          </span>
        </Link>

        {/* Desktop Navigation */}
        <nav className="technical-data nav-menu desktop-nav">
          <div
            className="nav-dropdown"
            onMouseEnter={() => setIsServicesOpen(true)}
            onMouseLeave={() => setIsServicesOpen(false)}
          >
            <button
              type="button"
              className="nav-dropdown-trigger"
              aria-expanded={isServicesOpen}
              aria-haspopup="true"
              onClick={() => setIsServicesOpen(!isServicesOpen)}
            >
              Создание карточек
              <span className={`nav-dropdown-caret ${isServicesOpen ? "open" : ""}`} aria-hidden="true">▾</span>
            </button>
            {isServicesOpen && (
              <div className="nav-dropdown-panel" role="menu">
                {menuServices.map((service) => {
                  const children = childServices[service.path];
                  const item = (
                    <Link
                      href={service.path}
                      role="menuitem"
                      className={`nav-dropdown-item${children ? " has-children" : ""}`}
                      onClick={() => setIsServicesOpen(false)}
                    >
                      <span className="nav-dropdown-item-title">{service.label}</span>
                      <span className="nav-dropdown-item-desc">{service.title}</span>
                    </Link>
                  );
                  if (!children) return <React.Fragment key={service.path}>{item}</React.Fragment>;
                  return (
                    <div key={service.path} className="nav-dropdown-branch">
                      {item}
                      <div className="nav-submenu" role="menu">
                        {children.map((child) => (
                          <Link
                            key={child.path}
                            href={child.path}
                            role="menuitem"
                            className="nav-dropdown-item"
                            onClick={() => setIsServicesOpen(false)}
                          >
                            <span className="nav-dropdown-item-title">{child.label}</span>
                            <span className="nav-dropdown-item-desc">{child.title}</span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <Link href="/guide">Методический справочник</Link>
        </nav>

        {/* Hamburger Button - Mobile Only */}
        <button
          className="hamburger-btn"
          onClick={toggleMenu}
          aria-label="Открыть меню"
          aria-expanded={isMenuOpen}
        >
          <span className={`hamburger-line ${isMenuOpen ? 'active' : ''}`}></span>
          <span className={`hamburger-line ${isMenuOpen ? 'active' : ''}`}></span>
          <span className={`hamburger-line ${isMenuOpen ? 'active' : ''}`}></span>
        </button>
      </div>

      {/* Mobile Menu Overlay */}
      <div className={`mobile-menu-overlay ${isMenuOpen ? 'open' : ''}`} onClick={toggleMenu}></div>

      {/* Mobile Navigation Menu */}
      <div className={`mobile-nav-container ${isMenuOpen ? 'open' : ''}`}>
        <nav className="technical-data mobile-nav-menu">
          <span className="mobile-nav-group">Создание карточек</span>
          {menuServices.map((service) => (
            <React.Fragment key={service.path}>
              <Link href={service.path} onClick={() => setIsMenuOpen(false)}>
                {service.label}
              </Link>
              {(childServices[service.path] ?? []).map((child) => (
                <Link key={child.path} href={child.path} className="mobile-nav-sub" onClick={() => setIsMenuOpen(false)}>
                  ↳ {child.label}
                </Link>
              ))}
            </React.Fragment>
          ))}
          <Link href="/guide" onClick={() => setIsMenuOpen(false)}>Методический справочник</Link>
        </nav>
      </div>
    </header>
  );
}
