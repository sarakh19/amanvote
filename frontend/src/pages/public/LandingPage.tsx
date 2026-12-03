import { useI18n } from '../../i18n/I18nContext';
import { useState, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { Brand } from '../../components/common/UI';
import { AmanVoteLogo } from '../../components/AmanVoteLogo';
import { LanguageSwitch } from '../../components/LanguageSwitch';
import './LandingPage.css';

export function LandingPage() {
  const { t, dir, lang } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const scrollToSection = (event: MouseEvent<HTMLAnchorElement>) => {
    const target = document.getElementById(event.currentTarget.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    setMenuOpen(false);
    target.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
    window.history.replaceState(null, '', event.currentTarget.hash);
  };
  return (
    <div className="av-landing" dir={dir} lang={lang} id="home">
      <header className="av-header">
        <div className="av-container av-header-inner">
          <Brand />
          <button
            className="av-menu-toggle"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="av-navigation"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? t('closeMenu') : t('menu')}
          </button>
          <nav
            id="av-navigation"
            className={menuOpen ? 'av-navigation is-open' : 'av-navigation'}
            aria-label={t('publicNavigation')}
          >
            <a className="av-active" href="#home" onClick={scrollToSection}>
              {t('home')}
            </a>
            <a href="#how" onClick={scrollToSection}>
              {t('howItWorks')}
            </a>
            <a href="#privacy" onClick={scrollToSection}>
              {t('privacy')}
            </a>
          </nav>
          <div className="av-header-actions">
            <LanguageSwitch />
            <Link className="av-button av-header-login" to="/login">
              {t('login')}
            </Link>
          </div>
        </div>
      </header>
      <main>
        <section className="av-hero" aria-labelledby="av-title">
          <div className="av-container av-hero-inner">
            <div className="av-hero-copy">
              <p className="av-eyebrow">{t('secureOnlineVotingPlatform')}</p>
              <h1 id="av-title">
                {t('yourVoteIsATrust')}
                <br />
                <span>{t('yourPrivacyIsARight')}</span>
              </h1>
              <p className="av-subtitle">{t('yourOrganizationSElectionsFromAnywhereWith')}</p>
              <div className="av-actions">
                <Link className="av-button" to="/login">
                  {t('login')}
                </Link>
                <a className="av-button av-outline" href="#how" onClick={scrollToSection}>
                  {t('howItWorks2')}
                </a>
              </div>
            </div>
            <div className="av-hero-art">
              <HeroIllustration />
            </div>
          </div>
        </section>
        <section className="av-section av-how" id="how" aria-labelledby="av-how-title">
          <div className="av-container">
            <h2 id="av-how-title">{t('howItWorks2')}</h2>
            <p className="av-section-subtitle">{t('fourSimpleSteps')}</p>
            <ol className="av-steps">
              <li>
                <AccountIllustration />
                <h3>{t('step1ReceiveYourAccount')}</h3>
              </li>
              <li>
                <OtpIllustration />
                <h3>{t('stepOtp')}</h3>
              </li>
              <li>
                <VoteIllustration />
                <h3>{t('step3ChooseAndVote')}</h3>
              </li>
              <li>
                <ResultsIllustration />
                <h3>{t('step4ResultsAfterClosing')}</h3>
              </li>
            </ol>
          </div>
        </section>
        <section className="av-section av-audience" aria-labelledby="av-audience-title">
          <div className="av-container">
            <h2 id="av-audience-title">{t('whoIsItFor')}</h2>
            <div className="av-cards">
              <article className="av-card">
                <CompanyIllustration />
                <h3>{t('companies')}</h3>
                <p>{t('paid')}</p>
              </article>
              <article className="av-card av-card-gold">
                <CommunityIllustration />
                <h3>{t('communitiesAndFamilies')}</h3>
                <p>{t('free')}</p>
              </article>
              <article className="av-card">
                <AssociationIllustration />
                <h3>{t('associationsAndUnions')}</h3>
                <p>{t('free')}</p>
              </article>
            </div>
          </div>
        </section>
        <section className="av-section av-privacy" id="privacy" aria-labelledby="av-privacy-title">
          <div className="av-container av-privacy-inner">
            <div className="av-shield">
              <PrivacyIllustration />
            </div>
            <div className="av-privacy-copy">
              <h2 id="av-privacy-title">{t('yourPrivacyComesFirst')}</h2>
              <ul className="av-features">
                <li>{t('yourVoteIsSeparateFromYourIdentity')}</li>
                <li>{t('encryptedPasswords')}</li>
                <li>{t('privacyOtp')}</li>
                <li>{t('resultsOnlyAfterClosing')}</li>
              </ul>
            </div>
          </div>
        </section>
        <section className="av-section av-contact" aria-labelledby="av-contact-title">
          <div className="av-container av-contact-inner">
            <div>
              <h2 id="av-contact-title">{t('wantToOrganizeElectionsForYourOrganization')}</h2>
              <p>
                {t('contactUs')} <bdi lang="en">info@amanvote.app</bdi>
              </p>
            </div>
            <a className="av-button av-gold" href="mailto:info@amanvote.app">
              {t('contactUs2')}
            </a>
          </div>
        </section>
      </main>
      <footer className="av-footer">
        <div className="av-container av-footer-grid">
          <div className="av-footer-brand">
            <AmanVoteLogo size="md" variant="light" />
            <h3>{t('yourVoteIsATrustYourPrivacy')}</h3>
            <p>{t('yourOrganizationSElectionsFromAnywhereWith')}</p>
          </div>
          <nav aria-label={t('mainNavigation')}>
            <h3>{t('howItWorks2')}</h3>
            <a href="#how" onClick={scrollToSection}>
              {t('fourSimpleSteps')}
            </a>
            <a href="#privacy" onClick={scrollToSection}>
              {t('yourPrivacyIsARight')}
            </a>
            <Link to="/login">{t('login')}</Link>
          </nav>
          <div className="av-footer-contact">
            <h3>{t('contactUs2')}</h3>
            <a href="mailto:info@amanvote.app" dir="ltr">
              info@amanvote.app
            </a>
            <LanguageSwitch light label={t('footerLanguage')} />
          </div>
        </div>
        <div className="av-container av-footer-inner">
          <span dir="ltr" lang="en">
            <AmanVoteLogo size="sm" variant="light" /> © 2026
          </span>
          <span>{t('secureOnlineVotingPlatform')}</span>
        </div>
      </footer>
    </div>
  );
}

function HeroIllustration() {
  const { t } = useI18n();
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 300 230">
      <ellipse cx="150" cy="185" rx="120" ry="34" fill="#EDE6FC" />
      <ellipse cx="150" cy="178" rx="98" ry="27" fill="#fff" stroke="#C3B1F5" />
      <g className="av-ring">
        <ellipse
          cx="150"
          cy="176"
          rx="108"
          ry="30"
          fill="none"
          stroke="#C3B1F5"
          strokeDasharray="4 6"
        />
      </g>
      <ellipse cx="150" cy="172" rx="62" ry="16" fill="#6A3FD1" opacity=".18" />
      <polygon points="150,60 200,85 150,110 100,85" fill="#fff" stroke="#8A64E0" />
      <polygon points="100,85 150,110 150,165 100,140" fill="#EDE6FC" stroke="#8A64E0" />
      <polygon points="150,110 200,85 200,140 150,165" fill="#C3B1F5" stroke="#8A64E0" />
      <polygon points="136,82 150,75 164,82 150,89" fill="#2B1B4F" />
      <g transform="translate(112 118) skewY(26.5)">
        <rect width="30" height="18" rx="3" fill="#E9B949" />
        <text
          x="15"
          y="13"
          textAnchor="middle"
          fontSize="9"
          fontWeight="700"
          fill="#2B1B4F"
          direction="ltr"
          fontFamily="Inter, sans-serif"
          letterSpacing=".5"
        >
          {t('ballotLabel')}
        </text>
      </g>
      <g className="av-paper">
        <rect
          x="141"
          y="28"
          width="18"
          height="24"
          rx="2"
          fill="#fff"
          stroke="#6A3FD1"
          strokeWidth="1.5"
        />
        <path
          d="M145 40l3 3 6-6"
          stroke="#6A3FD1"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <g className="f1">
        <circle cx="232" cy="62" r="15" fill="#E9B949" />
        <path
          d="M225 62l5 5 9-10"
          stroke="#2B1B4F"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <g className="f2">
        <rect x="44" y="52" width="40" height="30" rx="6" fill="#fff" stroke="#C3B1F5" />
        <rect x="51" y="70" width="6" height="7" fill="#C3B1F5" />
        <rect x="60" y="64" width="6" height="13" fill="#8A64E0" />
        <rect x="69" y="59" width="6" height="18" fill="#E9B949" />
      </g>
      <g className="f3">
        <circle cx="248" cy="128" r="13" fill="#6A3FD1" />
        <rect x="242" y="126" width="12" height="9" rx="2" fill="#fff" />
        <path d="M244 126v-3a4 4 0 0 1 8 0v3" stroke="#fff" strokeWidth="2" fill="none" />
      </g>
      <circle className="f2" cx="60" cy="130" r="5" fill="#8A64E0" />
      <circle className="f1" cx="270" cy="98" r="4" fill="#C3B1F5" />
    </svg>
  );
}

