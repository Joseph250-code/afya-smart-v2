import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUp,
  BrainCircuit,
  Check,
  Heart,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2
} from "lucide-react";

import { aiService } from "../services/aiService";
import "./MentalWellnessPage.css";

const moodOptions = [
  { value: "Good", emoji: "😊", label: "Good" },
  { value: "Okay", emoji: "🙂", label: "Okay" },
  { value: "Low", emoji: "😔", label: "Low" },
  { value: "Anxious", emoji: "😟", label: "Anxious" },
  { value: "Overwhelmed", emoji: "😣", label: "Overwhelmed" }
];

const starterPrompts = [
  "I have a lot on my mind.",
  "I feel lonely lately.",
  "Help me calm down.",
  "I just need someone to listen."
];

const welcomeMessage = {
  id: "welcome",
  role: "assistant",
  content: "Hi. I'm here to listen, without judgement. You don't need to have the perfect words or explain everything at once. What's been on your mind?"
};

export default function MentalWellnessPage({ user }) {
  const [messages, setMessages] = useState([welcomeMessage]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [mood, setMood] = useState("");
  const [moodSaved, setMoodSaved] = useState(false);
  const [serviceAvailable, setServiceAvailable] = useState(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  const firstName = (user?.full_name || user?.name || "").trim().split(/\s+/)[0];

  useEffect(() => {
    let active = true;
    aiService.getAssistantStatus()
      .then((response) => {
        if (active) setServiceAvailable(Boolean(response?.data?.available ?? response?.available));
      })
      .catch(() => {
        if (active) setServiceAvailable(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  const sendMessage = async (value = draft) => {
    const text = value.trim();
    if (!text || sending) return;

    const history = messages
      .filter((item) => item.id !== "welcome")
      .map(({ role, content }) => ({ role, content }));

    const userMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: text
    };

    setMessages((current) => [...current, userMessage]);
    setDraft("");
    setError("");
    setSending(true);

    try {
      const response = await aiService.sendAssistantMessage({
        message: text,
        history
      });
      const data = response?.data || response;
      const reply = data?.reply;
      if (!reply) throw new Error("Afya Mind returned an empty response. Please try again.");

      setMessages((current) => [...current, {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: reply,
        safetyEscalation: Boolean(data?.safety_escalation)
      }]);
    } catch (requestError) {
      setError(requestError.message || "Unable to send your message right now.");
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const clearConversation = () => {
    setMessages([welcomeMessage]);
    setError("");
    setDraft("");
  };

  const saveMood = () => {
    if (!mood) return;
    setMoodSaved(true);
  };

  return (
    <main className="mind-page">
      <section className="mind-heading">
        <div>
          <div className="mind-eyebrow"><Sparkles size={15} /> YOUR MENTAL WELLNESS SPACE</div>
          <h1>{firstName ? `A moment for you, ${firstName}.` : "A moment for you."}</h1>
          <p>You don't have to carry everything on your own. Take a breath. We can start wherever you are.</p>
        </div>
        <div className="mind-heading-icon"><BrainCircuit size={30} /></div>
      </section>

      <div className="mind-layout">
        <section className="mind-chat-card" aria-label="Afya Mind conversation">
          <header className="mind-chat-header">
            <div className="mind-avatar"><BrainCircuit size={21} /></div>
            <div className="mind-chat-title">
              <strong>Afya Mind</strong>
              <span><span className="mind-online-dot" /> Here to listen</span>
            </div>
            <button type="button" className="mind-icon-button" onClick={clearConversation} title="Clear this conversation" aria-label="Clear this conversation">
              <Trash2 size={17} />
            </button>
          </header>

          <div className="mind-chat-notice">
            <ShieldCheck size={16} />
            <span>Your messages are not saved by Afya Smart. They are sent to the configured AI provider to generate replies. Avoid sharing passwords or identifying details.</span>
          </div>

          <div className="mind-messages" aria-live="polite">
            {messages.map((message) => (
              <article key={message.id} className={`mind-message mind-message-${message.role}`}>
                {message.role === "assistant" && <div className="mind-message-avatar"><BrainCircuit size={15} /></div>}
                <div className="mind-message-content">
                  <div className="mind-message-bubble">{message.content}</div>
                  {message.safetyEscalation && <div className="mind-safety-label"><AlertCircle size={14} /> Immediate human support matters</div>}
                </div>
              </article>
            ))}
            {sending && (
              <article className="mind-message mind-message-assistant">
                <div className="mind-message-avatar"><BrainCircuit size={15} /></div>
                <div className="mind-typing" aria-label="Afya Mind is responding"><i /><i /><i /></div>
              </article>
            )}
            <div ref={bottomRef} />
          </div>

          {messages.length === 1 && (
            <div className="mind-starters">
              <span>Not sure where to begin?</span>
              <div>
                {starterPrompts.map((prompt) => (
                  <button key={prompt} type="button" onClick={() => sendMessage(prompt)} disabled={sending}>{prompt}</button>
                ))}
              </div>
            </div>
          )}

          {error && <div className="mind-error" role="alert"><AlertCircle size={16} />{error}</div>}

          <form className="mind-composer" onSubmit={(event) => { event.preventDefault(); sendMessage(); }}>
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="Type what's on your mind..."
              rows={1}
              maxLength={2000}
              aria-label="Your message to Afya Mind"
              disabled={sending}
            />
            <button type="submit" disabled={!draft.trim() || sending} aria-label="Send message">
              {sending ? <RefreshCw size={18} className="mind-spin" /> : <ArrowUp size={19} />}
            </button>
          </form>
          <div className="mind-composer-foot"><span>Enter to send · Shift + Enter for a new line</span><span>{draft.length}/2000</span></div>
        </section>

        <aside className="mind-side-column">
          <section className="mind-side-card mind-mood-card">
            <div className="mind-side-title"><Heart size={18} /><h2>Quick mood check-in</h2></div>
            <p>How are you feeling right now?</p>
            <div className="mind-mood-options">
              {moodOptions.map((option) => (
                <button key={option.value} type="button" className={mood === option.value ? "selected" : ""} onClick={() => { setMood(option.value); setMoodSaved(false); }}>
                  <span>{option.emoji}</span>{option.label}{mood === option.value && <Check size={14} />}
                </button>
              ))}
            </div>
            <button type="button" className="mind-save-mood" onClick={saveMood} disabled={!mood}>
              {moodSaved ? "Check-in noted for this visit" : "Complete check-in"}
            </button>
            <small>This check-in stays on this screen and is not stored in your medical record.</small>
          </section>

          <section className="mind-side-card mind-support-card">
            <div className="mind-side-title"><MessageCircle size={18} /><h2>A gentle reminder</h2></div>
            <p>Taking a break is not giving up. Asking for help is not weakness. You deserve care on the difficult days too.</p>
          </section>

          <section className="mind-help-card">
            <div className="mind-help-icon"><ShieldCheck size={19} /></div>
            <h2>When you need more support</h2>
            <p>Afya Mind is not a therapist or emergency service. If you feel unsafe or might hurt yourself, contact local emergency services or go to the nearest hospital emergency department. Ask someone you trust to stay with you.</p>
            <p>For ongoing distress, consider speaking with a qualified mental-health professional.</p>
          </section>

          {serviceAvailable === false && (
            <div className="mind-config-warning" role="status">
              <AlertCircle size={16} />
              <span>The AI service is not configured or is currently unavailable. The chat will work once the backend AI key is configured.</span>
            </div>
          )}
        </aside>
      </div>
      <div className="mind-footer-note">Afya Mind offers general emotional support, not diagnosis, therapy, or medical treatment.</div>
    </main>
  );
}
