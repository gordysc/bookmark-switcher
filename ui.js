export async function call(op, args) {
  const { value, error } = await chrome.runtime.sendMessage({ op, args });
  if (error) throw new Error(error);
  return value;
}

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export const plural = (n, noun = 'bookmark') => `${n.toLocaleString()} ${noun}${n === 1 ? '' : 's'}`;

function favicon(pageUrl) {
  const src = new URL(chrome.runtime.getURL('/_favicon/'));
  src.searchParams.set('pageUrl', pageUrl);
  src.searchParams.set('size', '32');
  return el('img', { src: src.href, alt: '', width: 16, height: 16 });
}

// A miniature of the bookmark row, drawn the way Chrome draws it.
export function strip(items) {
  const row = el('span', { className: 'strip' });
  if (!items.length) {
    row.classList.add('empty');
    row.append('No bookmarks yet');
  }
  for (const { title, url } of items) {
    const icon = url ? favicon(url) : el('span', { className: 'folder' });
    row.append(el('span', { className: 'chip' }, icon, title));
  }
  return row;
}

export function button(label, className, onClick) {
  const node = el('button', { type: 'button', className }, label);
  node.addEventListener('click', onClick);
  return node;
}

// Replaces a profile's row with a delete confirmation.
export function confirmDelete(profile, profiles, row, { onDelete, onCancel }) {
  const next = profiles.find((p) => p !== profile);
  const question = `Delete ${profile.name} and its ${plural(profile.count)}? This can’t be undone.`
    + (profile.active ? ` ${next.name} will go on your bar.` : '');
  const cancel = button('Cancel', 'button', onCancel);
  row.replaceChildren(el('div', { className: 'confirm' },
    el('span', {}, question), button('Delete', 'button primary', onDelete), cancel));
  cancel.focus();
}

export function showMessage(node, text, isError = false) {
  node.textContent = text;
  node.classList.toggle('error', isError);
  node.hidden = !text;
}
