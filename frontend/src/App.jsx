

import { useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  Globe2,
  HeartPulse,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  Users,
  X
} from "lucide-react";

const content = {
  en: {
    navigation: ["Home", "Services", "About", "Contact"],
    signIn: "Sign in",
    register: "Create account",
    eyebrow: "HEALTHCARE, THOUGHTFULLY CONNECTED",
    heading: "A healthier journey starts with better connections.",
    description:
      "A connected healthcare experience that brings patients, hospitals and healthcare professionals together. Access services, manage your care and stay informed.",
    primary: "Explore Afya Smart",
    secondary: "Discover our approach",
    trust: "Healthcare designed around people",
    sectionLabel: "WHAT WE BRING TOGETHER",
    sectionTitle: "Your healthcare experience, in one place.",
    sectionDescription:
      "From your first appointment to ongoing care, Afya Smart brings essential healthcare services into a more connected experience.",
    services: [
      {
        title: "Personal health records",
        description:
          "Access your health information, medical history and authorised healthcare records through your account.",
        icon: HeartPulse
      },
      {
        title: "Appointment management",
        description:
          "Find healthcare services, manage appointments and stay informed about your visits.",
        icon: CalendarDays
      },
      {
        title: "Connected professionals",
        description:
          "Support coordinated care between patients and authorised healthcare professionals.",
        icon: Users
      }
    ],
    privacyLabel: "PRIVACY AND TRUST",
    privacyTitle: "Your health information deserves thoughtful protection.",
    privacyDescription:
      "Healthcare information is personal. Afya Smart is being built around secure access, responsible information handling and clear accountability.",
    privacyLink: "Learn about our approach",
    closingTitle: "Healthcare should feel more connected.",
    closingDescription:
      "A shared platform for patients, healthcare professionals and hospitals.",
    closingButton: "Get started",
    footer: "Connected healthcare. Better organised.",
    language: "Language",
    appearance: "Appearance",
    light: "Light mode",
    dark: "Dark mode",
    mobileMenu: "Open navigation",
    brandDescription: "A connected healthcare platform."
  },

  sw: {
    navigation: ["Nyumbani", "Huduma", "Kuhusu", "Mawasiliano"],
    signIn: "Ingia",
    register: "Fungua akaunti",
    eyebrow: "HUDUMA ZA AFYA ZILIZOUNGANISHWA KWA UBORA",
    heading: "Safari bora ya afya huanza kwa kuunganisha huduma.",
    description:
      "Mfumo wa huduma za afya unaowaunganisha wagonjwa, hospitali na wataalamu wa afya. Pata huduma, simamia matibabu yako na upate taarifa muhimu.",
    primary: "Gundua Afya Smart",
    secondary: "Jifunze zaidi",
    trust: "Huduma za afya zinazozingatia watu",
    sectionLabel: "HUDUMA ZETU",
    sectionTitle: "Huduma zako za afya, sehemu moja.",
    sectionDescription:
      "Kuanzia miadi yako ya kwanza hadi huduma endelevu, Afya Smart inaunganisha huduma muhimu za afya.",
    services: [
      {
        title: "Rekodi binafsi za afya",
        description:
          "Pata taarifa zako za afya, historia ya matibabu na rekodi zilizoidhinishwa kupitia akaunti yako.",
        icon: HeartPulse
      },
      {
        title: "Usimamizi wa miadi",
        description:
          "Tafuta huduma za afya, simamia miadi na upate taarifa kuhusu ziara zako.",
        icon: CalendarDays
      },
      {
        title: "Wataalamu wa afya waliounganishwa",
        description:
          "Kuwezesha ushirikiano kati ya wagonjwa na wataalamu wa afya walioidhinishwa.",
        icon: Users
      }
    ],
    privacyLabel: "FARAGHA NA UAMINIFU",
    privacyTitle: "Taarifa zako za afya zinastahili kulindwa.",
    privacyDescription:
      "Taarifa za afya ni za kibinafsi. Afya Smart inajengwa kwa kuzingatia usalama, matumizi sahihi ya taarifa na uwajibikaji.",
    privacyLink: "Jifunze kuhusu faragha",
    closingTitle: "Huduma za afya zinapaswa kuunganishwa vizuri.",
    closingDescription:
      "Mfumo mmoja kwa wagonjwa, wataalamu wa afya na hospitali.",
    closingButton: "Anza sasa",
    footer: "Huduma za afya zilizounganishwa.",
    language: "Lugha",
    appearance: "Muonekano",
    light: "Muonekano wa mwanga",
    dark: "Muonekano wa giza",
    mobileMenu: "Fungua menyu",
    brandDescription: "Mfumo wa huduma za afya zilizounganishwa."
  }
};

