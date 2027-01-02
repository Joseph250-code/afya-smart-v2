import type { ReactNode } from "react";

import { Activity, ShieldCheck, HeartPulse } from "lucide-react";

type AuthLayoutProps = { children: ReactNode; title: string; description?: string; eyebrow?: string; panelTitle?: string; panelDescription?: string };
export default function AuthLayout({
  children,
  title,
  description,
  eyebrow = "AFYA SMART",
  panelTitle = "Healthcare, connected around you.",
  panelDescription = "A secure digital healthcare experience that brings patients and healthcare professionals closer to better care."
}: AuthLayoutProps) {
  return (
    <main className="auth-page">
      <section className="auth-brand-panel">
        <a href="/" className="auth-brand">
          <span className="auth-brand-mark">
            <Activity size={23} />
          </span>
          <span>Afya Smart</span>
        </a>

        <div className="auth-brand-content">
          <div className="auth-edition">01 / ACCESS YOUR WORKSPACE</div>
          <span className="auth-eyebrow">BETTER CARE, CONNECTED</span>
          <h1>{panelTitle}</h1>
          <p>{panelDescription}</p>

          <div className="auth-trust-list">
            <div>
              <ShieldCheck size={19} />
              <span>Privacy-conscious healthcare access</span>
            </div>
            <div>
              <HeartPulse size={19} />
              <span>Care centred around every patient</span>
            </div>
          </div>
        </div>

        <div className="auth-orbit" aria-hidden="true"><Activity size={125} strokeWidth={.7}/></div>
        <p className="auth-panel-footer">
          Your health journey deserves thoughtful care.
        </p>
      </section>

      <section className="auth-form-panel">
        <div className="auth-form-container">
          <a href="/" className="auth-mobile-brand">
            <span className="auth-brand-mark">
              <Activity size={21} />
            </span>
            Afya Smart
          </a>

          <div className="auth-form-heading">
            <span className="auth-eyebrow">{eyebrow}</span>
            <h2>{title}</h2>
            <p>{description}</p>
          </div>

          {children}
        </div>
      </section>
    </main>
  );
}
