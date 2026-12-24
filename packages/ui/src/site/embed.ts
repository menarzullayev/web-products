/** Builds the iframe code from the chosen theme and accent. */
export function embedForm(form: HTMLFormElement) {
  const update = () => {
    const data = new FormData(form);
    const url = new URL(form.dataset.src!);
    if (data.get('theme')) url.searchParams.set('_theme', String(data.get('theme')));
    if (data.get('accent') !== '0') url.searchParams.set('_accent', String(data.get('accent')));
    const title = form.dataset.title!.replace(/"/g, '&quot;');
    const code = `<iframe src="${url.href.replace(/&/g, '&amp;')}" title="${title}" width="100%" height="560" style="border:0;max-width:640px" loading="lazy"></iframe>`;
    form.querySelector('textarea')!.value = code;
    form.querySelector<HTMLElement>('[data-copy]')!.dataset.copy = code;
  };
  form.addEventListener('change', update);
  update();
}
