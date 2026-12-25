// Pont vers Android (Capacitor) : enregistrer/partager un fichier. Dans un navigateur ordinaire, cela ne fait rien (repli sur le téléchargement).
const cap = () => {
  try { const C = window.Capacitor; return C && C.isNativePlatform && C.isNativePlatform() ? C : null; } catch { return null; }
};
export const isNative = () => !!cap();

// Écrit le fichier dans le cache de l'application puis ouvre la feuille de partage Android (Enregistrer, WhatsApp, Drive…)
export async function nativeSave(name, data, { base64 = false } = {}) {
  const C = cap();
  if (!C) return false;
  try {
    const { Filesystem, Share } = C.Plugins;
    const w = await Filesystem.writeFile({ path: name, data, directory: 'CACHE', ...(base64 ? {} : { encoding: 'utf8' }) });
    await Share.share({ title: name, url: w.uri, dialogTitle: name });
    return true;
  } catch { return false; }
}
export function toBase64(buf) {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
