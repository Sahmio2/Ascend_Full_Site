"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import "@/styles/ascend-access.css";

interface AccessShellProps {
  children: React.ReactNode;
  title: string;
  description: string;
  crumb?: string;
  hideSideArt?: boolean;
  hideSteps?: boolean;
  accountOverview?: boolean;
}

export default function AccessShell({
  children,
  title,
  description,
  crumb = "ACCOUNT ACCESS",
  hideSideArt = false,
  hideSteps = false,
  accountOverview = false,
}: AccessShellProps) {
  const [theme, setTheme] = useState<"light" | "dark">(accountOverview ? "dark" : "light");

  useEffect(() => {
    try {
      const qTheme = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("theme") : null;
      if (qTheme === "dark" || qTheme === "light") {
        setTheme(qTheme);
        return;
      }
      const saved = localStorage.getItem("ascend_public_theme") || localStorage.getItem("ascend_access_theme");
      if (saved === "dark" || saved === "light") {
        setTheme(saved);
      } else if (accountOverview) {
        setTheme("dark");
      }
    } catch {}
  }, [accountOverview]);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    try {
      localStorage.setItem("ascend_public_theme", next);
    } catch {}
  };

  return (
    <div className={accountOverview ? "ascend-access-scope account-overview-shell" : "ascend-access-scope"} data-theme={theme}>
      <header className="ascend-access-nav">
        <Link className="access-brand" href="/" aria-label="ASCEND home">
          <span className="access-mark">A</span>
          <span>
            <span className="access-brand-name">ASCEND</span>
            <span className="access-brand-sub">BY SAHMI EL</span>
          </span>
        </Link>
        <nav className="access-nav-actions" aria-label="Access navigation">
          {!accountOverview && (
            <Link className="access-navlink" href="/login">
              Client login
            </Link>
          )}
          <button
            type="button"
            className="access-theme-toggle"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
        </nav>
      </header>

      {hideSideArt ? (
        children
      ) : (
        <main className="access-layout access-layout-centered">
          <div
            className="access-side-art access-circle-form"
            aria-label="ASCEND account access"
          >
            <div className="access-circle-form-header">
              <div className="access-crumb">{crumb}</div>
              <h1 className="access-headline">{title}</h1>
              <p className="access-desc">{description}</p>
            </div>

            <div className="access-circle-form-body">
              {children}
            </div>

            {!hideSteps && (
              <div className="access-art-bottom">
                <strong>How ASCEND works</strong>
                <div className="access-art-steps">
                  <div className="access-art-step">
                    <b>01</b>
                    <span>Register</span>
                  </div>
                  <div className="access-art-step">
                    <b>02</b>
                    <span>Get your plan</span>
                  </div>
                  <div className="access-art-step">
                    <b>03</b>
                    <span>Progress</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      )}

      <footer className="access-footer">
        <span>© ASCEND by Sahmi El · Account access</span>
        <div className="access-linkrow">
          {!accountOverview && <Link href="/login">Login</Link>}
          <Link href="/auth/recover">Help accessing account</Link>
          <Link href="/privacy">Privacy notice</Link>
        </div>
      </footer>
    </div>
  );
}
