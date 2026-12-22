import { parseBookmarkFile, writeBookmarkFile } from './bookmark-file.js';
import { button, call, confirmDelete, el, plural, showMessage, strip } from './ui.js';

const $ = (selector) => document.querySelector(selector);
const list = $('#profiles');
const message = $('#message');
const importMessage = $('#import-message');
const importForm = $('#import');
const fields = importForm.elements;

let profiles = [];
let sources = []; // folders in the chosen file: { label, nodes, count }

async function attempt(action, output = message) {
  showMessage(output, '');
  try {
    await action();
  } catch (error) {
    showMessage(output, error.message, true);
  }
}

// ---- Profiles ----

async function render() {
  ({ profiles } = await call('getState'));
  list.replaceChildren(...profiles.map(profileRow));
  renderTargets();
}

function profileRow(profile) {
  const head = el('div', { className: 'head' });
  const row = el('li', { className: profile.active ? 'profile active' : 'profile' }, head, strip(profile.preview));

  head.append(
    el('span', { className: 'name' }, profile.name),
    el('span', { className: 'quiet' }, plural(profile.count)),
  );
  if (!profile.active) head.append(button('Switch to', 'link', () => attempt(() => switchTo(profile.id))));
  head.append(
    button('Rename', 'link', () => startRename(profile, head)),
    button('Export', 'link', () => attempt(() => exportProfile(profile))),
  );
  if (profiles.length > 1) head.append(button('Delete', 'link', () => startDelete(profile, row)));
  return row;
}

async function switchTo(id) {
  await call('switchTo', { id });
  await render();
}

function startRename(profile, head) {
  const input = el('input', { value: profile.name, maxLength: 40, required: true, ariaLabel: 'Profile name' });
  const form = el('form', {}, input, el('button', { className: 'button primary' }, 'Rename'),
    button('Cancel', 'button', () => attempt(render)));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    attempt(async () => {
      await call('rename', { id: profile.id, name: input.value });
      await render();
    });
  });
  head.replaceChildren(form);
  input.select();
}

const startDelete = (profile, row) =>
  confirmDelete(profile, profiles, row, {
    onCancel: () => attempt(render),
    onDelete: () => attempt(async () => {
      await call('remove', { id: profile.id });
      await render();
    }),
  });

async function exportProfile(profile) {
  const { name, nodes } = await call('getBookmarks', { id: profile.id });
  const href = URL.createObjectURL(new Blob([writeBookmarkFile(name, nodes)], { type: 'text/html' }));
  el('a', { href, download: `${name.replace(/[\\/:*?"<>|]/g, '-')} bookmarks.html` }).click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

// ---- Import ----

const flatten = (nodes) => nodes.flatMap((n) => (n.children ? flatten(n.children) : [n]));

function listSources(root) {
  const found = [{ label: 'Everything in the file', nodes: root.children, count: flatten(root.children).length }];
  let preferred = 0;
  const visit = (nodes, path) => {
    for (const node of nodes) {
      if (!node.children) continue;
      const label = [...path, node.title || 'Untitled folder'];
      const count = flatten(node.children).length;
      if (count) {
        if (node.isBar && !preferred) preferred = found.length;
        found.push({ label: label.join(' / '), nodes: node.children, count });
      }
      visit(node.children, label);
    }
  };
  visit(root.children, []);
  return { found, preferred };
}

// "Work.html" suggests Work. Chrome's own "bookmarks_12_22_26.html" suggests nothing.
function suggestName(filename) {
  const name = filename.replace(/\.html?$/i, '').replace(/ bookmarks( \(\d+\))?$/i, '').trim().slice(0, 40);
  const taken = profiles.some((p) => p.name.toLowerCase() === name.toLowerCase());
  return taken || /^bookmarks/i.test(name) ? '' : name;
}

async function readFile(file) {
  importForm.hidden = true;
  $('#done').hidden = true;
  $('#filename').textContent = file.name;
  const { found, preferred } = listSources(parseBookmarkFile(await file.text()));
  if (!found[0].count) {
    throw new Error(`${file.name} has no bookmarks in it. Choose an HTML file exported from a browser.`);
  }
  sources = found;
  fields.source.replaceChildren(
    ...sources.map((s, i) => new Option(`${s.label} (${s.count.toLocaleString()})`, i, false, i === preferred)));
  fields.target.value = '';
  fields.name.value = suggestName(file.name);
  fields.mode.value = 'add';
  importForm.hidden = false;
  renderImport();
  fields.name.select();
}

function renderTargets() {
  const selected = fields.target.value;
  fields.target.replaceChildren(new Option('A new profile', ''), ...profiles.map((p) => new Option(p.name, p.id)));
  if (profiles.some((p) => p.id === selected)) fields.target.value = selected;
  renderImport();
}

function renderImport() {
  const source = sources[fields.source.value];
  if (!source) return;
  const isNew = !fields.target.value;
  $('#name-field').hidden = !isNew;
  fields.name.disabled = !isNew;
  $('#mode').hidden = isNew;
  $('#preview').replaceChildren(strip(source.nodes.slice(0, 14)));
  $('#submit').textContent = `Import ${plural(source.count)}`;

  const scripts = flatten(source.nodes).filter((n) => /^\s*javascript:/i.test(n.url)).length;
  showMessage($('#scripts'), scripts
    ? `Includes ${plural(scripts, 'bookmarklet')}. Bookmarklets run code when clicked, so import them only if you trust this file.`
    : '');
}

importForm.addEventListener('change', renderImport);
importForm.addEventListener('submit', (event) => {
  event.preventDefault();
  attempt(async () => {
    const id = fields.target.value;
    const args = {
      id,
      name: fields.name.value,
      nodes: sources[fields.source.value].nodes,
      replace: Boolean(id) && fields.mode.value === 'replace',
    };
    $('#submit').disabled = true;
    try {
      const result = await call('importBookmarks', args);
      importForm.hidden = true;
      $('#filename').textContent = 'or drop another file here';
      showDone(result);
    } finally {
      $('#submit').disabled = false;
      await render();
    }
  }, importMessage);
});

function showDone({ id, name, added, skipped }) {
  const done = $('#done');
  const text = `Imported ${plural(added)} into ${name}.`
    + (skipped ? ` Skipped ${plural(skipped)} with an address Chrome doesn’t accept.` : '');
  done.replaceChildren(el('span', {}, text));
  if (!profiles.find((p) => p.id === id)?.active) {
    done.append(button(`Switch to ${name}`, 'button primary', () => attempt(async () => {
      await switchTo(id);
      done.hidden = true;
    }, importMessage)));
  }
  done.hidden = false;
}

const drop = $('#drop');
const fileInput = $('#file');
const load = (file) => file && attempt(() => readFile(file), importMessage);

$('#choose').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  load(fileInput.files[0]);
  fileInput.value = ''; // lets the same file be chosen again
});
// The whole page accepts a drop, so a near miss doesn't navigate to the file.
document.addEventListener('dragover', (event) => {
  event.preventDefault();
  drop.classList.add('over');
});
document.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) drop.classList.remove('over');
});
document.addEventListener('drop', (event) => {
  event.preventDefault();
  drop.classList.remove('over');
  load(event.dataTransfer.files[0]);
});

// Keep up with switches made from the popup or the keyboard shortcut.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !list.querySelector('form, .confirm')) attempt(render);
});

attempt(render);
