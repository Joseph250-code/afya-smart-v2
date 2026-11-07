import { Link } from "react-router-dom";
import { Activity, UserRound, Stethoscope, Building2, ShieldCheck, ArrowRight, LockKeyhole } from "lucide-react";

const choices = [
  {
    title: "Patient account",
    description: "Manage appointments, prescriptions, medical records and your healthcare information.",
    detail: "For people receiving care",
    to: "/register/patient",
    icon: UserRound
  },
  {
    title: "Healthcare professional",
    description: "Request access as a doctor, nurse, pharmacist, laboratory technician, receptionist or hospital administrator.",
    detail: "Hospital approval required",
    to: "/register/staff",
    icon: Stethoscope
  },
  {
    title: "Register a hospital",
    description: "Submit your hospital's details for review and onboarding onto the Afya Smart platform.",
    detail: "Institutional application",
    to: "/register/hospital",
    icon: Building2
  }
];

export default function RegistrationChoice() {
  return (
    <main className="account-choice-page">
      <header className="account-choice-header">
        <Link to="/" className="account-choice-brand"><span><Activity size={22}/></span>Afya Smart</Link>
        <p>Already registered? <Link to="/login">Sign in</Link></p>
      </header>
      <section className="account-choice-content">
        <span className="account-choice-eyebrow">GET STARTED WITH AFYA SMART</span>
        <h1>How will you use Afya Smart?</h1>
        <p className="account-choice-intro">Choose the account type that best describes you. Each account receives access appropriate to its role.</p>
        <div className="account-choice-grid">
          {choices.map(({title, description, detail, to, icon: Icon}) => (
            <Link className="account-choice-card" to={to} key={to}>
              <span className="account-choice-icon"><Icon size={25}/></span>
              <span className="account-choice-detail">{detail}</span>
              <h2>{title}</h2>
              <p>{description}</p>
              <span className="account-choice-action">Continue <ArrowRight size={17}/></span>
            </Link>
          ))}
        </div>
        <div className="platform-admin-note">
          <span className="platform-admin-note-icon"><ShieldCheck size={20}/></span>
          <div><strong>Platform administrator?</strong><p>Platform administrator accounts are created or assigned securely by an existing platform owner. Public self-registration is disabled.</p></div>
          <Link to="/login"><LockKeyhole size={16}/> Sign in</Link>
        </div>
      </section>
      <footer className="account-choice-footer">© {new Date().getFullYear()} Afya Smart · Healthcare, connected.</footer>
    </main>
  );
}