function AccountIllustration() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 80 70">
      <polygon points="40,20 70,35 40,50 10,35" fill="#EDE6FC" stroke="#C3B1F5" />
      <polygon points="10,35 40,50 40,58 10,43" fill="#C3B1F5" />
      <polygon points="40,50 70,35 70,43 40,58" fill="#8A64E0" />
      <g className="f1">
        <rect
          x="31"
          y="6"
          width="18"
          height="30"
          rx="3"
          fill="#fff"
          stroke="#6A3FD1"
          strokeWidth="1.5"
        />
        <rect x="35" y="13" width="10" height="5" rx="1" fill="#E9B949" />
      </g>
    </svg>
  );
}

function OtpIllustration() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 80 70">
      <polygon points="40,20 70,35 40,50 10,35" fill="#EDE6FC" stroke="#C3B1F5" />
      <polygon points="10,35 40,50 40,58 10,43" fill="#C3B1F5" />
      <polygon points="40,50 70,35 70,43 40,58" fill="#8A64E0" />
      <g className="f2">
        <rect x="28" y="16" width="24" height="18" rx="3" fill="#6A3FD1" />
        <path d="M33 16v-5a7 7 0 0 1 14 0v5" stroke="#6A3FD1" strokeWidth="3" fill="none" />
        <circle cx="40" cy="25" r="3" fill="#E9B949" />
      </g>
    </svg>
  );
}

