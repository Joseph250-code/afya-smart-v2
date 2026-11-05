
import { useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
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
import {
  BrowserRouter,
  Link,
  Route,
  Routes,
  useLocation
} from "react-router-dom";
import { AuthProvider } from "./context/AuthContext.jsx";
import Login from "./pages/Login.jsx";
import PatientRegistration from "./pages/PatientRegistration.jsx";
import StaffRegistration from "./pages/StaffRegistration.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import DashboardRedirect from "./dashboards/DashboardRedirect.jsx";
import RoleDashboard from "./dashboards/RoleDashboard.jsx";
import RoleRoute from "./components/RoleRoute.jsx";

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
    <Link className="brand" to="/" aria-label="Afya Smart home">
      <span className="brand-symbol">
        <Activity size={23} strokeWidth={2.3} />
      </span>
      <span>Afya Smart</span>
    </Link>
  );
}

function HomePage({ theme, language, toggleTheme, toggleLanguage }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const t = content[language];

  useEffect(() => {
    const closeMenu = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    window.addEventListener("keydown", closeMenu);

    return () => window.removeEventListener("keydown", closeMenu);
  }, []);

  const closeMenu = () => setMenuOpen(false);

  const sectionLinks = ["#home", "#services", "#about", "#contact"];

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="container navigation">
          <Brand />

          <nav className="desktop-navigation" aria-label="Main navigation">
            {t.navigation.map((item, index) => (
              <a key={item} href={sectionLinks[index]}>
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

            <Link to="/login" className="button button-primary header-signin">
              {t.signIn}
              <ArrowUpRight size={16} />
            </Link>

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
                href={sectionLinks[index]}
                onClick={closeMenu}
              >
                {item}
                <ChevronRight size={16} />
              </a>
            ))}

            <Link to="/login" onClick={closeMenu}>
              {t.signIn}
              <ArrowUpRight size={16} />
            </Link>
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

              <p className="hero-description">{t.description}</p>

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
                      : "Huduma za afya zilizounganishwa."}
                  </span>

                  <p>{t.brandDescription}</p>
                </div>

                <div className="health-card-bottom">
                  <span className="status-dot" />
                  {language === "en"
                    ? "Designed around people"
                    : "Imeundwa kwa kuzingatia watu"}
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

                <Link to="/privacy-policy" className="text-link">
                  {t.privacyLink}
                  <ArrowRight size={17} />
                </Link>
              </div>

              <div className="trust-symbol">
                <ShieldCheck size={54} strokeWidth={1.4} />
                <span>PRIVACY FIRST</span>
              </div>
            </div>
          </div>
        </section>

        <section className="closing-section" id="contact">
          <div className="container closing-content">
            <div>
              <span className="closing-label">AFYA SMART</span>
              <h2>{t.closingTitle}</h2>
              <p>{t.closingDescription}</p>
            </div>

            <Link to="/register" className="button button-light">
              {t.closingButton}
              <ArrowRight size={17} />
            </Link>
          </div>
        </section>
      </main>

      <footer className="site-footer">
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

function PrivacyPolicy() {
  return (
    <main className="not-found-page">
      <div className="not-found-content">
        <span className="eyebrow">AFYA SMART</span>
        <h1>Privacy and data protection</h1>
        <p>
          Afya Smart is being developed with a focus on protecting personal
          health information, controlling access to medical records and
          maintaining accountability for healthcare data.
        </p>
        <p>
          Detailed privacy policies, data retention rules and consent
          procedures will be published before the platform handles real
          patient information.
        </p>
        <Link to="/" className="button button-primary">
          Return home
          <ArrowRight size={17} />
        </Link>
      </div>
    </main>
  );
}

function NotFound() {
  return (
    <main className="not-found-page">
      <div className="not-found-content">
        <span className="eyebrow">404 ERROR</span>
        <h1>Page not found</h1>
        <p>The page you are looking for does not exist or may have moved.</p>
        <Link to="/" className="button button-primary">
          Return home
          <ArrowRight size={17} />
        </Link>
      </div>
    </main>
  );
}

function AppContent() {
  const [theme, setTheme] = useState(getInitialTheme);
  const [language, setLanguage] = useState(getInitialLanguage);
  const location = useLocation();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;

    try {
      localStorage.setItem("afya-theme", theme);
    } catch {
      return;
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;

    try {
      localStorage.setItem("afya-language", language);
    } catch {
      return;
    }
  }, [language]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [location.pathname]);

  const toggleTheme = () => {
    setTheme((current) => current === "light" ? "dark" : "light");
  };

  const toggleLanguage = () => {
    setLanguage((current) => current === "en" ? "sw" : "en");
  };

  return (
    <Routes>
      <Route
        path="/"
        element={
          <HomePage
            theme={theme}
            language={language}
            toggleTheme={toggleTheme}
            toggleLanguage={toggleLanguage}
          />
        }
      />

      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<PatientRegistration />} />
      <Route path="/register/staff" element={<StaffRegistration />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/privacy-policy" element={<PrivacyPolicy />} />

      <Route path="/dashboard" element={<DashboardRedirect />} />

      <Route
        path="/dashboard/:role"
        element={
          <RoleRoute>
            <RoleDashboard />
          </RoleRoute>
        }
      />

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppContent />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
