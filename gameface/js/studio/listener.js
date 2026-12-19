// Speech-to-text on your own mic (Chrome/Edge). The text goes to the host's studio,
// which is the only place the secret word is known.
export function speechSupported() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }

export function createListener({ onText, onState, lang = navigator.language || 'en-US' }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return { start() { onState && onState('unsupported'); }, stop() {}, get state() { return 'unsupported'; } };
  let rec = null, want = false, state = 'off', fails = 0, restartT = null;
  const set = s => { state = s; onState && onState(s); };

  function make() {
    rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = lang;
    rec.maxAlternatives = 1;
    rec.onstart = () => { fails = 0; set('listening'); };
    rec.onresult = e => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const text = (r[0] && r[0].transcript || '').trim();
        if (text) onText(text, r.isFinal);
      }
    };
    rec.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { want = false; set('blocked'); }
      else if (e.error === 'network') { fails++; set('network'); }
      else if (e.error !== 'no-speech' && e.error !== 'aborted') { fails++; }
    };
    rec.onend = () => {
      if (!want) { set('off'); return; }
      clearTimeout(restartT);
      restartT = setTimeout(() => { if (want) { try { rec.start(); } catch { make(); try { rec.start(); } catch { /* retry next round */ } } } }, Math.min(8000, 250 * (1 + fails * fails)));
    };
  }

  return {
    start() { if (want) return; want = true; if (!rec) make(); try { rec.start(); } catch { /* already started */ } },
    stop() { want = false; clearTimeout(restartT); try { rec && rec.stop(); } catch { /* ignore */ } set('off'); },
    get state() { return state; }
  };
}
