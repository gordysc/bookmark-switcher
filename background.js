import { operations } from './profiles.js';

// Everything that touches bookmarks runs here, one at a time. Closing the popup
// halfway through a switch therefore cannot interrupt it.
let queue = Promise.resolve();
function run(op, args) {
  const result = queue.then(() => operations[op](args));
  queue = result.catch(() => {});
  return result;
}

async function updateIcon() {
  const { profiles } = await run('getState');
  const { name } = profiles.find((p) => p.active);
  await chrome.action.setBadgeBackgroundColor({ color: '#f2b01e' });
  await chrome.action.setBadgeTextColor({ color: '#1d2026' });
  await chrome.action.setBadgeText({ text: [...name][0].toUpperCase() });
  await chrome.action.setTitle({ title: `Bookmark Switcher: showing ${name}` });
}
const refreshIcon = () => updateIcon().catch(console.error);

chrome.runtime.onInstalled.addListener(refreshIcon);
chrome.runtime.onStartup.addListener(refreshIcon);

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'next-profile') return;
  await run('switchToNext').catch(console.error);
  await refreshIcon();
});

chrome.runtime.onMessage.addListener(({ op, args }, _sender, reply) => {
  if (!Object.hasOwn(operations, op)) return;
  run(op, args).then(
    (value) => {
      reply({ value });
      if (['switchTo', 'rename', 'remove'].includes(op)) refreshIcon();
    },
    (error) => reply({ error: error.message }),
  );
  return true; // reply is asynchronous
});