function VoteIllustration() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 80 70">
      <polygon points="40,20 70,35 40,50 10,35" fill="#EDE6FC" stroke="#C3B1F5" />
      <polygon points="10,35 40,50 40,58 10,43" fill="#C3B1F5" />
      <polygon points="40,50 70,35 70,43 40,58" fill="#8A64E0" />
      <g className="f3">
        <rect
          x="27"
          y="8"
          width="26"
          height="26"
          rx="4"
          fill="#fff"
          stroke="#E9B949"
          strokeWidth="2"
        />
        <circle cx="40" cy="17" r="5" fill="#C3B1F5" />
        <circle cx="51" cy="10" r="6" fill="#E9B949" />
        <path d="M48 10l2 2 4-4" stroke="#2B1B4F" strokeWidth="1.8" fill="none" />
      </g>
    </svg>
  );
}

function ResultsIllustration() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 80 70">
      <polygon points="40,20 70,35 40,50 10,35" fill="#EDE6FC" stroke="#C3B1F5" />
      <polygon points="10,35 40,50 40,58 10,43" fill="#C3B1F5" />
      <polygon points="40,50 70,35 70,43 40,58" fill="#8A64E0" />
      <g className="f1">
        <rect x="26" y="20" width="7" height="14" fill="#C3B1F5" />
        <rect x="36" y="12" width="7" height="22" fill="#6A3FD1" />
        <rect x="46" y="6" width="7" height="28" fill="#E9B949" />
      </g>
    </svg>
  );
}

function CompanyIllustration() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 80 80">
      <polygon points="40,10 62,21 40,32 18,21" fill="#fff" stroke="#8A64E0" />
      <polygon points="18,21 40,32 40,72 18,61" fill="#EDE6FC" stroke="#8A64E0" />
      <polygon points="40,32 62,21 62,61 40,72" fill="#6A3FD1" />
      <g fill="#E9B949">
        <rect x="46" y="32" width="4" height="5" />
        <rect x="53" y="29" width="4" height="5" />
        <rect x="46" y="44" width="4" height="5" />
        <rect x="53" y="41" width="4" height="5" />
      </g>
    </svg>
  );
}

function CommunityIllustration() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 80 80">
      <polygon points="40,22 62,33 40,44 18,33" fill="#E9B949" />
      <polygon points="18,33 40,44 40,68 18,57" fill="#EDE6FC" stroke="#8A64E0" />
      <polygon points="40,44 62,33 62,57 40,68" fill="#8A64E0" />
      <polygon points="18,33 40,14 40,22" fill="#F0CF7A" />
      <rect
        x="26"
        y="50"
        width="6"
        height="10"
        fill="#6A3FD1"
        transform="skewY(26.5) translate(0 -14)"
      />
    </svg>
  );
}

function AssociationIllustration() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 80 80">
      <polygon points="40,18 66,31 40,44 14,31" fill="#fff" stroke="#8A64E0" />
      <polygon points="14,31 40,44 40,66 14,53" fill="#EDE6FC" stroke="#8A64E0" />
      <polygon points="40,44 66,31 66,53 40,66" fill="#C3B1F5" stroke="#8A64E0" />
      <g fill="#6A3FD1">
        <rect x="45" y="44" width="3" height="14" />
        <rect x="52" y="40" width="3" height="14" />
        <rect x="59" y="37" width="3" height="14" />
      </g>
      <polygon points="40,8 66,21 40,18 14,21" fill="#6A3FD1" />
    </svg>
  );
}

function PrivacyIllustration() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 120 130" className="f1">
      <ellipse cx="60" cy="118" rx="44" ry="9" fill="#6A3FD1" opacity=".5" />
      <path
        d="M60 8l42 16v34c0 28-18 48-42 58C36 106 18 86 18 58V24z"
        fill="#6A3FD1"
        stroke="#8A64E0"
        strokeWidth="2"
      />
      <g
        fill="none"
        stroke="#E9B949"
        strokeWidth="3.5"
        strokeLinecap="round"
        transform="translate(30 32) scale(.6)"
      >
        <path d="M47 52a3 3 0 0 1 6 0v10c0 4-1 7-3 10" />
        <path d="M41 54a9 9 0 0 1 18 0v8c0 6-2 11-5 15" />
        <path d="M35 56a15 15 0 0 1 30 0v5c0 8-2 15-6 21" />
        <path d="M29 58a21 21 0 0 1 42 0v3c0 9-2 17-5 24" />
        <path d="M18 44a33 33 0 0 1 64 0" />
        <path d="M25 27a37 37 0 0 1 50 0" />
      </g>
    </svg>
  );
}
