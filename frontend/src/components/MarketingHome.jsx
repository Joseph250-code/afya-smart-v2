
import { Link } from "react-router-dom";

const features = [
  {
    number: "01",
    title: "Connected patient care",
    description: "Keep patient information, medical history and appointments connected across hospital departments."
  },
  {
    number: "02",
    title: "Smarter hospital operations",
    description: "Coordinate clinical teams, reception, pharmacy and administration in one workspace."
  },
  {
    number: "03",
    title: "Secure health records",
    description: "Organise medical records and prescriptions with role-based access and hospital-level data separation."
  },
  {
    number: "04",
    title: "Simplified payments",
    description: "Manage invoices, cash payments and M-Pesa transactions through a unified billing experience."
  }
];

export default function MarketingHome() {
  return (
    <main className="marketing-page">
      <header className="public-navbar">
        <Link to="/" className="brand">
          <span className="brand-symbol">A+</span>
          <span>Afya<span className="brand-light">Smart</span></span>
        </Link>

        <nav className="public-nav-links">
          <a href="#features">Features</a>
          <a href="#about">About</a>
          <Link to="/login" className="nav-login">Sign in</Link>
          <Link to="/register" className="button button-primary nav-register">
            Get started
          </Link>
        </nav>
      </header>

      <section className="hero-section">
        <div className="hero-content">
          <div className="eyebrow">
            <span className="status-dot" />
            Connected healthcare management
          </div>

          <h1>
            Better healthcare.
            <span> Better connected.</span>
          </h1>

          <p className="hero-description">
            Afya Smart brings patients, healthcare professionals and hospital
            teams together through one secure digital healthcare platform.
          </p>

          <div className="hero-actions">
            <Link to="/register" className="button button-primary">
              Create an account <span>→</span>
            </Link>
            <Link to="/login" className="button button-secondary">
              Sign in to your account
            </Link>
          </div>

          <div className="hero-trust">
            <span className="trust-mark">✓</span>
            Designed for connected, patient-centred care
          </div>
        </div>

        <div className="hero-visual">
          <div className="visual-glow" />

          <div className="health-card">
            <div className="health-card-top">
              <div>
                <span className="small-label">AFYA SMART</span>
                <h3>Healthcare overview</h3>
              </div>
              <span className="live-indicator">● Live workspace</span>
            </div>

            <div className="health-card-main">
              <div className="health-icon">✚</div>
              <div>
                <strong>Connected care</strong>
                <p>One platform. Multiple care teams.</p>
              </div>
            </div>

            <div className="visual-stat-grid">
              <div className="visual-stat">
                <span className="stat-icon blue">◷</span>
                <strong>Appointments</strong>
                <small>Scheduling and coordination</small>
              </div>
              <div className="visual-stat">
                <span className="stat-icon green">♡</span>
                <strong>Patient records</strong>
                <small>Organised medical information</small>
              </div>
              <div className="visual-stat">
                <span className="stat-icon purple">Rx</span>
                <strong>Prescriptions</strong>
                <small>Connected pharmacy workflows</small>
              </div>
              <div className="visual-stat">
                <span className="stat-icon orange">KSh</span>
                <strong>Billing</strong>
                <small>Payments and invoices</small>
              </div>
            </div>

            <div className="health-card-footer">
              <span className="footer-check">✓</span>
              Built around coordinated healthcare delivery
            </div>
          </div>
        </div>
      </section>

      <section className="features-section" id="features">
        <div className="section-heading">
          <span className="section-eyebrow">THE PLATFORM</span>
          <h2>Everything works better together.</h2>
          <p>
            Bring essential hospital workflows into one connected system.
          </p>
        </div>

        <div className="feature-grid">
          {features.map((feature) => (
            <article className="feature-card" key={feature.number}>
              <span className="feature-number">{feature.number}</span>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="about-section" id="about">
        <div>
          <span className="section-eyebrow">AFYA SMART</span>
          <h2>Technology that supports the people behind healthcare.</h2>
        </div>
        <p>
          From the first appointment to treatment, prescriptions and payment,
          Afya Smart is designed to help healthcare teams work with better
          coordination and give patients a clearer experience.
        </p>
      </section>

      <footer className="public-footer">
        <Link to="/" className="brand">
          <span className="brand-symbol">A+</span>
          <span>Afya<span className="brand-light">Smart</span></span>
        </Link>
        <span>© {new Date().getFullYear()} Afya Smart. Healthcare, connected.</span>
      </footer>
    </main>
  );
}
