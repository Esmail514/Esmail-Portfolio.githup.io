# Esmail Ali | Data Scientist & Software Developer

A bilingual English and Arabic portfolio for data science, data engineering, Flutter apps, web platforms, and IoT projects. Built with Next.js App Router, TypeScript, and Tailwind CSS. The fonts are bundled with the site.

## Local development

Use Node.js 22 or later. The Node version files and CI use Node.js 22.

```bash
npm ci
npm run dev
```

Open [the development site](http://localhost:3000). On Windows, `start_dev.bat` also starts the development server.

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

The production build exports to `out/`. The local preview serves that folder at [127.0.0.1:3000](http://127.0.0.1:3000) by default. To use a different preview port, set `PORT`.

## Portfolio content

Edit `src/lib/data.ts` for projects, skills, experience, and certificates. Use `issuerUrl` for a program or issuer and `credentialUrl` for the certificate holder’s personal verification page.

The contact form uses [FormSubmit](https://formsubmit.co/ajax-documentation). It keeps the entered message if the submission fails, and the tests mock the provider. Live delivery requires a confirmed recipient in FormSubmit.

## Static hosting

- **GitHub Pages** uses the workflow in `.github/workflows/deploy.yml`. It sets `NEXT_PUBLIC_BASE_PATH` from the repository name and builds the static export.
- **Cloudflare Workers or Pages** serves `out/`. The Worker configuration is in `wrangler.jsonc`.

Leave `NEXT_PUBLIC_BASE_PATH` unset for a site hosted at the domain root. For an export hosted under a subpath, set it at build time and use the same value when previewing that export. Set `NEXT_PUBLIC_SITE_URL` to the full deployed homepage URL to generate canonical and social preview URLs.

English is served at `/`; Arabic is served at `/ar/`. Both are static pages with localized metadata, page language, and text direction. Nunito and Tajawal are served locally through Fontsource.

Scroll motion is limited to one-time project and experience entrances (320–380ms, 10–14px travel, a 60ms paired-card stagger on larger screens). `ScrollMotion` uses one IntersectionObserver, skips content already in view, and reveals focused or anchor-linked content immediately. No animation library or scroll event listener is required. Content stays visible without JavaScript, without IntersectionObserver, in print, and with reduced motion enabled. Supporting browsers also show a 2px CSS scroll-driven reading-progress line. Motion guidance: [emilkowalski-motion](https://github.com/nexu-io/open-design/tree/de4359c6ee6b4f36f9585b7d6c146e26ccb7f2bf/skills/emilkowalski-motion).

Project and experience content lives in `src/lib/data.ts`. Certificates and personal Coursera verification links live in `src/lib/certificates.ts`; the original PDFs and optimized certificate scans are in `public/certificates/`. The two LIU IT support copies for the same academic year share one card.

The contact form submits to FormSubmit and forwards messages to `asasesmail514@gmail.com`. It includes the visitor's email as Reply-To, a honeypot, a 15-second timeout, and localized feedback. FormSubmit requires the recipient to activate the form using the confirmation email sent after its first submission. Delivery cannot be confirmed before that activation. No email credentials or API secrets are exposed in the website. The direct email link remains available if submission fails.
