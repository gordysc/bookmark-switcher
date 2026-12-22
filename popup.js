import { button, call, confirmDelete, el, plural, showMessage, strip } from './ui.js';

const list = document.querySelector('#profiles');
const message = document.querySelector('#message');
const stray = document.querySelector('#stray');
const form = document.querySelector('#create');

async function render() {
  const { profiles, strayCount } = await call('getState');
  list.replaceChildren(
    ...profiles.map((profile) => {
      const switchButton = el(
        'button',
        { className: 'switch', type: 'button', disabled: profile.active },
        el('span', { className: 'head' },
          el('span', { className: 'name' }, profile.name),
          el('span', { className: 'quiet' }, profile.active ? 'On your bar now' : plural(profile.count))),
        strip(profile.preview),
      );
      switchButton.addEventListener('click', () => switchTo(profile));
      const row = el('li', { className: profile.active ? 'profile active' : 'profile' }, switchButton);
      if (profiles.length > 1) {
        const icon = document.querySelector('#trash').content.cloneNode(true);
        const trash = button(icon, 'delete', () => confirmDelete(profile, profiles, row, {
          onCancel: () => attempt(render),
          onDelete: () => remove(profile),
        }));
        trash.title = `Delete ${profile.name}`;
        trash.ariaLabel = trash.title;
        row.classList.add('deletable');
        row.append(trash);
      }
      return row;
    }),
  );
  showMessage(stray, strayCount
    ? `${plural(strayCount)} saved only on this device will stay on the bar. Move them to your account in Chrome to switch them too.`
    : '');
}

async function attempt(action) {
  showMessage(message, '');
  try {
    await action();
  } catch (error) {
    showMessage(message, error.message, true);
  }
}

const change = (op, profile) =>
  attempt(async () => {
    for (const button of list.querySelectorAll('button')) button.disabled = true;
    try {
      await call(op, { id: profile.id });
    } finally {
      await render();
    }
  });

const switchTo = (profile) => change('switchTo', profile);
const remove = (profile) => change('remove', profile);

form.addEventListener('submit', (event) => {
  event.preventDefault();
  attempt(async () => {
    await call('create', { name: form.elements.name.value });
    form.reset();
    await render();
  });
});

document.querySelector('#manage').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
  window.close();
});

attempt(render);
