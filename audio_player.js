(function () {
  const VOICE_KEY = 'jp_notebook_voice_gender';
  let manifest = null;
  let manifestPromise = null;
  let currentAudio = null;
  let activeVoice = localStorage.getItem(VOICE_KEY) || 'female';

  function loadManifest() {
    if (!manifestPromise) {
      manifestPromise = fetch('audio/manifest.json?v=2')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          manifest = data;
          return data;
        })
        .catch(() => null);
    }
    return manifestPromise;
  }

  function findClipUrl(text, voice) {
    if (!manifest) return null;
    const bank = manifest[voice] || manifest.female || {};
    if (bank[text]) return bank[text];
    // Try trimmed / normalized punctuation variants
    const clean = (text || '').trim();
    if (bank[clean]) return bank[clean];
    const noSpace = clean.replace(/\s+/g, '');
    for (const [k, v] of Object.entries(bank)) {
      if (k.replace(/\s+/g, '') === noSpace) return v;
    }
    return null;
  }

  function fallbackTTS(text, rate) {
    if (!('speechSynthesis' in window)) return false;
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = 'ja-JP';
      utt.rate = rate;
      const voices = window.speechSynthesis.getVoices();
      const ja = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ja'));
      if (ja) utt.voice = ja;
      window.speechSynthesis.speak(utt);
      return true;
    } catch {
      return false;
    }
  }

  window.getJapaneseVoice = function () {
    return activeVoice;
  };

  window.setJapaneseVoice = function (gender) {
    activeVoice = gender === 'male' ? 'male' : 'female';
    try {
      localStorage.setItem(VOICE_KEY, activeVoice);
    } catch {}
    window.dispatchEvent(new CustomEvent('jpvoicechange', { detail: activeVoice }));
  };

  window.speakJP = async function (text, rate = 1.0, onState) {
    const safeRate = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
    if (!manifest) await loadManifest();

    const clipUrl = findClipUrl(text, activeVoice);
    if (currentAudio) {
      try {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      } catch {}
    }

    if (clipUrl) {
      try {
        const audio = new Audio(clipUrl);
        audio.preload = 'auto';
        audio.playbackRate = safeRate;
        if ('preservesPitch' in audio) audio.preservesPitch = true;
        if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
        if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
        currentAudio = audio;
        if (onState) onState('playing');
        audio.onended = () => onState && onState('idle');
        audio.onerror = () => {
          onState && onState('idle');
          fallbackTTS(text, safeRate);
        };
        await audio.play();
        return true;
      } catch (err) {
        if (onState) onState('blocked');
        return false;
      }
    }

    const ok = fallbackTTS(text, safeRate);
    if (onState) onState(ok ? 'idle' : 'error');
    return ok;
  };

  // Preload manifest immediately
  loadManifest();
})();
