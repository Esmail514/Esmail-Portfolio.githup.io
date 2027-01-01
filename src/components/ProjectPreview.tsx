"use client";

import { useRef, useState, type ReactNode, type KeyboardEvent } from "react";

export default function ProjectPreview({
  id,
  title,
  previewImage,
  children,
  locale,
}: {
  id: string;
  title: string;
  previewImage?: ReactNode;
  children: ReactNode;
  locale: "en" | "ar";
}) {
  const ar = locale === "ar";
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [opened, setOpened] = useState(false);

  function keepFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const controls = event.currentTarget.querySelectorAll<HTMLElement>("button, a[href]");
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="button button-outline button-small"
        data-analytics-event="project_open"
        data-analytics-target={id}
        aria-label={`${ar ? "تفاصيل" : "Details"}: ${title}`}
        aria-haspopup="dialog"
        onClick={() => {
          setOpened(true);
          dialog.current?.showModal();
        }}
      >
        {ar ? "التفاصيل" : "Details"} <span aria-hidden="true">+</span>
      </button>
      <dialog
        ref={dialog}
        className="project-dialog"
        aria-labelledby={`preview-${id}`}
        onClose={() => trigger.current?.focus({ preventScroll: true })}
        onKeyDown={keepFocus}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="dialog-inner">
          <header>
            <p className="dialog-title" id={`preview-${id}`}>{title}</p>
            <button type="button" className="dialog-close" aria-label={ar ? "إغلاق تفاصيل المشروع" : "Close project details"} onClick={() => dialog.current?.close()} autoFocus>×</button>
          </header>
          {opened ? previewImage : null}
          {children}
        </div>
      </dialog>
    </>
  );
}
