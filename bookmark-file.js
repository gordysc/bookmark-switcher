// Reads and writes the bookmarks HTML format that Chrome, Edge, Firefox, Safari
// and most bookmark services export.

export function parseBookmarkFile(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const root = { title: '', children: [] };

  // A folder is an <H3> followed by the <DL> holding its contents. The two are
  // not always siblings (Firefox puts descriptions between them), so remember
  // the last heading until its list turns up.
  const walkList = (list, folder) => {
    let pending = null;
    const walk = (element) => {
      for (const child of element.children) {
        if (child.tagName === 'H3') {
          pending = {
            title: child.textContent.trim(),
            children: [],
            isBar: child.getAttribute('personal_toolbar_folder') === 'true',
          };
          folder.children.push(pending);
        } else if (child.tagName === 'DL') {
          walkList(child, pending ?? folder);
          pending = null;
        } else if (child.tagName === 'A') {
          const url = child.getAttribute('href');
          if (url) folder.children.push({ title: child.textContent.trim(), url });
        } else {
          walk(child);
        }
      }
    };
    walk(list);
  };
  walkList(doc.body, root);
  return root;
}

const escapeHtml = (text) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function writeBookmarkFile(name, nodes) {
  const lines = (items, indent) =>
    items.flatMap(({ title, url, children }) =>
      url
        ? [`${indent}<DT><A HREF="${escapeHtml(url)}">${escapeHtml(title)}</A>`]
        : [
            `${indent}<DT><H3>${escapeHtml(title)}</H3>`,
            `${indent}<DL><p>`,
            ...lines(children ?? [], indent + '    '),
            `${indent}</DL><p>`,
          ],
    );
  return [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    `<TITLE>${escapeHtml(name)}</TITLE>`,
    '<H1>Bookmarks</H1>',
    '<DL><p>',
    `    <DT><H3 PERSONAL_TOOLBAR_FOLDER="true">${escapeHtml(name)}</H3>`,
    '    <DL><p>',
    ...lines(nodes, '        '),
    '    </DL><p>',
    '</DL><p>',
    '',
  ].join('\n');
}
