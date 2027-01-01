"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { sendContactMessage } from "@/lib/contact.mjs";
import { trackEvent } from "@/lib/analytics";

type FeedbackKey = "validation" | "success" | "activation" | "timeout" | "error";

const FEEDBACK_MESSAGES: Record<FeedbackKey, Record<"en" | "ar", string>> = {
  validation: {
    en: "Enter your name and a message of at least 10 characters.",
    ar: "أدخل اسمك ورسالة لا تقل عن 10 أحرف.",
  },
  success: {
    en: "Thanks for reaching out. Your message was sent.",
    ar: "شكرًا لتواصلك! تم إرسال رسالتك.",
  },
  activation: {
    en: "This form is awaiting activation. Please email me directly using the link below.",
    ar: "النموذج بانتظار التفعيل. يمكنك مراسلتي مباشرة عبر البريد أدناه.",
  },
  timeout: {
    en: "The request timed out. Try again or email me directly.",
    ar: "استغرق الاتصال وقتًا أطول من المتوقع. حاول مجددًا أو راسلني مباشرة عبر البريد.",
  },
  error: {
    en: "The message couldn’t be sent. Try again or email me directly.",
    ar: "تعذّر إرسال الرسالة. حاول مجددًا أو راسلني مباشرة عبر البريد.",
  },
};

export default function ContactForm({ email, locale }: { email: string; locale: "en" | "ar" }) {
  const ar = locale === "ar";
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; key: FeedbackKey } | null>(null);
  const [sending, setSending] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => () => activeRequest.current?.abort(), []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeRequest.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const value = (key: string) => String(fields.get(key) ?? "").trim();
    const data = { name: value("name"), email: value("email"), message: value("message"), _honey: value("_honey") };
    if (data.name.length < 2 || data.message.length < 10) {
      setFeedback({ type: "error", key: "validation" });
      return;
    }

    const controller = new AbortController();
    activeRequest.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);

    const pageUrl = `${window.location.origin}${window.location.pathname}`;
    setSending(true);
    setFeedback(null);
    // Fire-and-forget voluntary contact archive to the self-hosted server (zero latency impact).
    if (!data._honey) {
      const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/+$/, "");
      void fetch(`${basePath}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: data.name, email: data.email, message: data.message, locale, page_url: pageUrl }),
        credentials: "same-origin",
        keepalive: true,
      }).catch(() => {});
    }
    try {
      await sendContactMessage(data, { signal: controller.signal, recipient: email, pageUrl });
      trackEvent("contact_result", { target: "success" });
      form.reset();
      setFeedback({ type: "success", key: "success" });
    } catch (error) {
      if (timedOut || !controller.signal.aborted) {
        trackEvent("contact_result", { target: timedOut ? "timeout" : "error" });
        const needsActivation = error instanceof Error && "code" in error && error.code === "ACTIVATION_REQUIRED";
        const key: FeedbackKey = needsActivation ? "activation" : timedOut ? "timeout" : "error";
        setFeedback({ type: "error", key });
      }
    } finally {
      window.clearTimeout(timeout);
      activeRequest.current = null;
      if (timedOut || !controller.signal.aborted) setSending(false);
    }
  }

  return (
    <form className="contact-form" action={`https://formsubmit.co/${email}`} method="post" onSubmit={handleSubmit}>
      <input type="hidden" name="_captcha" value="false" />
      <input type="hidden" name="_subject" value="Portfolio contact · Esmail Ali" />
      <input type="hidden" name="_template" value="table" />
      <input type="text" name="_honey" hidden tabIndex={-1} autoComplete="off" />
      <fieldset aria-busy={sending}>
        <legend>{ar ? "أرسل لي رسالة" : "Send a message"}</legend>
        <div className="form-fields">
          <label>{ar ? "الاسم" : "Name"}<input name="name" autoComplete="name" dir="auto" minLength={2} maxLength={100} required readOnly={sending} /></label>
          <label>{ar ? "البريد الإلكتروني" : "Email"}<input name="email" type="email" autoComplete="email" dir="ltr" maxLength={254} required readOnly={sending} /></label>
          <label>{ar ? "الرسالة" : "Message"}<textarea name="message" dir="auto" rows={4} minLength={10} maxLength={5000} required readOnly={sending} /></label>
        </div>
        <div className="form-actions">
          <button className="button button-primary" type="submit" aria-disabled={sending}>{sending ? (ar ? "جارٍ الإرسال…" : "Sending…") : (ar ? "إرسال الرسالة" : "Send message")} <span aria-hidden="true">↗</span></button>
        </div>
      </fieldset>
      <p className={feedback ? `form-message form-${feedback.type}` : "form-message"} role="status">{feedback ? FEEDBACK_MESSAGES[feedback.key][locale] : ""}</p>
      <p className="form-direct"><a href={`mailto:${email}`}>{ar ? "أو راسلني مباشرة عبر البريد الإلكتروني" : "Or email me directly"} <span aria-hidden="true">↗</span></a></p>
    </form>
  );
}
