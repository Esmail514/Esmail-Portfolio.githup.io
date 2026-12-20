"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { sendContactMessage } from "@/lib/contact.mjs";
import { trackEvent } from "@/lib/analytics";

export default function ContactForm({ email, locale }: { email: string; locale: "en" | "ar" }) {
  const ar = locale === "ar";
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(null);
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
      setFeedback({ type: "error", message: ar ? "أدخل اسمك ورسالة لا تقل عن 10 أحرف." : "Enter your name and a message of at least 10 characters." });
      return;
    }

    const controller = new AbortController();
    activeRequest.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);

    setSending(true);
    setFeedback(null);
    // Fire-and-forget voluntary contact archive to the self-hosted server (zero latency impact).
    if (!data._honey) {
      const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/+$/, "");
      void fetch(`${basePath}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: data.name, email: data.email, message: data.message, locale, page_url: window.location.href }),
        credentials: "same-origin",
        keepalive: true,
      }).catch(() => {});
    }
    try {
      await sendContactMessage(data, { signal: controller.signal, recipient: email, pageUrl: window.location.href });
      trackEvent("contact_result", { target: "success" });
      form.reset();
      setFeedback({ type: "success", message: ar ? "شكرًا لتواصلك! تم إرسال رسالتك." : "Thanks for reaching out. Your message was sent." });
    } catch (error) {
      if (timedOut || !controller.signal.aborted) {
        trackEvent("contact_result", { target: timedOut ? "timeout" : "error" });
        const needsActivation = error instanceof Error && "code" in error && error.code === "ACTIVATION_REQUIRED";
        const message = needsActivation
          ? (ar ? "النموذج بانتظار التفعيل. يمكنك مراسلتي مباشرة عبر البريد أدناه." : "This form is awaiting activation. Please email me directly using the link below.")
          : timedOut
            ? (ar ? "استغرق الاتصال وقتًا أطول من المتوقع. حاول مجددًا أو راسلني مباشرة عبر البريد." : "The request timed out. Try again or email me directly.")
            : (ar ? "تعذّر إرسال الرسالة. حاول مجددًا أو راسلني مباشرة عبر البريد." : "The message couldn’t be sent. Try again or email me directly.");
        setFeedback({ type: "error", message });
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
      <p className={feedback ? `form-message form-${feedback.type}` : "form-message"} role="status">{feedback?.message}</p>
      <p className="form-direct"><a href={`mailto:${email}`}>{ar ? "أو راسلني مباشرة عبر البريد الإلكتروني" : "Or email me directly"} <span aria-hidden="true">↗</span></a></p>
    </form>
  );
}
