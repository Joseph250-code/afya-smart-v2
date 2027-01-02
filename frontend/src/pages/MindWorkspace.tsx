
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

type Message = { id: string; role: "user" | "assistant"; content: string; createdAt: string; safetyEscalation?: boolean };
type MindUser = { full_name?: string; name?: string };
const createWelcomeMessage = (): Message => ({
  id: "welcome",
  role: "assistant",
  content:
    "Hi. I'm here to listen, without judgement. You don't need to have the perfect words or explain everything at once. What's been on your mind?",
  createdAt: new Date().toISOString()
});

const formatMessageTime = (date: string) => {
  if (!date) return "";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "";

  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit"
  }).format(parsedDate);
};

export default function MentalWellnessPage({ user }: { user?: MindUser }) {
  const [messages, setMessages] = useState<Message[]>([createWelcomeMessage()]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [mood, setMood] = useState("");
  const [moodSaved, setMoodSaved] = useState(false);
  const [serviceAvailable, setServiceAvailable] = useState<boolean | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const sendingRef = useRef(false);
  const requestIdRef = useRef(0);

  const firstName = (user?.full_name || user?.name || "")
    .trim()
    .split(/\s+/)[0];

  useEffect(() => {
    let active = true;

    aiService.getAssistantStatus()
      .then((response) => {
        if (active) {
          setServiceAvailable(
            Boolean(response?.data?.available ?? response?.available)
          );
        }
      })
      .catch(() => {
        if (active) setServiceAvailable(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end"
    });
  }, [messages, sending]);

  const sendMessage = async (value = draft) => {
    const text = value.trim();

    if (!text || sendingRef.current) return;

    const history = messages
      .filter(
        (item) =>
          item.id !== "welcome" &&
          (item.role === "user" || item.role === "assistant") &&
          typeof item.content === "string" &&
          item.content.trim()
      )
      .slice(-10)
      .map(({ role, content }) => ({ role, content }));

    const requestId = ++requestIdRef.current;

    const userMessage: Message = {
      id: `user-${requestId}`,
      role: "user",
      content: text,
      createdAt: new Date().toISOString()
    };

    sendingRef.current = true;
    setSending(true);
    setMessages((current) => [...current, userMessage]);
    setDraft("");
    setError("");

    try {
      const response = await aiService.sendAssistantMessage({
        message: text,
        history
      });

      // Ignore responses belonging to a conversation that was cleared.
      if (requestId !== requestIdRef.current) return;

      const data = response?.data || response;
      const reply = data?.reply;

      if (typeof reply !== "string" || !reply.trim()) {
        throw new Error(
          "Afya Mind returned an empty response. Please try again."
        );
      }

      setMessages((current) => [
        ...current,
        {
          id: `assistant-${requestId}`,
          role: "assistant",
          content: reply.trim(),
          safetyEscalation: Boolean(data?.safety_escalation),
          createdAt: new Date().toISOString()
        }
      ]);

      setServiceAvailable(true);
    } catch (requestError) {
      if (requestId !== requestIdRef.current) return;

      setMessages((current) =>
        current.filter((message) => message.id !== userMessage.id)
      );

      setDraft((current) => current || text);

      setError(
        (requestError instanceof Error ? requestError.message : "") ||
        "Unable to send your message right now. Please try again."
      );
    } finally {
      if (requestId === requestIdRef.current) {
        sendingRef.current = false;
        setSending(false);
        inputRef.current?.focus();
      }
    }
  };

  const clearConversation = () => {
    // Invalidate any response still in progress.
    requestIdRef.current += 1;
    sendingRef.current = false;

    setMessages([createWelcomeMessage()]);
    setSending(false);
    setError("");
    setDraft("");
    inputRef.current?.focus();
  };

  const saveMood = () => {
    if (!mood) return;
    setMoodSaved(true);
  };

  return (
    <main className="mind-page">
      <section className="mind-heading">
        <div>
          <div className="mind-eyebrow">
            <Sparkles size={15} />
            AFYA MIND / WELLBEING
          </div>

          <h1>
            {firstName
              ? `A moment for you, ${firstName}.`
              : "A moment for you."}
          </h1>

          <p>
            A quiet space to reflect, explore your feelings and find support.
          </p>
        </div>

        <div className="mind-heading-icon">
          <BrainCircuit size={30} />
        </div>
      </section>

      <div className="mind-layout">
        <section
          className="mind-chat-card"
          aria-label="Afya Mind conversation"
        >
          <header className="mind-chat-header">
            <div className="mind-avatar">
              <BrainCircuit size={21} />
            </div>

            <div className="mind-chat-title">
              <strong>Afya Mind</strong>
              <span>
                <span className={`mind-online-dot ${serviceAvailable === true ? "" : "mind-offline"}`} />
                {serviceAvailable === false ? "Service unavailable" : serviceAvailable ? "Available" : "Checking availability"}
              </span>
            </div>

            <button
              type="button"
              className="mind-icon-button"
              onClick={clearConversation}
              title="Clear this conversation"
              aria-label="Clear this conversation"
            >
              <Trash2 size={17} />
            </button>
          </header>

          <div className="mind-chat-notice">
            <ShieldCheck size={16} />
            <span>
              Afya Mind is an AI wellbeing companion, not a human
              counsellor. Your messages are sent to Afya Smart's configured
              AI service to generate replies. Avoid sharing passwords or
              identifying details.
            </span>
          </div>

          <div className="mind-messages" role="log" aria-live="polite">
            {messages.map((message) => (
              <article
                key={message.id}
                className={`mind-message mind-message-${message.role}`}
              >
                {message.role === "assistant" && (
                  <div className="mind-message-avatar">
                    <BrainCircuit size={15} />
                  </div>
                )}

                <div className="mind-message-content">
                  <div className="mind-message-bubble">
                    {message.content}
                  </div>

                  <div className="mind-message-meta">
                    {formatMessageTime(message.createdAt)}
                  </div>

                  {message.safetyEscalation && (
                    <div className="mind-safety-label">
                      <AlertCircle size={14} />
                      Immediate human support matters
                    </div>
                  )}
                </div>
              </article>
            ))}

            {sending && (
              <article className="mind-message mind-message-assistant">
                <div className="mind-message-avatar">
                  <BrainCircuit size={15} />
                </div>

                <div
                  className="mind-typing"
                  aria-label="Afya Mind is responding"
                  role="status"
                >
                  <i />
                  <i />
                  <i />
                  <span>Preparing a reply…</span>
                </div>
              </article>
            )}

            <div ref={bottomRef} />
          </div>

          {messages.length === 1 && (
            <div className="mind-starters">
              <span>Not sure where to begin?</span>

              <div>
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    disabled={sending}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="mind-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <form
            className="mind-composer"
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage();
            }}
          >
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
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

            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label="Send message"
            >
              {sending ? (
                <RefreshCw size={18} className="mind-spin" />
              ) : (
                <ArrowUp size={19} />
              )}
            </button>
          </form>

          <div className="mind-composer-foot">
            <span>Enter to send · Shift + Enter for a new line</span>
            <span>{draft.length}/2000</span>
          </div>
        </section>

        <aside className="mind-side-column">
          <section className="mind-side-card mind-mood-card">
            <div className="mind-side-title">
              <Heart size={18} />
              <h2>Quick mood check-in</h2>
            </div>

            <p>How are you feeling right now?</p>

            <div className="mind-mood-options">
              {moodOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={mood === option.value ? "selected" : ""}
                  onClick={() => {
                    setMood(option.value);
                    setMoodSaved(false);
                  }}
                  aria-pressed={mood === option.value}
                >
                  <span>{option.emoji}</span>
                  {option.label}
                  {mood === option.value && <Check size={14} />}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="mind-save-mood"
              onClick={saveMood}
              disabled={!mood}
            >
              {moodSaved
                ? "Check-in noted for this visit"
                : "Complete check-in"}
            </button>

            <small>
              This check-in stays on this screen and is not stored in your
              medical record.
            </small>
          </section>

          <section className="mind-side-card mind-support-card">
            <div className="mind-side-title">
              <MessageCircle size={18} />
              <h2>A gentle reminder</h2>
            </div>

            <p>
              Taking a break is not giving up. Asking for help is not
              weakness. You deserve care on the difficult days too.
            </p>
          </section>

          <section className="mind-help-card">
            <div className="mind-help-icon">
              <ShieldCheck size={19} />
            </div>

            <h2>When you need more support</h2>

            <p>
              Afya Mind is not a therapist or emergency service. If you feel
              unsafe or might hurt yourself, contact local emergency
              services or go to the nearest hospital emergency department.
              Ask someone you trust to stay with you.
            </p>

            <p>
              For ongoing distress, consider speaking with a qualified
              mental-health professional.
            </p>
          </section>

          {serviceAvailable === false && (
            <div className="mind-config-warning" role="status">
              <AlertCircle size={16} />
              <span>
                The AI service is not connected or is temporarily
                unavailable. Please try again later.
              </span>
            </div>
          )}
        </aside>
      </div>

      <div className="mind-footer-note">
        Afya Mind offers general emotional support, not diagnosis, therapy,
        or medical treatment.
      </div>
    </main>
  );
}
