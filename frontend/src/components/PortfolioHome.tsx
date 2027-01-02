import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardList,
  CreditCard,
  FlaskConical,
  HeartPulse,
  LayoutDashboard,
  Menu,
  Pill,
  ShieldCheck,
  Stethoscope,
  Users,
  X
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import "./MarketingHome.css";
import "./PortfolioHome.css";

type Feature = {
  title: string;
  description: string;
  icon: LucideIcon;
};

type Plan = {
  name: string;
  price: number;
  description: string;
  features: string[];
  featured?: boolean;
};

type Preview = {
  name: string;
  icon: LucideIcon;
  description: string;
  items: string[];
};

const features: Feature[] = [
  {
    title: "Patient management",
    description:
      "Organise patient registration, profiles and medical information.",
    icon: Users
  },
  {
    title: "Appointments",
    description:
      "Coordinate bookings and consultations across your facility.",
    icon: CalendarDays
  },
  {
    title: "Clinical records",
    description:
      "Manage consultations, medical records and prescriptions.",
    icon: ClipboardList
  },
  {
    title: "Laboratory",
    description:
      "Connect test requests, laboratory work and results.",
    icon: FlaskConical
  },
  {
    title: "Pharmacy",
    description:
      "Manage medicine inventory, prescriptions and dispensing.",
    icon: Pill
  },
  {
    title: "Billing and payments",
    description:
      "Organise invoices, payment records and M-Pesa workflows.",
    icon: CreditCard
  }
];

const plans: Plan[] = [
  {
    name: "Clinic",
    price: 5000,
    description: "For small clinics and outpatient facilities.",
    features: [
      "Patient registration",
      "Appointments",
      "Medical records",
      "Basic billing",
      "Up to 5 staff accounts"
    ]
  },
  {
    name: "Professional",
    price: 10000,
    description: "For growing medical centres.",
    featured: true,
    features: [
      "Everything in Clinic",
      "Laboratory workflows",
      "Pharmacy management",
      "Prescriptions",
      "M-Pesa payment workflows",
      "Reports",
      "Up to 20 staff accounts"
    ]
  },
  {
    name: "Hospital",
    price: 20000,
    description: "For larger facilities with multiple departments.",
    features: [
      "Everything in Professional",
      "Department management",
      "Expanded staff administration",
      "Hospital reporting",
      "Up to 60 staff accounts",
      "Priority support"
    ]
  }
];

const previews: Preview[] = [
  {
    name: "Overview",
    icon: LayoutDashboard,
    description: "Facility operations at a glance",
    items: [
      "Patient activity",
      "Appointments",
      "Department workflows",
      "Reports"
    ]
  },
  {
    name: "Patients",
    icon: Users,
    description: "Patient registration and records",
    items: [
      "Patient profiles",
      "Registration",
      "Medical history",
      "Appointments"
    ]
  },
  {
    name: "Laboratory",
    icon: FlaskConical,
    description: "Test requests and results",
    items: [
      "Test requests",
      "Pending tests",
      "Recorded results",
      "Clinical review"
    ]
  },
  {
    name: "Billing",
    icon: CreditCard,
    description: "Invoices and payment workflows",
    items: [
      "Invoices",
      "Payment records",
      "M-Pesa",
      "Billing reports"
    ]
  }
];

const accessLinks: Feature[] = [
  {
    title: "Hospital registration",
    description: "Apply to register your healthcare facility.",
    icon: Building2
  },
  {
    title: "Staff registration",
    description: "Register as a healthcare professional.",
    icon: Stethoscope
  },
  {
    title: "Patient registration",
    description: "Create your patient account.",
    icon: HeartPulse
  }
];

const accessPaths = [
  "/register/hospital",
  "/register/staff",
  "/register/patient"
];

const navLinks = [
  { label: "Platform", href: "#platform" },
  { label: "Features", href: "#features" },
  { label: "Pricing", href: "#pricing" },
  { label: "Registration", href: "#registration" }
];

