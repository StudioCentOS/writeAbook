'use client';

/**
 * Stampa o salva come PDF il libro formattato usando un iframe nascosto,
 * senza aprire nuove finestre popup (sicuro in iFrame e su iOS/Android).
 */
export function printHtmlDocumentSafely(html: string): boolean {
  if (typeof document === 'undefined') return false;

  const existing = document.getElementById('book-print-frame');
  if (existing) {
    existing.remove();
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'book-print-frame';
  iframe.title = 'Anteprima di stampa del libro';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const frameWin = iframe.contentWindow;
  const frameDoc = iframe.contentDocument || frameWin?.document;
  if (!frameDoc || !frameWin) {
    iframe.remove();
    return false;
  }

  frameDoc.open();
  frameDoc.write(html);
  frameDoc.close();

  const triggerPrint = () => {
    try {
      frameWin.focus();
      frameWin.print();
    } finally {
      window.setTimeout(() => {
        iframe.remove();
      }, 2000);
    }
  };

  window.setTimeout(triggerPrint, 250);
  return true;
}
