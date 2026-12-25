"use client";

import { useState } from "react";
import Link from "next/link";
import { MONTHLY_PRICE } from "@/features/ascend/price";
import ThemeToggle from "@/features/ascend/shared/ThemeToggle";
import Wordmark from "@/features/ascend/shared/Wordmark";
import "@/styles/ascend-homepage-v2.css";

export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <div id="top" className="ascend-homepage-v2">
      {/* NAV */}
      <header className="site-header" onKeyDown={(event) => event.key === "Escape" && closeMenu()}>
        <Wordmark href="#home" />
        <nav id="site-menu" className={menuOpen ? "nav-items is-open" : "nav-items"} aria-label="Primary">
          <a href="#included" onClick={closeMenu}>What You Get</a>
          <a href="#coach" onClick={closeMenu}>Your Coach</a>
          <a href="#method" onClick={closeMenu}>The Method</a>
          <a href="#how" onClick={closeMenu}>How It Works</a>
          <Link href="/login" className="nav-login">Client Login</Link>
          <Link href="/register" className="nav-cta">Register for Coaching</Link>
        </nav>
        <div className="nav-tools">
          <ThemeToggle />
          <button
            type="button"
            className="menu-button"
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
      </header>

      <main>
        <section id="home" className="intro">
          <div className="intro-frame">
            <p className="intro-tagline">THE PATH TO DIVINITY</p>
            <h1>
              <span className="intro-name">ASCEND</span>{" "}
              <span className="intro-offer">Personalised online coaching for gym beginners.</span>
            </h1>
            <p className="intro-lede">
              A training plan that fits your week, and nutrition built around the Nigerian meals you already eat.
            </p>
            <div className="intro-actions">
              <Link href="/register" className="btn btn-main">Register for coaching</Link>
              <a href="#included" className="btn btn-quiet">See what you get</a>
            </div>
            <p className="intro-price">
              <strong>{MONTHLY_PRICE} a month.</strong> Cancel renewal whenever you like.
            </p>
          </div>
        </section>

        <section id="included" className="offer">
          <div className="offer-inner">
            <div>
              <h2>One plan, built for you.</h2>
              <dl className="offer-list">
                <div>
                  <dt>A private assessment</dt>
                  <dd>Questions about your body, health, training, food and routine. Your answers save as you go.</dd>
                </div>
                <div>
                  <dt>Your training plan</dt>
                  <dd>Made for the days you can train, the equipment you have and your experience.</dd>
                </div>
                <div>
                  <dt>Your nutrition plan</dt>
                  <dd>Nigerian meals and swaps, with portions in grams and your budget in mind.</dd>
                </div>
                <div>
                  <dt>Two reviews a month</dt>
                  <dd>Sahmi looks at how you are getting on, adjusts your plan when it needs it and tells you why.</dd>
                </div>
              </dl>
            </div>
            <div className="price-card">
              <h3>Founding membership</h3>
              <p className="price-amount">
                {MONTHLY_PRICE} <span>a month</span>
              </p>
              <ul>
                <li>Your plan within five business days of finishing the assessment</li>
                <li>Cancel renewal in your account and keep the time you have paid for</li>
                <li>Secure payment through Paystack, only after you register and if a place is open</li>
              </ul>
              <Link href="/register" className="btn btn-gold">Register for coaching</Link>
            </div>
          </div>
        </section>

        <section id="coach" className="coach">
          <h2>Your coach is Sahmi El.</h2>
          <div className="coach-text">
            <p className="coach-lead">
              Sahmi reads your assessment, approves your training and nutrition plan, and decides what to change as you go.
            </p>
            <p>
              The group is deliberately small: one coach and up to 10 clients. AI may help organise information, but it never
              approves your plan.
            </p>
            <p>
              You won&apos;t find made-up transformations or anonymous testimonials here.
            </p>
          </div>
        </section>

        <section id="method" className="method">
          <h2>Three phases. One direction.</h2>
          <p className="method-lede">
            Your plan evolves with the evidence, not with an arbitrary 30-day transformation promise. Each phase builds on what
            came before.
          </p>
          <div className="phases-triptych">
            <article className="phase-card">
              <span className="phase-numeral" aria-hidden="true">I</span>
              <div className="phase-label">PHASE I</div>
              <h3 className="phase-heading">Taming the Flesh</h3>
              <p className="phase-description">
                Build command over inconsistency. Establish the habits, movement quality and self-awareness that make progress repeatable.
              </p>
              <span className="phase-script-watermark" aria-hidden="true">Tame</span>
            </article>

            <article className="phase-card">
              <span className="phase-numeral" aria-hidden="true">II</span>
              <div className="phase-label">PHASE II</div>
              <h3 className="phase-heading">Forging the Form</h3>
              <p className="phase-description">
                Turn disciplined action into visible structure through purposeful training, practical nutrition and measurable progression.
              </p>
              <span className="phase-script-watermark" aria-hidden="true">Forge</span>
            </article>

            <article className="phase-card active">
              <span className="phase-numeral" aria-hidden="true">III</span>
              <div className="phase-label">PHASE III</div>
              <h3 className="phase-heading">Ascension</h3>
              <p className="phase-description">
                Refine the details. Train with precision, manage fatigue intelligently and build the autonomy to sustain what you earn.
              </p>
              <span className="phase-script-watermark" aria-hidden="true">Ascend</span>
            </article>
          </div>
        </section>

        <section id="nutrition" className="food">
          <div className="food-inner">
            <h2>Nigerian food, with real structure.</h2>
            <p>
              Your meal plan works with the food you already eat, what you can buy and what you can spend. Every portion and
              swap is given in grams, and says whether to weigh it raw or cooked.
            </p>
          </div>
        </section>

        <section id="how" className="how">
          <h2>How it works</h2>
          <ol className="steps">
            <li>
              <h3>Register</h3>
              <p>Answer ten short questions. Nothing is charged at this stage.</p>
            </li>
            <li>
              <h3>Join</h3>
              <p>If coaching is safe for you and a place is open, pay {MONTHLY_PRICE} for your first month. If we are full, you can join the waitlist.</p>
            </li>
            <li>
              <h3>Tell Sahmi about you</h3>
              <p>Complete your private assessment. Your plan follows within five business days.</p>
            </li>
            <li>
              <h3>Train, share, adjust</h3>
              <p>Follow your plan and note how it goes. Sahmi reviews your progress twice a month.</p>
            </li>
          </ol>
        </section>

        <section id="register" className="closing">
          <h2>Ready to start?</h2>
          <Link href="/register" className="btn btn-main">Register for coaching</Link>
          <p>
            For ages 16 and over. Ages 16–17 need a guardian&apos;s consent, and some health answers need a check before
            coaching can start.
          </p>
        </section>
      </main>

      <footer className="footer">
        <div>ASCEND by Sahmi El</div>
        <div>Training guidance is not medical care.</div>
        <Link href="/privacy" className="footer-link">Privacy notice</Link>
      </footer>
    </div>
  );
}