function Brand() {
  return (
    <Link to="/" className="as-brand" aria-label="Afya Smart home">
      <span className="as-brand-mark">
        <Activity size={25} strokeWidth={2.5} />
      </span>
      <span>Afya<span className="as-brand-accent">Smart</span></span>
    </Link>
  );
}

function ProductPreview() {
  const [active, setActive] = useState<number>(0);
  const preview = previews[active];
  const PreviewIcon = preview.icon;

  return (
    <div className="as-preview">
      <div className="as-preview-top">
        <div className="as-window-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <span>Afya Smart workspace</span>
        <ShieldCheck size={17} />
      </div>

      <div className="as-preview-body">
        <div className="as-preview-tabs" aria-label="Product preview">
          {previews.map((item, index) => {
            const Icon = item.icon;

            return (
              <button
                key={item.name}
                type="button"
                className={active === index ? "as-tab active" : "as-tab"}
                aria-pressed={active === index}
                onClick={() => setActive(index)}
              >
                <Icon size={17} />
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>

        <div className="as-preview-content" aria-live="polite">
          <span className="as-kicker">WORKSPACE PREVIEW</span>

          <div className="as-preview-title">
            <span className="as-icon-box">
              <PreviewIcon size={23} />
            </span>
            <div>
              <h3>{preview.name}</h3>
              <p>{preview.description}</p>
            </div>
          </div>

          <div className="as-preview-items">
            {preview.items.map((item, index) => (
              <div className="as-preview-item" key={item}>
                <span className="as-item-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <strong>{item}</strong>
                <ChevronRight size={16} />
              </div>
            ))}
          </div>

          <div className="as-preview-hint">
            <span className="as-dot" />
            Select a department to explore
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PortfolioHome() {
  const [menuOpen, setMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }

    window.addEventListener("keydown", closeOnEscape);

    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  return (
    <main className="as-site">
      <header className="as-header">
        <div className="as-container as-nav">
          <Brand />

          <nav className="as-desktop-nav" aria-label="Main navigation">
            {navLinks.map((link) => (
              <a key={link.href} href={link.href}>{link.label}</a>
            ))}
          </nav>

          <div className="as-nav-actions">
            <Link to="/login" className="as-sign-in">Sign in</Link>
            <Link
              to="/register/hospital"
              className="as-btn as-btn-primary as-desktop-cta"
            >
              Register facility
            </Link>

            <button
              type="button"
              className="as-menu-button"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="as-mobile-nav"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav
            id="as-mobile-nav"
            className="as-mobile-nav"
            aria-label="Mobile navigation"
          >
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </a>
            ))}

            <Link
              to="/register/hospital"
              className="as-btn as-btn-primary"
              onClick={() => setMenuOpen(false)}
            >
              Register facility
            </Link>
          </nav>
        )}
      </header>

      <section id="platform" className="as-hero">
        <div className="as-container as-hero-grid">
          <div className="as-hero-copy">
            <div className="as-eyebrow">
              <span className="as-dot" />
              THE HEALTHCARE WORKSPACE
            </div>

            <h1>
              A better way to
              <span> deliver care.</span>
            </h1>

            <p className="as-hero-description">
              Manage patients, appointments, laboratory requests,
              pharmacy and billing from one healthcare workspace.
              Built for clinics, medical centres and hospitals.
            </p>

            <div className="as-actions">
              <Link
                to="/register/hospital"
                className="as-btn as-btn-primary"
              >
                Register your facility
                <ArrowRight size={18} />
              </Link>

              <a href="#pricing" className="as-btn as-btn-secondary">
                Explore pricing
              </a>
            </div>

            <div className="as-hero-note">
              <Check size={17} />
              One platform for clinical and administrative teams
            </div>
          </div>

          <div className="as-hero-visual"><div className="as-visual-label"><Activity size={19}/> AFYA SMART / 01</div><ProductPreview /><div className="as-visual-caption"><span>Clinical care</span><span>01 — 04</span></div></div>
        </div>
      </section>

      <div className="as-care-strip"><div className="as-container"><span>01 / PATIENT CARE</span><span>02 / CLINICAL WORKFLOWS</span><span>03 / FACILITY OPERATIONS</span></div></div>
      <section id="features" className="as-section">
        <div className="as-container">
          <div className="as-section-heading">
            <span className="as-kicker">PLATFORM FEATURES</span>
            <h2>Everything your facility needs to coordinate care.</h2>
            <p>
              Connect departments through a shared digital workspace.
            </p>
          </div>

          <div className="as-feature-grid">
            {features.map((feature, index) => {
              const Icon = feature.icon;

              return (
                <article className="as-feature-card" key={feature.title}>
                  <span className="as-icon-box">
                    <Icon size={23} />
                  </span>
                  <span className="as-feature-index">0{index + 1} /</span><h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section id="pricing" className="as-section as-pricing">
        <div className="as-container">
          <div className="as-section-heading">
            <span className="as-kicker">SUBSCRIPTION PACKAGES</span>
            <h2>Plans for your facility.</h2>
            <p>
              Monthly packages for healthcare facilities. Payment instructions and activation are confirmed with the platform administrator.
            </p>
          </div>

          <div className="as-pricing-grid">
            {plans.map((plan) => (
              <article
                key={plan.name}
                className={`as-plan${plan.featured ? " as-plan-featured" : ""}`}
              >
                <div className="as-plan-label">
                  {plan.featured ? "Featured package" : "Monthly package"}
                </div>

                <h3>{plan.name}</h3>
                <p className="as-plan-description">{plan.description}</p>

                <div className="as-price">
                  <strong>KES {plan.price.toLocaleString("en-KE")}</strong>
                  <span>/ month</span>
                </div>

                <Link
                  to="/register/hospital"
                  className={`as-btn ${
                    plan.featured ? "as-btn-primary" : "as-btn-secondary"
                  }`}
                >
                  Register facility
                  <ArrowRight size={16} />
                </Link>

                <ul className="as-plan-features">
                  {plan.features.map((item) => (
                    <li key={item}>
                      <Check size={17} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          <div className="as-enterprise">
            <span className="as-icon-box">
              <Building2 size={23} />
            </span>
            <div>
              <h3>Enterprise and multi-facility</h3>
              <p>
                Custom deployment, integrations and support requirements.
              </p>
            </div>
            <Link
              to="/register/hospital"
              className="as-btn as-btn-secondary"
            >
              Register facility
            </Link>
          </div>

          <p className="as-pricing-note">
            Setup, training and custom integrations may be quoted separately.
            Staff limits and feature access are proposed and are not automatically enforced.
          </p>
        </div>
      </section>

      <section id="registration" className="as-section">
        <div className="as-container">
          <div className="as-section-heading">
            <span className="as-kicker">GET STARTED</span>
            <h2>Choose your registration.</h2>
          </div>

          <div className="as-access-grid">
            {accessLinks.map((item, index) => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.title}
                  to={accessPaths[index]}
                  className="as-access-card"
                >
                  <span className="as-icon-box">
                    <Icon size={22} />
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  <span className="as-access-arrow">
                    Continue <ArrowRight size={16} />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="as-footer">
        <div className="as-container as-footer-inner">
          <div>
            <Brand />
            <p>Healthcare management platform</p>
          </div>

          <div className="as-footer-links">
            <a href="#features">Features</a>
            <a href="#pricing">Pricing</a>
            <Link to="/login">Sign in</Link>
            <Link to="/register">Registration</Link>
          </div>

          <small>© {new Date().getFullYear()} Afya Smart.</small>
        </div>
      </footer>
    </main>
  );
}
