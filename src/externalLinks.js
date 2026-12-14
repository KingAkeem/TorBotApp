const { resultURL } = require('./ipcValidation');

const OPEN_BUTTON = 1;

// Clipboard and dialog/shell are passed in so the handoff can be tested
// without Electron.
function copyResultLink(rawURL, writeText) {
  writeText(resultURL(rawURL).href);
}

async function openResultExternally(rawURL, { window, showMessageBox, openExternal }) {
  const destination = resultURL(rawURL);
  const { response } = await showMessageBox(window, {
    type: 'warning',
    message: `Open ${destination.host} in your system browser?`,
    detail:
      'Your browser uses its own network settings and may connect directly, ' +
      `revealing your IP address.\n\n${destination.href}`,
    buttons: ['Cancel', 'Open in system browser'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  if (response !== OPEN_BUTTON) return false;
  await openExternal(destination.href);
  return true;
}

module.exports = { copyResultLink, openResultExternally };
