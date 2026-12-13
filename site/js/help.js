// The Collection: the "How to play" button every game has.
//
// The page puts an empty <button class="btn help-btn"> next to its back link and
// passes its explanation to startShell({ help: { title, html } }). This draws the
// icon (a circled question mark) and opens the explanation in a sheet.

export const HELP_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <circle cx="12" cy="12" r="9.5" />
  <path d="M9.4 9.3a2.7 2.7 0 1 1 3.9 2.4c-.8.4-1.3 1-1.3 1.9v.6" />
  <circle cx="12" cy="17.2" r="0.6" class="dot" />
</svg>`;

/** Wire the page's help button to a sheet explaining the game. Returns { open }. */
export function setupHelp({ title, html }) {
  const button = document.querySelector('.help-btn');
  const sheet = document.createElement('dialog');
  sheet.className = 'sheet help-sheet';
  sheet.setAttribute('aria-label', title);
  sheet.innerHTML = `<h2>${title}</h2>
    <div class="help-body">${html}</div>
    <div class="sheet-actions"><button type="button" class="btn btn-primary" data-close>Compris</button></div>`;
  document.body.append(sheet);
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet || e.target.closest('[data-close]')) sheet.close();
  });
  const open = () => sheet.showModal();
  if (button) {
    if (!button.innerHTML.trim()) button.innerHTML = HELP_ICON;
    button.setAttribute('aria-label', 'Comment jouer');
    button.addEventListener('click', open);
  }
  return { open };
}
