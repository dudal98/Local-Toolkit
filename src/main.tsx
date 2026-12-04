import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyDocumentLang, englishDict, getLang, onLangChange, ready, type Lang } from './i18n';
import { startDomTranslation } from './i18n/dom';
import './index.css';

/** Ao trocar de idioma o site inteiro é redesenhado (key nova), então todo texto passa pelo `t` de novo. */
function Root() {
  const [lang, setLangState] = useState(getLang);
  useEffect(() => onLangChange(setLangState), []);
  return <App key={lang} />;
}

applyDocumentLang();

// Em inglês, as telas das ferramentas são traduzidas na própria página (veja i18n/dom.ts).
let stopDom: (() => void) | null = null;
function syncDomTranslation(lang: Lang) {
  stopDom?.();
  stopDom = lang === 'en' ? startDomTranslation(englishDict()) : null;
}
onLangChange(syncDomTranslation);

// Em inglês, espera o dicionário chegar antes de desenhar (evita piscar o português).
void ready().then(() => {
  syncDomTranslation(getLang());
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  );
});

// Modo offline: registra o service worker só no site publicado (no `npm run dev` não existe sw.js).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // sem service worker o site continua funcionando online
    });
  });
}
