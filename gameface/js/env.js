// Works out how this copy of the site should run.
//  - demo: everything stays in this browser with a pretend cast (no sign-in)
//  - firebase: the real private site for the five of you
import { safeStorage } from './data/local.js';

export function readConfig() {
  const ls = safeStorage('localStorage');
  if (window.GAMEFACE_FIREBASE && window.GAMEFACE_FIREBASE.projectId) return { config: window.GAMEFACE_FIREBASE, from: 'file' };
  try {
    const c = ls && JSON.parse(ls.getItem('gf.firebase') || 'null');
    if (c && c.projectId && c.apiKey) return { config: c, from: 'browser' };
  } catch { /* ignore */ }
  return null;
}

export function saveConfig(config) {
  const ls = safeStorage('localStorage');
  try { ls && ls.setItem('gf.firebase', JSON.stringify(config)); return true; } catch { return false; }
}
export function clearConfig() {
  const ls = safeStorage('localStorage');
  try { ls && ls.removeItem('gf.firebase'); } catch { /* ignore */ }
}

export function detectEnv() {
  const q = new URLSearchParams(location.search);
  const ls = safeStorage('localStorage');
  let forced = null;
  try { forced = ls && ls.getItem('gf.mode'); } catch { /* ignore */ }
  const emulator = q.has('emu');
  if (q.has('demo') || forced === 'demo') return { mode: 'demo', emulator: false };
  const found = readConfig();
  if (found) return { mode: 'firebase', config: found.config, from: found.from, emulator };
  if (emulator) return { mode: 'firebase', config: { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-gameface', appId: 'demo' }, from: 'emulator', emulator };
  return { mode: 'demo', emulator: false, unconfigured: true };
}

// Can this page use the microphone and peer connections at all? (Some embedded frames block both.)
export function capabilities() {
  return {
    mic: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext,
    rtc: typeof RTCPeerConnection === 'function',
    speech: !!(window.SpeechRecognition || window.webkitSpeechRecognition),
    recorder: typeof MediaRecorder === 'function',
    displayCapture: !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia),
    framed: (() => { try { return window.top !== window.self; } catch { return true; } })()
  };
}
