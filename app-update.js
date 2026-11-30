// Android uygulaması (Capacitor) için otomatik güncelleme. Web'de ve Windows'ta hiçbir şey yapmaz.
// Açılışta GitHub Pages'teki sürüm listesine (update.json, tools/manifest.py) bakar; yeni sürüm varsa yalnız değişen dosyaları indirir
// (değişmeyenler uygulamadakinden kopyalanır), özetlerini doğrular, telefonun uygulama klasörüne yazar ve oyunu o klasörden açar
// (WebView.setServerBasePath: adres aynı kalır, kayıtlar silinmez). İnternet yoksa ya da bir şey olmazsa elindeki sürümle devam eder.
// Yeni APK kurulunca Capacitor indirilen kopyayı bırakıp APK'nın içindekine döner (yeni APK zaten daha yenidir).
(async () => {
  const C = window.Capacitor;
  if (!C?.isNativePlatform?.() || C.getPlatform?.() !== 'android') return;
  const FS = C.Plugins?.Filesystem, WV = C.Plugins?.WebView;
  if (!FS || !WV) return;
  const UPD = 'https://irfancenk.github.io/ben10-classic/';
  const timeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
  try {
    const cur = await fetch('update.json', { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    const rem = await fetch(UPD + 'update.json?t=' + Date.now(), { cache: 'no-store', signal: timeout(6000) }).then((r) => r.json());
    if (!rem?.files || (cur && rem.v <= cur.v)) { cleanup(cur?.v); return; }
    // güncelleme ekranı (yükleme ekranının da üstünde)
    if (!document.body) await new Promise((r) => addEventListener('DOMContentLoaded', r, { once: true }));
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;z-index:999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:radial-gradient(circle at 50% 42%,#1d3a06,#030602 75%);color:#fff;font:700 20px system-ui,sans-serif';
    ov.innerHTML = '<div id="updT">Güncelleniyor / Updating · 0%</div><div style="width:70vw;height:12px;border:2px solid #8fe000;border-radius:8px;overflow:hidden"><div id="updB" style="height:100%;width:0;background:#9dff1f"></div></div>';
    document.body.appendChild(ov);
    const setP = (k) => { document.getElementById('updB').style.width = (k * 100).toFixed(1) + '%'; document.getElementById('updT').textContent = 'Güncelleniyor / Updating · ' + Math.floor(k * 100) + '%'; };
    const dir = `game-${rem.v}`, list = Object.entries(rem.files), total = list.reduce((a, [, [, s]]) => a + s, 0);
    const hex = async (buf) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', buf))].map((x) => x.toString(16).padStart(2, '0')).join('');
    const b64 = (buf) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    let done = 0, i = 0;
    const one = async ([p, [h, size]]) => {
      const same = cur?.files?.[p]?.[0] === h, url = same ? p : UPD + p.split('/').map(encodeURIComponent).join('/') + '?v=' + rem.v; // ?v: Pages önbelleği eski kopyayı vermesin
      const buf = await fetch(url, { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(p); return r.arrayBuffer(); });
      if (!same && (await hex(buf)) !== h) throw new Error('bozuk ' + p);
      await FS.writeFile({ path: `${dir}/${p}`, data: b64(buf), directory: 'DATA', recursive: true });
      done += size; setP(done / total);
    };
    await Promise.all([...Array(4)].map(async () => { while (i < list.length) await one(list[i++]); }));
    await FS.writeFile({ path: `${dir}/update.json`, data: JSON.stringify(rem), directory: 'DATA', encoding: 'utf8', recursive: true });
    const { uri } = await FS.getUri({ path: dir, directory: 'DATA' });
    try { localStorage.setItem('ben10-upd-dir', dir); } catch {}
    await WV.setServerBasePath({ path: uri.replace(/^file:\/\//, '') }); // oyun yeni klasörden yeniden açılır
    await WV.persistServerBasePath();
  } catch (e) { console.warn('güncelleme olmadı:', e?.message ?? e); document.querySelectorAll('#updT').forEach((t) => t.parentElement.remove()); }
  async function cleanup(v) { // eski indirilmiş sürüm klasörlerini sil (yalnız şu an açık olan kalır)
    try { const { files } = await FS.readdir({ path: '', directory: 'DATA' }); for (const f of files) { const n = f.name ?? f; if (/^game-\d+$/.test(n) && n !== `game-${v}`) await FS.rmdir({ path: n, directory: 'DATA', recursive: true }); } } catch {}
  }
})();
