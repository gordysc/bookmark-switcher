// Profiles live in the bookmark tree itself, so there is no second copy to get
// out of step and Chrome sync carries them along:
//
//   Other bookmarks / Bookmark Switcher profiles / Personal (showing)
//                                                / Work
//
// The profile marked "(showing)" has its bookmarks on the bar.
//
// Invariant: the showing profile's contents are always [bar] followed by
// [its folder]. The folder is normally empty; it only holds something if a
// switch was cut short, and settle() then puts everything back in order.

const ROOT_TITLE = 'Bookmark Switcher profiles';
const MARKER = ' (showing)';
const FIRST_PROFILE = 'Personal';
const PREVIEW_LENGTH = 14;

const bm = chrome.bookmarks;

const isMarked = (folder) => folder.title.endsWith(MARKER);
const nameOf = (folder) => (isMarked(folder) ? folder.title.slice(0, -MARKER.length) : folder.title);

const countBookmarks = (nodes) =>
  nodes.reduce((n, node) => n + (node.url ? 1 : countBookmarks(node.children ?? [])), 0);

async function specialFolders() {
  const [{ children }] = await bm.getTree();
  // Signed-in Chrome can have two bars: one synced to the account, one local.
  // folderType is missing before Chrome 134, where the ids were fixed.
  const bars = children.filter((n) => (n.folderType ? n.folderType === 'bookmarks-bar' : n.id === '1'));
  const bar = bars.find((n) => n.syncing) ?? bars[0];
  const others = children.filter((n) => (n.folderType ? n.folderType === 'other' : n.id === '2'));
  const other = others.find((n) => n.syncing === bar?.syncing) ?? others[0];
  if (!bar || !other) throw new Error('Chrome did not return a bookmarks bar.');
  const strayCount = bars.filter((n) => n !== bar).reduce((n, b) => n + countBookmarks(b.children), 0);
  return { bar, other, strayCount };
}

// Finds the profiles, creating the first one if needed, and repairs any
// interrupted switch. Every operation starts here.
async function load() {
  const { bar, other, strayCount } = await specialFolders();
  // Sync can merge in a second root from another computer, so read them all.
  const roots = other.children.filter((n) => !n.url && n.title === ROOT_TITLE);
  if (!roots.length) roots.push(await bm.create({ parentId: other.id, title: ROOT_TITLE }));

  const folders = roots.flatMap((r) => r.children ?? []).filter((n) => !n.url);
  let [active, ...extras] = folders.filter(isMarked);
  for (const folder of extras) {
    folder.title = nameOf(folder);
    await bm.update(folder.id, { title: folder.title });
  }
  if (!active) {
    const taken = new Set(folders.map((f) => f.title.toLowerCase()));
    let name = FIRST_PROFILE;
    for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${FIRST_PROFILE} ${i}`;
    active = await bm.create({ parentId: roots[0].id, title: name + MARKER });
    folders.push(active);
  }
  await settle(active, bar);
  return { bar, rootId: roots[0].id, folders, active, strayCount };
}

async function settle(folder, bar) {
  for (const node of await bm.getChildren(folder.id)) {
    await bm.move(node.id, { parentId: bar.id });
  }
}

function find(folders, id) {
  const folder = folders.find((f) => f.id === id);
  if (!folder) throw new Error('That profile no longer exists.');
  return folder;
}

function checkName(raw, folders, ownId) {
  let name = String(raw ?? '').trim();
  while (name.endsWith(MARKER)) name = name.slice(0, -MARKER.length).trim();
  if (!name) throw new Error('Enter a name for the profile.');
  if (folders.some((f) => f.id !== ownId && nameOf(f).toLowerCase() === name.toLowerCase())) {
    throw new Error(`You already have a profile called ${name}.`);
  }
  return name;
}

async function getState() {
  const { bar, folders, active, strayCount } = await load();
  const profiles = await Promise.all(
    folders.map(async (folder) => {
      const [{ children }] = await bm.getSubTree(folder.id === active.id ? bar.id : folder.id);
      return {
        id: folder.id,
        name: nameOf(folder),
        active: folder.id === active.id,
        count: countBookmarks(children),
        preview: children.slice(0, PREVIEW_LENGTH).map(({ title, url }) => ({ title, url })),
      };
    }),
  );
  return { profiles, strayCount };
}

async function switchTo({ id }) {
  const { bar, folders, active } = await load();
  const target = find(folders, id);
  if (target.id === active.id) return;

  // Last to first, each to the front, so [bar] + [folder] stays in order
  // however far this gets.
  for (const node of (await bm.getChildren(bar.id)).reverse()) {
    await bm.move(node.id, { parentId: active.id, index: 0 });
  }
  await bm.update(target.id, { title: nameOf(target) + MARKER });
  await bm.update(active.id, { title: nameOf(active) });
  await settle(target, bar);
}

async function switchToNext() {
  const { folders, active } = await load();
  const next = folders[(folders.findIndex((f) => f.id === active.id) + 1) % folders.length];
  await switchTo({ id: next.id });
}

async function create({ name }) {
  const { rootId, folders } = await load();
  const folder = await bm.create({ parentId: rootId, title: checkName(name, folders) });
  return { id: folder.id };
}

async function rename({ id, name }) {
  const { folders, active } = await load();
  const folder = find(folders, id);
  const title = checkName(name, folders, id) + (id === active.id ? MARKER : '');
  await bm.update(folder.id, { title });
}

async function remove({ id }) {
  const { folders, active } = await load();
  find(folders, id);
  if (folders.length === 1) throw new Error('This is your only profile. Create another before deleting it.');
  // Something has to be on the bar, so put the first remaining profile there.
  if (id === active.id) await switchTo({ id: folders.find((f) => f.id !== id).id });
  await bm.removeTree(id);
}

async function getBookmarks({ id }) {
  const { bar, folders, active } = await load();
  const folder = find(folders, id);
  const [{ children }] = await bm.getSubTree(id === active.id ? bar.id : id);
  return { name: nameOf(folder), nodes: children };
}

// Imports into profile `id`, or into a new profile called `name`.
async function importBookmarks({ id, name, nodes, replace }) {
  if (!id) ({ id } = await create({ name }));
  const { bar, folders, active } = await load();
  const folder = find(folders, id);
  const parentId = id === active.id ? bar.id : id;
  const previous = await bm.getChildren(parentId);

  const result = { id, name: nameOf(folder), added: 0, skipped: 0 };
  const add = async (items, into) => {
    for (const { title, url, children } of items) {
      if (children) {
        const sub = await bm.create({ parentId: into, title });
        await add(children, sub.id);
        continue;
      }
      try {
        await bm.create({ parentId: into, title, url });
        result.added++;
      } catch {
        result.skipped++; // Chrome rejects addresses it cannot parse.
      }
    }
  };
  await add(nodes, parentId);

  // Old bookmarks go only once the new ones are safely in.
  if (replace && result.added) {
    for (const node of previous) await bm.removeTree(node.id);
  }
  return result;
}

export const operations = {
  getState, switchTo, switchToNext, create, rename, remove, getBookmarks, importBookmarks,
};