function getInitialTheme() {
  try {
    const saved = localStorage.getItem("afya-theme");

    if (saved === "light" || saved === "dark") {
      return saved;
    }

    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

function getInitialLanguage() {
  try {
    return localStorage.getItem("afya-language") === "sw" ? "sw" : "en";
  } catch {
    return "en";
  }
}

function Brand() {
  return (
    <a className="brand" href="#home" aria-label="Afya Smart home">
      <span className="brand-symbol">
        <Activity size={23} strokeWidth={2.3} />
      </span>
      <span>Afya Smart</span>
    </a>
  );
}

function App() {
  const [theme, setTheme] = useState(getInitialTheme);
  const [language, setLanguage] = useState(getInitialLanguage);
  const [menuOpen, setMenuOpen] = useState(false);

  const t = content[language];

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;

    try {
      localStorage.setItem("afya-theme", theme);
    } catch {
      // The application still works if browser storage is unavailable.
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;

    try {
      localStorage.setItem("afya-language", language);
    } catch {
      // Language remains available for the current session.
    }
  }, [language]);

  useEffect(() => {
    const closeMenu = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    window.addEventListener("keydown", closeMenu);

    return () => window.removeEventListener("keydown", closeMenu);
  }, []);

  const toggleTheme = () => {
    setTheme((current) => current === "light" ? "dark" : "light");
  };

  const toggleLanguage = () => {
    setLanguage((current) => current === "en" ? "sw" : "en");
  };

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="container navigation">

          <Brand />

          <nav className="desktop-navigation" aria-label="Main navigation">
            {t.navigation.map((item, index) => (
              <a
                key={item}
                href={["#home", "#services", "#about", "#contact"][index]}
              >
                {item}
              </a>
            ))}
          </nav>

          <div className="header-actions">

            <button
              className="utility-button language-button"
              onClick={toggleLanguage}
              aria-label={t.language}
              title={t.language}
            >
              <Globe2 size={17} />
              <span>{language.toUpperCase()}</span>
            </button>

            <button
              className="utility-button theme-button"
              onClick={toggleTheme}
              aria-label={theme === "light" ? t.dark : t.light}
              title={theme === "light" ? t.dark : t.light}
            >
              {theme === "light" ? <Moon size={19} /> : <Sun size={19} />}
            </button>

            <a href="/login" className="button button-primary header-signin">
              {t.signIn}
              <ArrowUpRight size={16} />
            </a>

            <button
              className="utility-button mobile-menu-button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={t.mobileMenu}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>

          </div>

        </div>

        {menuOpen && (
          <nav className="mobile-navigation" aria-label="Mobile navigation">
            {t.navigation.map((item, index) => (
              <a
                key={item}
                href={["#home", "#services", "#about", "#contact"][index]}
                onClick={closeMenu}
              >
                {item}
                <ChevronRight size={16} />
              </a>
            ))}

            <a href="/login" onClick={closeMenu}>
              {t.signIn}
              <ArrowUpRight size={16} />
            </a>
          </nav>
        )}

      </header>

      <main>

        <section className="hero-section" id="home">
          <div className="hero-decoration hero-decoration-one" />
          <div className="hero-decoration hero-decoration-two" />

          <div className="container hero-grid">

            <div className="hero-copy">

              <div className="eyebrow">
                <span className="eyebrow-indicator" />
                {t.eyebrow}
              </div>

              <h1>{t.heading}</h1>

              <p className="hero-description">
                {t.description}
              </p>

              <div className="hero-buttons">
                <a href="#services" className="button button-primary">
                  {t.primary}
                  <ArrowRight size={17} />
                </a>

                <a href="#about" className="button button-secondary">
                  {t.secondary}
                  <ArrowUpRight size={16} />
                </a>
              </div>

              <div className="hero-assurance">
                <ShieldCheck size={18} />
                <span>{t.trust}</span>
              </div>

            </div>

            <div className="hero-artwork">

              <div className="artwork-orbit artwork-orbit-one" />
              <div className="artwork-orbit artwork-orbit-two" />

              <div className="health-card">

                <div className="health-card-top">
                  <span className="health-card-label">AFYA SMART</span>
                  <Activity size={19} />
                </div>

                <div className="health-card-icon">
                  <HeartPulse size={30} />
                </div>

                <div className="health-card-copy">
                  <span>
                    {language === "en"
                      ? "Healthcare, connected."
                      : "Huduma za afya zilizounganishwa."
                    }
                  </span>

                  <p>{t.brandDescription}</p>
                </div>

                <div className="health-card-bottom">
                  <span className="status-dot" />
                  {language === "en"
                    ? "Designed around people"
                    : "Imeundwa kwa kuzingatia watu"
                  }
                </div>

              </div>

              <div className="floating-detail">
                <ShieldCheck size={21} />
                <span>
                  {language === "en" ? "Care and trust" : "Huduma na uaminifu"}
                </span>
              </div>

            </div>

          </div>

          <div className="container hero-bottom">
            <span>01 / 03</span>
            <span>{t.trust}</span>
            <span>AFYA SMART V2</span>
          </div>

        </section>

        <section className="services-section" id="services">
          <div className="container">

            <div className="section-intro">

              <div>
                <div className="eyebrow">
                  <span className="eyebrow-indicator" />
                  {t.sectionLabel}
                </div>

                <h2>{t.sectionTitle}</h2>
              </div>

              <p>{t.sectionDescription}</p>

            </div>

            <div className="service-grid">

              {t.services.map((service, index) => {
                const Icon = service.icon;

                return (
                  <article className="service-card" key={service.title}>

                    <div className="service-card-top">
                      <span className="service-number">
                        0{index + 1}
                      </span>

                      <div className="service-icon">
                        <Icon size={24} strokeWidth={1.8} />
                      </div>
                    </div>

                    <h3>{service.title}</h3>

                    <p>{service.description}</p>

                    <div className="service-card-footer">
                      <span>AFYA SMART</span>
                      <ArrowUpRight size={17} />
                    </div>

                  </article>
                );
              })}

            </div>

          </div>
        </section>

        <section className="trust-section" id="about">
          <div className="container">

            <div className="trust-panel">

              <div className="trust-copy">

                <div className="eyebrow">
                  <span className="eyebrow-indicator" />
                  {t.privacyLabel}
                </div>

                <h2>{t.privacyTitle}</h2>

                <p>{t.privacyDescription}</p>

                <a href="/privacy-policy" className="text-link">
                  {t.privacyLink}
                  <ArrowRight size={17} />
                </a>

              </div>

              <div className="trust-symbol">
                <ShieldCheck size={54} strokeWidth={1.4} />
                <span>PRIVACY FIRST</span>
              </div>

            </div>

          </div>
        </section>

        <section className="closing-section">
          <div className="container closing-content">

            <div>
              <span className="closing-label">AFYA SMART</span>
              <h2>{t.closingTitle}</h2>
              <p>{t.closingDescription}</p>
            </div>

            <a href="/register" className="button button-light">
              {t.closingButton}
              <ArrowRight size={17} />
            </a>

          </div>
        </section>

      </main>

      <footer className="site-footer" id="contact">
        <div className="container footer-content">

          <div className="footer-brand">
            <Brand />
            <p>{t.footer}</p>
          </div>

          <div className="footer-meta">
            <span>© {new Date().getFullYear()} Afya Smart</span>
            <span>Kenya</span>
          </div>

        </div>
      </footer>

    </div>
  );
}

export default App;
