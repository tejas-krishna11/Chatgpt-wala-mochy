// ============================================================================
// Mochy Music 8.5.2 Extended Parity Module (window.MochyI18n + window.MochyParity2)
// 12-Language i18n, 3D HRTF Spatial Stage, 4-Bus Mixer + Custom DSP Script,
// MixIt DJ Transition Editor, Shazam Mic Recognition, Music Video Mode,
// Lyrics/Song Share Card Exporter, Recap Stories Viewer, iPod Click-Wheel,
// WYSIWYG Player Studio, Custom Font Loader, and Installed Module Applier
// ============================================================================
(function () {
  "use strict";

  // --------------------------------------------------------------------------
  // Helpers
  // --------------------------------------------------------------------------
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function clamp(v, lo, hi) {
    const n = Number(v);
    if (!isFinite(n)) return lo;
    return n < lo ? lo : n > hi ? hi : n;
  }

  function artistText(song) {
    if (!song) return "";
    if (Array.isArray(song.artists) && song.artists.length) {
      return song.artists.map((a) => (typeof a === "string" ? a : a?.name || "")).filter(Boolean).join(", ");
    }
    return song.artist || "";
  }

  function albumText(song) {
    if (!song) return "";
    if (typeof song.album === "string") return song.album;
    return song.album?.name || "";
  }

  function coverUrlOf(song) {
    return song?.thumbnail || song?.thumbnailURL || song?.cover || "";
  }

  function formatMmSs(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? "0" : ""}${r}`;
  }

  function getInvoke(ctx) {
    if (ctx && typeof ctx.invoke === "function") return ctx.invoke;
    if (window.__TAURI__?.core?.invoke) {
      return (cmd, args = {}) => window.__TAURI__.core.invoke(cmd, args);
    }
    return async (cmd) => {
      throw new Error(`Tauri command unavailable: ${cmd}`);
    };
  }

  function saveSettings(ctx) {
    const settings = ctx?.getSettings?.();
    if (!settings) return;
    getInvoke(ctx)("settings_update", { settings }).catch(() => {});
  }

  function ensureModalHost() {
    let layer = document.getElementById("modal-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "modal-layer";
      layer.className = "modal-layer hidden";
      document.body.appendChild(layer);
    }
    return layer;
  }

  function openOverlayModal({ id, title, width = 560, extraClass = "", bodyHtml = "", onClose }) {
    ensureParity2Styles();
    const layer = ensureModalHost();
    let closed = false;

    const close = () => {
      if (closed) return;
      closed = true;
      window.removeEventListener("keydown", onKey, true);
      if (typeof onClose === "function") {
        try { onClose(); } catch (_) {}
      }
      layer.classList.add("hidden");
      layer.innerHTML = "";
    };

    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    };

    layer.classList.remove("hidden");
    layer.innerHTML = `
      <div class="settings-modal p2-modal ${extraClass}" id="${esc(id)}" style="width:${width}px;" role="dialog" aria-modal="true">
        <div class="settings-header">
          <h2>${esc(title)}</h2>
          <button id="${esc(id)}-close" title="Close">✕</button>
        </div>
        <div class="settings-body p2-body">${bodyHtml}</div>
      </div>
    `;

    layer.onclick = (e) => {
      if (!e.target.closest(`#${id}`)) close();
    };
    const closeBtn = document.getElementById(`${id}-close`);
    if (closeBtn) closeBtn.onclick = close;
    window.addEventListener("keydown", onKey, true);

    return {
      root: document.getElementById(id),
      close
    };
  }

  // --------------------------------------------------------------------------
  // 1. window.MochyI18n (12 UI Languages)
  // --------------------------------------------------------------------------
  const I18N_META = [
    { code: "en", name: "English", nativeName: "English", rtl: false },
    { code: "hi", name: "Hindi", nativeName: "हिन्दी", rtl: false },
    { code: "hinglish", name: "Hinglish", nativeName: "Hinglish", rtl: false },
    { code: "es", name: "Spanish", nativeName: "Español", rtl: false },
    { code: "fr", name: "French", nativeName: "Français", rtl: false },
    { code: "de", name: "German", nativeName: "Deutsch", rtl: false },
    { code: "ja", name: "Japanese", nativeName: "日本語", rtl: false },
    { code: "ko", name: "Korean", nativeName: "한국어", rtl: false },
    { code: "zh", name: "Chinese", nativeName: "中文", rtl: false },
    { code: "pt", name: "Portuguese", nativeName: "Português", rtl: false },
    { code: "ru", name: "Russian", nativeName: "Русский", rtl: false },
    { code: "ar", name: "Arabic", nativeName: "العربية", rtl: true }
  ];

  const I18N_DICTS = {
    en: {
      "nav.home": "Home", "nav.search": "Search", "nav.library": "Library", "nav.settings": "Settings",
      "nav.recap": "Recap", "nav.downloads": "Downloads",
      "player.play": "Play", "player.pause": "Pause", "player.next": "Next", "player.prev": "Previous",
      "player.lyrics": "Lyrics", "player.queue": "Queue", "player.shuffle": "Shuffle", "player.repeat": "Repeat",
      "player.video": "Music Video", "player.share": "Share Card", "player.nowPlaying": "Now Playing",
      "audio.stage": "3D Spatial Stage", "audio.mixer": "4-Bus Mixer", "audio.mixit": "MixIt DJ Transitions",
      "audio.shazam": "Recognize Song", "audio.studio": "Player Studio", "audio.eq": "Equalizer",
      "common.save": "Save", "common.cancel": "Cancel", "common.close": "Close", "common.reset": "Reset",
      "common.apply": "Apply", "common.preview": "Preview", "common.copy": "Copy Image", "common.savePng": "Save PNG",
      "common.search": "Search", "common.loading": "Loading…", "common.done": "Done", "common.delete": "Delete",
      "common.enable": "Enable", "common.presets": "Presets", "common.searchAndPlay": "Search & Play"
    },
    hi: {
      "nav.home": "होम", "nav.search": "खोजें", "nav.library": "लाइब्रेरी", "nav.settings": "सेटिंग्स",
      "nav.recap": "रीकैप", "nav.downloads": "डाउनलोड्स",
      "player.play": "चलाएँ", "player.pause": "रोकें", "player.next": "अगला", "player.prev": "पिछला",
      "player.lyrics": "लिरिक्स", "player.queue": "कतार", "player.shuffle": "शफल", "player.repeat": "दोहराएँ",
      "player.video": "म्यूज़िक वीडियो", "player.share": "शेयर कार्ड", "player.nowPlaying": "अभी चल रहा है",
      "audio.stage": "3D स्पैशियल स्टेज", "audio.mixer": "4-बस मिक्सर", "audio.mixit": "MixIt DJ ट्रांज़िशन",
      "audio.shazam": "गाना पहचानें", "audio.studio": "प्लेयर स्टूडियो", "audio.eq": "इक्वलाइज़र",
      "common.save": "सहेजें", "common.cancel": "रद्द करें", "common.close": "बंद करें", "common.reset": "रीसेट",
      "common.apply": "लागू करें", "common.preview": "प्रीव्यू", "common.copy": "इमेज कॉपी करें", "common.savePng": "PNG सहेजें",
      "common.search": "खोजें", "common.loading": "लोड हो रहा है…", "common.done": "हो गया", "common.delete": "हटाएँ",
      "common.enable": "चालू करें", "common.presets": "प्रीसेट्स", "common.searchAndPlay": "खोजें और चलाएँ"
    },
    hinglish: {
      "nav.home": "Home", "nav.search": "Search Karo", "nav.library": "Meri Library", "nav.settings": "Settings",
      "nav.recap": "Recap", "nav.downloads": "Downloads",
      "player.play": "Chalao", "player.pause": "Roko", "player.next": "Agla", "player.prev": "Pichla",
      "player.lyrics": "Lyrics", "player.queue": "Queue", "player.shuffle": "Shuffle", "player.repeat": "Repeat",
      "player.video": "Music Video", "player.share": "Share Card", "player.nowPlaying": "Abhi Chal Raha Hai",
      "audio.stage": "3D Spatial Stage", "audio.mixer": "4-Bus Mixer", "audio.mixit": "MixIt DJ Transitions",
      "audio.shazam": "Gaana Pehchano", "audio.studio": "Player Studio", "audio.eq": "Equalizer",
      "common.save": "Save Karo", "common.cancel": "Cancel", "common.close": "Band Karo", "common.reset": "Reset",
      "common.apply": "Apply Karo", "common.preview": "Preview", "common.copy": "Copy Image", "common.savePng": "PNG Save Karo",
      "common.search": "Search", "common.loading": "Load ho raha hai…", "common.done": "Ho Gaya", "common.delete": "Delete",
      "common.enable": "On Karo", "common.presets": "Presets", "common.searchAndPlay": "Search & Play"
    },
    es: {
      "nav.home": "Inicio", "nav.search": "Buscar", "nav.library": "Biblioteca", "nav.settings": "Ajustes",
      "nav.recap": "Resumen", "nav.downloads": "Descargas",
      "player.play": "Reproducir", "player.pause": "Pausar", "player.next": "Siguiente", "player.prev": "Anterior",
      "player.lyrics": "Letras", "player.queue": "Cola", "player.shuffle": "Aleatorio", "player.repeat": "Repetir",
      "player.video": "Video Musical", "player.share": "Tarjeta", "player.nowPlaying": "Sonando",
      "audio.stage": "Escenario 3D", "audio.mixer": "Mezclador 4-Bus", "audio.mixit": "Transiciones MixIt",
      "audio.shazam": "Reconocer Canción", "audio.studio": "Estudio del Reproductor", "audio.eq": "Ecualizador",
      "common.save": "Guardar", "common.cancel": "Cancelar", "common.close": "Cerrar", "common.reset": "Restablecer",
      "common.apply": "Aplicar", "common.preview": "Vista previa", "common.copy": "Copiar Imagen", "common.savePng": "Guardar PNG",
      "common.search": "Buscar", "common.loading": "Cargando…", "common.done": "Listo", "common.delete": "Eliminar",
      "common.enable": "Activar", "common.presets": "Preajustes", "common.searchAndPlay": "Buscar y Reproducir"
    },
    fr: {
      "nav.home": "Accueil", "nav.search": "Rechercher", "nav.library": "Bibliothèque", "nav.settings": "Paramètres",
      "nav.recap": "Récap", "nav.downloads": "Téléchargements",
      "player.play": "Lecture", "player.pause": "Pause", "player.next": "Suivant", "player.prev": "Précédent",
      "player.lyrics": "Paroles", "player.queue": "File", "player.shuffle": "Aléatoire", "player.repeat": "Répéter",
      "player.video": "Clip Vidéo", "player.share": "Partager", "player.nowPlaying": "En cours",
      "audio.stage": "Scène 3D HRTF", "audio.mixer": "Mixeur 4 Bus", "audio.mixit": "Transitions MixIt",
      "audio.shazam": "Identifier le titre", "audio.studio": "Studio Lecteur", "audio.eq": "Égaliseur",
      "common.save": "Enregistrer", "common.cancel": "Annuler", "common.close": "Fermer", "common.reset": "Réinitialiser",
      "common.apply": "Appliquer", "common.preview": "Aperçu", "common.copy": "Copier l'image", "common.savePng": "Enregistrer PNG",
      "common.search": "Rechercher", "common.loading": "Chargement…", "common.done": "Terminé", "common.delete": "Supprimer",
      "common.enable": "Activer", "common.presets": "Préréglages", "common.searchAndPlay": "Rechercher et lire"
    },
    de: {
      "nav.home": "Start", "nav.search": "Suche", "nav.library": "Mediathek", "nav.settings": "Einstellungen",
      "nav.recap": "Rückblick", "nav.downloads": "Downloads",
      "player.play": "Abspielen", "player.pause": "Pause", "player.next": "Weiter", "player.prev": "Zurück",
      "player.lyrics": "Songtext", "player.queue": "Warteschlange", "player.shuffle": "Zufall", "player.repeat": "Wiederholen",
      "player.video": "Musikvideo", "player.share": "Teilen-Karte", "player.nowPlaying": "Läuft gerade",
      "audio.stage": "3D-Raumklang", "audio.mixer": "4-Bus-Mixer", "audio.mixit": "MixIt DJ-Übergänge",
      "audio.shazam": "Song erkennen", "audio.studio": "Player-Studio", "audio.eq": "Equalizer",
      "common.save": "Speichern", "common.cancel": "Abbrechen", "common.close": "Schließen", "common.reset": "Zurücksetzen",
      "common.apply": "Anwenden", "common.preview": "Vorschau", "common.copy": "Bild kopieren", "common.savePng": "PNG speichern",
      "common.search": "Suchen", "common.loading": "Laden…", "common.done": "Fertig", "common.delete": "Löschen",
      "common.enable": "Aktivieren", "common.presets": "Presets", "common.searchAndPlay": "Suchen & Abspielen"
    },
    ja: {
      "nav.home": "ホーム", "nav.search": "検索", "nav.library": "ライブラリ", "nav.settings": "設定",
      "nav.recap": "リキャップ", "nav.downloads": "ダウンロード",
      "player.play": "再生", "player.pause": "一時停止", "player.next": "次へ", "player.prev": "前へ",
      "player.lyrics": "歌詞", "player.queue": "キュー", "player.shuffle": "シャッフル", "player.repeat": "リピート",
      "player.video": "ミュージックビデオ", "player.share": "シェアカード", "player.nowPlaying": "再生中",
      "audio.stage": "3D空間ステージ", "audio.mixer": "4バスミキサー", "audio.mixit": "MixIt DJトランジション",
      "audio.shazam": "曲を認識", "audio.studio": "プレイヤースタジオ", "audio.eq": "イコライザー",
      "common.save": "保存", "common.cancel": "キャンセル", "common.close": "閉じる", "common.reset": "リセット",
      "common.apply": "適用", "common.preview": "プレビュー", "common.copy": "画像をコピー", "common.savePng": "PNGを保存",
      "common.search": "検索", "common.loading": "読み込み中…", "common.done": "完了", "common.delete": "削除",
      "common.enable": "有効", "common.presets": "プリセット", "common.searchAndPlay": "検索して再生"
    },
    ko: {
      "nav.home": "홈", "nav.search": "검색", "nav.library": "보관함", "nav.settings": "설정",
      "nav.recap": "리캡", "nav.downloads": "다운로드",
      "player.play": "재생", "player.pause": "일시정지", "player.next": "다음", "player.prev": "이전",
      "player.lyrics": "가사", "player.queue": "재생목록", "player.shuffle": "셔플", "player.repeat": "반복",
      "player.video": "뮤직비디오", "player.share": "공유 카드", "player.nowPlaying": "지금 재생 중",
      "audio.stage": "3D 공간 스테이지", "audio.mixer": "4-버스 믹서", "audio.mixit": "MixIt DJ 트랜지션",
      "audio.shazam": "노래 인식", "audio.studio": "플레이어 스튜디오", "audio.eq": "이퀄라이저",
      "common.save": "저장", "common.cancel": "취소", "common.close": "닫기", "common.reset": "초기화",
      "common.apply": "적용", "common.preview": "미리듣기", "common.copy": "이미지 복사", "common.savePng": "PNG 저장",
      "common.search": "검색", "common.loading": "불러오는 중…", "common.done": "완료", "common.delete": "삭제",
      "common.enable": "활성화", "common.presets": "프리셋", "common.searchAndPlay": "검색 및 재생"
    },
    zh: {
      "nav.home": "主页", "nav.search": "搜索", "nav.library": "音乐库", "nav.settings": "设置",
      "nav.recap": "年度回顾", "nav.downloads": "下载",
      "player.play": "播放", "player.pause": "暂停", "player.next": "下一首", "player.prev": "上一首",
      "player.lyrics": "歌词", "player.queue": "队列", "player.shuffle": "随机", "player.repeat": "循环",
      "player.video": "音乐视频", "player.share": "分享卡片", "player.nowPlaying": "正在播放",
      "audio.stage": "3D 空间声场", "audio.mixer": "4总线混音器", "audio.mixit": "MixIt DJ 过渡",
      "audio.shazam": "听歌识曲", "audio.studio": "播放器工作室", "audio.eq": "均衡器",
      "common.save": "保存", "common.cancel": "取消", "common.close": "关闭", "common.reset": "重置",
      "common.apply": "应用", "common.preview": "预览", "common.copy": "复制图片", "common.savePng": "保存 PNG",
      "common.search": "搜索", "common.loading": "加载中…", "common.done": "完成", "common.delete": "删除",
      "common.enable": "启用", "common.presets": "预设", "common.searchAndPlay": "搜索并播放"
    },
    pt: {
      "nav.home": "Início", "nav.search": "Buscar", "nav.library": "Biblioteca", "nav.settings": "Configurações",
      "nav.recap": "Resumo", "nav.downloads": "Downloads",
      "player.play": "Reproduzir", "player.pause": "Pausar", "player.next": "Próxima", "player.prev": "Anterior",
      "player.lyrics": "Letras", "player.queue": "Fila", "player.shuffle": "Aleatório", "player.repeat": "Repetir",
      "player.video": "Videoclipe", "player.share": "Cartão", "player.nowPlaying": "Tocando agora",
      "audio.stage": "Palco 3D Espacial", "audio.mixer": "Mixer 4-Bus", "audio.mixit": "Transições MixIt",
      "audio.shazam": "Reconhecer Música", "audio.studio": "Estúdio do Player", "audio.eq": "Equalizador",
      "common.save": "Salvar", "common.cancel": "Cancelar", "common.close": "Fechar", "common.reset": "Redefinir",
      "common.apply": "Aplicar", "common.preview": "Prévia", "common.copy": "Copiar Imagem", "common.savePng": "Salvar PNG",
      "common.search": "Buscar", "common.loading": "Carregando…", "common.done": "Concluído", "common.delete": "Excluir",
      "common.enable": "Ativar", "common.presets": "Predefinições", "common.searchAndPlay": "Buscar e Tocar"
    },
    ru: {
      "nav.home": "Главная", "nav.search": "Поиск", "nav.library": "Медиатека", "nav.settings": "Настройки",
      "nav.recap": "Итоги", "nav.downloads": "Загрузки",
      "player.play": "Воспроизвести", "player.pause": "Пауза", "player.next": "Далее", "player.prev": "Назад",
      "player.lyrics": "Текст", "player.queue": "Очередь", "player.shuffle": "Перемешать", "player.repeat": "Повтор",
      "player.video": "Клип", "player.share": "Карточка", "player.nowPlaying": "Сейчас играет",
      "audio.stage": "3D Сцена", "audio.mixer": "4-Шинный Микшер", "audio.mixit": "MixIt DJ Переходы",
      "audio.shazam": "Распознать трек", "audio.studio": "Студия плеера", "audio.eq": "Эквалайзер",
      "common.save": "Сохранить", "common.cancel": "Отмена", "common.close": "Закрыть", "common.reset": "Сбросить",
      "common.apply": "Применить", "common.preview": "Предпросмотр", "common.copy": "Копировать", "common.savePng": "Сохранить PNG",
      "common.search": "Поиск", "common.loading": "Загрузка…", "common.done": "Готово", "common.delete": "Удалить",
      "common.enable": "Включить", "common.presets": "Пресеты", "common.searchAndPlay": "Найти и играть"
    },
    ar: {
      "nav.home": "الرئيسية", "nav.search": "بحث", "nav.library": "المكتبة", "nav.settings": "الإعدادات",
      "nav.recap": "الملخص", "nav.downloads": "التنزيلات",
      "player.play": "تشغيل", "player.pause": "إيقاف مؤقت", "player.next": "التالي", "player.prev": "السابق",
      "player.lyrics": "الكلمات", "player.queue": "قائمة الانتظار", "player.shuffle": "عشوائي", "player.repeat": "تكرار",
      "player.video": "فيديو موسيقي", "player.share": "بطاقة مشاركة", "player.nowPlaying": "قيد التشغيل",
      "audio.stage": "المسرح ثلاثي الأبعاد", "audio.mixer": "مازج 4 قنوات", "audio.mixit": "انتقالات MixIt DJ",
      "audio.shazam": "التعرف على الأغنية", "audio.studio": "استوديو المشغل", "audio.eq": "المعادل",
      "common.save": "حفظ", "common.cancel": "إلغاء", "common.close": "إغلاق", "common.reset": "إعادة ضبط",
      "common.apply": "تطبيق", "common.preview": "معاينة", "common.copy": "نسخ الصورة", "common.savePng": "حفظ PNG",
      "common.search": "بحث", "common.loading": "جارٍ التحميل…", "common.done": "تم", "common.delete": "حذف",
      "common.enable": "تفعيل", "common.presets": "الإعدادات المسبقة", "common.searchAndPlay": "بحث وتشغيل"
    }
  };

  let currentLang = "en";
  try {
    const stored = localStorage.getItem("mochy_lang");
    if (stored && I18N_DICTS[stored]) currentLang = stored;
  } catch (_) {}

  const MochyI18n = {
    t(key, fallback) {
      const dict = I18N_DICTS[currentLang] || I18N_DICTS.en;
      if (dict && Object.prototype.hasOwnProperty.call(dict, key)) return dict[key];
      if (Object.prototype.hasOwnProperty.call(I18N_DICTS.en, key)) return I18N_DICTS.en[key];
      return fallback !== undefined ? fallback : key;
    },
    getLang() {
      return currentLang;
    },
    setLang(code) {
      const next = I18N_DICTS[code] ? code : "en";
      currentLang = next;
      try { localStorage.setItem("mochy_lang", next); } catch (_) {}
      const meta = I18N_META.find((m) => m.code === next) || I18N_META[0];
      if (typeof document !== "undefined" && document.documentElement) {
        document.documentElement.lang = next === "hinglish" ? "en-IN" : next;
        document.documentElement.dir = meta.rtl ? "rtl" : "ltr";
      }
      MochyI18n.applyToDom();
      try {
        window.dispatchEvent(new CustomEvent("mochy:langchange", { detail: { code: next, meta } }));
      } catch (_) {}
      return next;
    },
    languages() {
      return I18N_META.map((m) => ({ ...m }));
    },
    applyToDom(root) {
      const scope = root || (typeof document !== "undefined" ? document : null);
      if (!scope) return;
      scope.querySelectorAll("[data-i18n]").forEach((el) => {
        const k = el.getAttribute("data-i18n");
        if (k) el.textContent = MochyI18n.t(k, el.textContent);
      });
      scope.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
        const k = el.getAttribute("data-i18n-placeholder");
        if (k) el.setAttribute("placeholder", MochyI18n.t(k, el.getAttribute("placeholder") || ""));
      });
      scope.querySelectorAll("[data-i18n-title]").forEach((el) => {
        const k = el.getAttribute("data-i18n-title");
        if (k) el.setAttribute("title", MochyI18n.t(k, el.getAttribute("title") || ""));
      });
    }
  };

  window.MochyI18n = MochyI18n;

  // --------------------------------------------------------------------------
  // Scoped Parity2 Styles
  // --------------------------------------------------------------------------
  function ensureParity2Styles() {
    if (typeof document === "undefined" || document.getElementById("mochy-parity2-styles")) return;
    const style = document.createElement("style");
    style.id = "mochy-parity2-styles";
    style.textContent = `
      .p2-modal { max-width: calc(100vw - 32px); max-height: calc(100vh - 44px); display: flex; flex-direction: column; overflow: hidden; }
      .p2-body { overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
      .p2-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .p2-between { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
      .p2-card { background: rgba(255,255,255,0.045); border: 1px solid rgba(255,255,255,0.09); border-radius: 12px; padding: 12px; }
      .p2-label { font-size: 11.5px; font-weight: 600; color: rgba(255,255,255,0.68); letter-spacing: 0.02em; }
      .p2-muted { font-size: 12px; color: rgba(255,255,255,0.55); }
      .p2-pills { display: flex; gap: 6px; flex-wrap: wrap; }
      .p2-pill { padding: 6px 11px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.06); color: rgba(255,255,255,0.88); font-size: 12px; font-weight: 600; cursor: pointer; transition: background 0.15s, border-color 0.15s; }
      .p2-pill:hover { background: rgba(255,255,255,0.13); }
      .p2-pill.active { background: rgba(255,255,255,0.24); border-color: rgba(255,255,255,0.55); color: #fff; }
      .p2-canvas-wrap { position: relative; border-radius: 12px; overflow: hidden; border: 1px solid rgba(255,255,255,0.11); background: #0c0c10; }
      .p2-slider-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .p2-slider-box { display: flex; flex-direction: column; gap: 4px; }
      .p2-slider-box input[type=range] { width: 100%; accent-color: #ff4d6d; }
      .p2-toggle { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; font-size: 13px; font-weight: 600; color: #fff; }
      .p2-toggle input { width: 16px; height: 16px; accent-color: #ff4d6d; cursor: pointer; }

      /* 4-Bus Mixer */
      .p2-mixer-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
      .p2-strip { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09); border-radius: 12px; padding: 10px 8px; display: flex; flex-direction: column; align-items: center; gap: 8px; }
      .p2-strip-title { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: rgba(255,255,255,0.85); text-align: center; }
      .p2-meter-fader { display: flex; align-items: center; justify-content: center; gap: 10px; height: 150px; }
      .p2-meters { display: flex; gap: 3px; height: 140px; align-items: flex-end; background: rgba(0,0,0,0.45); padding: 3px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.08); }
      .p2-meter-col { width: 8px; height: 100%; background: rgba(255,255,255,0.06); border-radius: 3px; position: relative; overflow: hidden; display: flex; align-items: flex-end; }
      .p2-meter-fill { width: 100%; height: 0%; background: linear-gradient(0deg, #22c55e 0%, #eab308 72%, #ef4444 96%); border-radius: 3px; transition: height 0.05s linear; }
      .p2-vfader { writing-mode: vertical-lr; direction: rtl; height: 140px; width: 22px; accent-color: #ff4d6d; cursor: pointer; }
      .p2-ms-btns { display: flex; gap: 5px; }
      .p2-ms-btn { width: 28px; height: 24px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.16); background: rgba(255,255,255,0.06); color: #fff; font-size: 11px; font-weight: 800; cursor: pointer; }
      .p2-ms-btn.mute-on { background: #ef4444; border-color: #f87171; }
      .p2-ms-btn.solo-on { background: #eab308; border-color: #fde047; color: #111; }
      .p2-dsp-code { width: 100%; min-height: 82px; background: rgba(0,0,0,0.42); border: 1px solid rgba(255,255,255,0.14); border-radius: 10px; color: #e2e8f0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; padding: 9px 10px; resize: vertical; outline: none; }

      /* MixIt */
      .p2-mixit-pair { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09); border-radius: 12px; padding: 11px; display: flex; flex-direction: column; gap: 9px; }
      .p2-mixit-tracks { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12.5px; font-weight: 600; }
      .p2-bpm-badge { font-size: 10.5px; padding: 2px 7px; border-radius: 999px; background: rgba(255,255,255,0.1); color: rgba(255,255,255,0.82); font-weight: 700; }

      /* Shazam */
      .p2-shazam-stage { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 10px 0; text-align: center; }
      .p2-shazam-result { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.14); border-radius: 12px; padding: 10px; }
      .p2-shazam-result img { width: 58px; height: 58px; border-radius: 8px; object-fit: cover; flex-shrink: 0; }

      /* Music Video Mode */
      .p2-video-wrap { position: absolute; inset: 0; z-index: 6; background: #000; border-radius: inherit; overflow: hidden; display: flex; align-items: center; justify-content: center; }
      .p2-video-el { width: 100%; height: 100%; object-fit: cover; }
      .p2-video-hud { position: absolute; top: 8px; right: 8px; display: flex; gap: 6px; opacity: 0; transition: opacity 0.2s; z-index: 7; }
      .p2-video-wrap:hover .p2-video-hud { opacity: 1; }
      .p2-video-btn { padding: 4px 9px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.22); background: rgba(0,0,0,0.68); color: #fff; font-size: 11px; font-weight: 600; cursor: pointer; }

      /* Share Card */
      .p2-share-grid { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 14px; align-items: start; }
      .p2-lyric-pick-list { max-height: 170px; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
      .p2-lyric-pick { text-align: left; padding: 6px 9px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.08); background: rgba(255,255,255,0.04); color: rgba(255,255,255,0.85); font-size: 12px; cursor: pointer; }
      .p2-lyric-pick.selected { background: rgba(255,77,109,0.25); border-color: rgba(255,77,109,0.7); color: #fff; }

      /* Recap Stories */
      .p2-stories-shell { position: relative; width: 390px; max-width: calc(100vw - 24px); height: 680px; max-height: calc(100vh - 36px); border-radius: 22px; overflow: hidden; background: #0c0c12; border: 1px solid rgba(255,255,255,0.16); box-shadow: 0 30px 90px rgba(0,0,0,0.75); display: flex; flex-direction: column; user-select: none; }
      .p2-story-bars { position: absolute; top: 12px; left: 12px; right: 12px; display: flex; gap: 5px; z-index: 10; }
      .p2-story-bar { flex: 1; height: 3px; border-radius: 99px; background: rgba(255,255,255,0.24); overflow: hidden; }
      .p2-story-bar-fill { height: 100%; width: 0%; background: #fff; }
      .p2-story-close { position: absolute; top: 24px; right: 14px; z-index: 12; width: 30px; height: 30px; border-radius: 50%; border: none; background: rgba(0,0,0,0.45); color: #fff; font-size: 14px; cursor: pointer; }
      .p2-story-body { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 48px 26px 30px; text-align: center; position: relative; z-index: 2; }
      .p2-story-tap-l, .p2-story-tap-r { position: absolute; top: 56px; bottom: 72px; width: 32%; z-index: 6; cursor: pointer; }
      .p2-story-tap-l { left: 0; }
      .p2-story-tap-r { right: 0; }
      .p2-receipt { width: 100%; background: #f8f6f0; color: #16161a; border-radius: 10px; padding: 14px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; text-align: left; box-shadow: 0 12px 32px rgba(0,0,0,0.35); }
      .p2-receipt-row { display: flex; justify-content: space-between; gap: 8px; font-size: 11.5px; padding: 4px 0; border-bottom: 1px dashed rgba(0,0,0,0.18); }

      /* iPod Classic Click Wheel */
      .p2-ipod-shell { width: 292px; margin: 0 auto; padding: 18px 18px 24px; border-radius: 28px; background: linear-gradient(145deg, #2b2c32, #17181d); border: 1px solid rgba(255,255,255,0.16); box-shadow: 0 24px 64px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.18); display: flex; flex-direction: column; align-items: center; gap: 20px; user-select: none; }
      .p2-ipod-lcd { width: 100%; height: 184px; border-radius: 10px; background: linear-gradient(180deg, #10141f, #090b12); border: 2px solid #09090c; padding: 10px; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; box-shadow: inset 0 2px 10px rgba(0,0,0,0.7); }
      .p2-ipod-wheel { position: relative; width: 186px; height: 186px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #2f3038, #1c1d22 72%); border: 1px solid rgba(255,255,255,0.14); box-shadow: inset 0 2px 8px rgba(255,255,255,0.07), 0 10px 24px rgba(0,0,0,0.45); touch-action: none; cursor: grab; }
      .p2-ipod-wheel.pulse { box-shadow: 0 0 0 3px rgba(255,77,109,0.38), inset 0 2px 8px rgba(255,255,255,0.12); }
      .p2-ipod-wbtn { position: absolute; background: none; border: none; color: rgba(255,255,255,0.82); font-size: 11px; font-weight: 800; letter-spacing: 0.06em; cursor: pointer; padding: 6px; }
      .p2-ipod-wbtn:hover { color: #fff; }
      .p2-ipod-wbtn.top { top: 8px; left: 50%; transform: translateX(-50%); }
      .p2-ipod-wbtn.bottom { bottom: 8px; left: 50%; transform: translateX(-50%); }
      .p2-ipod-wbtn.left { left: 8px; top: 50%; transform: translateY(-50%); }
      .p2-ipod-wbtn.right { right: 8px; top: 50%; transform: translateY(-50%); }
      .p2-ipod-center { position: absolute; top: 50%; left: 50%; width: 66px; height: 66px; transform: translate(-50%, -50%); border-radius: 50%; border: 1px solid rgba(255,255,255,0.18); background: radial-gradient(circle at 35% 30%, #3a3b44, #22232a); cursor: pointer; box-shadow: inset 0 1px 2px rgba(255,255,255,0.16); }
      .p2-ipod-center:active { transform: translate(-50%, -50%) scale(0.95); }

      /* Player Studio Runtime Classes */
      #full-player.fp-cover-squared .fp-cover-deck { border-radius: 4px !important; }
      #full-player.fp-cover-rounded .fp-cover-deck { border-radius: 22px !important; }
      #full-player.fp-cover-edge .fp-cover-deck { border-radius: 0 !important; box-shadow: none !important; }
      #full-player.fp-cover-vinyl .fp-cover-deck { border-radius: 50% !important; }
      #full-player.fp-backdrop-black { background: #000 !important; }
      #full-player.fp-backdrop-gradient { background: radial-gradient(circle at 20% 20%, rgba(255,77,109,0.34), rgba(14,14,22,0.98) 70%) !important; }
      #full-player.fp-backdrop-blur { backdrop-filter: blur(42px) saturate(1.4); background: rgba(12,12,18,0.72) !important; }
      #full-player.fp-style-lyrics .fp-left-column { max-width: 300px; }
      #full-player.fp-style-lyrics .fp-right-column { flex: 1.5; }
      .p2-studio-preview { border-radius: 14px; padding: 16px; border: 1px solid rgba(255,255,255,0.12); display: flex; flex-direction: column; align-items: center; gap: 10px; min-height: 185px; justify-content: center; transition: background 0.25s; }
    `;
    document.head.appendChild(style);
  }

  // --------------------------------------------------------------------------
  // 2. 3D Spatial Stage Modal (openStageModal)
  // --------------------------------------------------------------------------
  const STAGE_PRESETS = {
    studio: {
      label: "Studio",
      roomW: 6.5, roomD: 6.5, roomH: 3.0, damping: 0.62,
      listenerX: 0, listenerZ: 1.2, listenerYaw: 0,
      sources: [
        { id: "vocal", label: "Vocals", x: 0.0, y: 0.0, z: -1.6, gain: 1.05 },
        { id: "instruments", label: "Instruments", x: -1.8, y: 0.1, z: -1.1, gain: 0.92 },
        { id: "bass", label: "Bass", x: 1.8, y: -0.2, z: -1.1, gain: 0.95 },
        { id: "ambience", label: "Ambience", x: 0.0, y: 0.6, z: 1.8, gain: 0.55 }
      ]
    },
    concert: {
      label: "Concert Hall",
      roomW: 18.0, roomD: 20.0, roomH: 9.0, damping: 0.22,
      listenerX: 0, listenerZ: 4.5, listenerYaw: 0,
      sources: [
        { id: "vocal", label: "Vocals", x: 0.0, y: 0.6, z: -5.2, gain: 1.1 },
        { id: "instruments", label: "Instruments", x: -4.8, y: 0.4, z: -4.0, gain: 1.0 },
        { id: "bass", label: "Bass", x: 4.6, y: -0.3, z: -4.2, gain: 1.0 },
        { id: "ambience", label: "Ambience", x: 0.0, y: 2.5, z: 6.5, gain: 0.95 }
      ]
    },
    club: {
      label: "Intimate Club",
      roomW: 9.0, roomD: 9.5, roomH: 3.8, damping: 0.44,
      listenerX: 0, listenerZ: 1.8, listenerYaw: 0,
      sources: [
        { id: "vocal", label: "Vocals", x: 0.0, y: 0.2, z: -2.5, gain: 1.05 },
        { id: "instruments", label: "Instruments", x: -2.4, y: 0.1, z: -1.8, gain: 0.95 },
        { id: "bass", label: "Bass", x: 2.2, y: -0.4, z: -2.0, gain: 1.2 },
        { id: "ambience", label: "Ambience", x: -0.4, y: 0.9, z: 2.8, gain: 0.78 }
      ]
    },
    headphones: {
      label: "Headphones Wide",
      roomW: 10.0, roomD: 8.0, roomH: 4.0, damping: 0.3,
      listenerX: 0, listenerZ: 0.4, listenerYaw: 0,
      sources: [
        { id: "vocal", label: "Vocals", x: 0.0, y: 0.0, z: -1.8, gain: 1.0 },
        { id: "instruments", label: "Instruments", x: -3.8, y: 0.2, z: -0.3, gain: 1.05 },
        { id: "bass", label: "Bass", x: 3.8, y: -0.1, z: -0.3, gain: 1.05 },
        { id: "ambience", label: "Ambience", x: 0.0, y: 1.2, z: 2.6, gain: 0.85 }
      ]
    }
  };

  const STAGE_COLORS = {
    listener: "#ffffff",
    vocal: "#ff4d6d",
    instruments: "#38bdf8",
    bass: "#a855f7",
    ambience: "#22c55e"
  };

  function openStageModal(ctx) {
    const audio = ctx?.audio;
    const baseState =
      audio?.getStageState?.() ||
      ctx?.getSettings?.()?.prefs?.audioLab?.stage ||
      window.MochyAudioFX?.defaultStageState?.() ||
      { enabled: false, ...STAGE_PRESETS.studio };
    const st = JSON.parse(JSON.stringify(baseState));
    let selectedId = "vocal";
    let draggingId = null;

    const modal = openOverlayModal({
      id: "p2-stage-modal",
      title: MochyI18n.t("audio.stage", "3D Spatial Stage"),
      width: 580,
      bodyHtml: `
        <div class="p2-between">
          <label class="p2-toggle">
            <input type="checkbox" id="p2-stage-en" ${st.enabled ? "checked" : ""} />
            <span>${esc(MochyI18n.t("common.enable", "Enable"))} HRTF 3D Stage</span>
          </label>
          <div class="p2-pills" id="p2-stage-presets">
            ${Object.entries(STAGE_PRESETS)
              .map(([k, p]) => `<button class="p2-pill" data-stage-preset="${k}">${esc(p.label)}</button>`)
              .join("")}
          </div>
        </div>
        <div class="p2-canvas-wrap">
          <canvas id="p2-stage-canvas" width="530" height="310" style="width:100%;height:310px;display:block;cursor:crosshair;"></canvas>
        </div>
        <div class="p2-slider-grid p2-card">
          <div class="p2-slider-box">
            <div class="p2-between"><span class="p2-label">Room Width (W)</span><span class="p2-muted" id="p2-rw-val">${st.roomW.toFixed(1)}m</span></div>
            <input type="range" id="p2-rw" min="3" max="24" step="0.5" value="${st.roomW}" />
          </div>
          <div class="p2-slider-box">
            <div class="p2-between"><span class="p2-label">Room Depth (D)</span><span class="p2-muted" id="p2-rd-val">${st.roomD.toFixed(1)}m</span></div>
            <input type="range" id="p2-rd" min="3" max="24" step="0.5" value="${st.roomD}" />
          </div>
          <div class="p2-slider-box">
            <div class="p2-between"><span class="p2-label">Room Height (H)</span><span class="p2-muted" id="p2-rh-val">${st.roomH.toFixed(1)}m</span></div>
            <input type="range" id="p2-rh" min="2" max="14" step="0.5" value="${st.roomH}" />
          </div>
          <div class="p2-slider-box">
            <div class="p2-between"><span class="p2-label">Wall Damping</span><span class="p2-muted" id="p2-damp-val">${Math.round(st.damping * 100)}%</span></div>
            <input type="range" id="p2-damp" min="0" max="1" step="0.02" value="${st.damping}" />
          </div>
          <div class="p2-slider-box">
            <div class="p2-between"><span class="p2-label">Listener Yaw</span><span class="p2-muted" id="p2-yaw-val">${Math.round(st.listenerYaw || 0)}°</span></div>
            <input type="range" id="p2-yaw" min="-180" max="180" step="5" value="${st.listenerYaw || 0}" />
          </div>
          <div class="p2-slider-box">
            <div class="p2-between"><span class="p2-label" id="p2-node-gain-lbl">Selected Gain</span><span class="p2-muted" id="p2-node-gain-val">100%</span></div>
            <input type="range" id="p2-node-gain" min="0" max="1.6" step="0.05" value="1" />
          </div>
        </div>
        <div class="p2-between">
          <span class="p2-muted">Drag the Listener or Vocal / Instruments / Bass / Ambience nodes in the room.</span>
          <button class="pill-action-btn primary" id="p2-stage-done">${esc(MochyI18n.t("common.done", "Done"))}</button>
        </div>
      `
    });

    const canvas = document.getElementById("p2-stage-canvas");
    const c2d = canvas.getContext("2d");

    function commit() {
      if (audio?.setStageState) audio.setStageState(st);
      const settings = ctx?.getSettings?.();
      if (settings) {
        settings.prefs = settings.prefs || {};
        settings.prefs.audioLab = settings.prefs.audioLab || {};
        settings.prefs.audioLab.stage = JSON.parse(JSON.stringify(st));
        saveSettings(ctx);
      }
      draw();
    }

    function worldToCanvas(wx, wz) {
      const pad = 28;
      const w = canvas.width - pad * 2;
      const h = canvas.height - pad * 2;
      const nx = (wx + st.roomW / 2) / st.roomW;
      const nz = (wz + st.roomD / 2) / st.roomD;
      return { x: pad + nx * w, y: pad + nz * h };
    }

    function canvasToWorld(cx, cy) {
      const pad = 28;
      const w = canvas.width - pad * 2;
      const h = canvas.height - pad * 2;
      const nx = clamp((cx - pad) / w, 0, 1);
      const nz = clamp((cy - pad) / h, 0, 1);
      return {
        x: (nx - 0.5) * st.roomW,
        z: (nz - 0.5) * st.roomD
      };
    }

    function draw() {
      const W = canvas.width;
      const H = canvas.height;
      c2d.clearRect(0, 0, W, H);

      // Room background
      const grad = c2d.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.6);
      grad.addColorStop(0, "rgba(38,40,56,0.95)");
      grad.addColorStop(1, "rgba(11,11,16,1)");
      c2d.fillStyle = grad;
      c2d.fillRect(0, 0, W, H);

      // Grid lines
      const pad = 28;
      c2d.strokeStyle = "rgba(255,255,255,0.07)";
      c2d.lineWidth = 1;
      for (let i = 0; i <= 8; i++) {
        const gx = pad + ((W - pad * 2) * i) / 8;
        const gy = pad + ((H - pad * 2) * i) / 8;
        c2d.beginPath(); c2d.moveTo(gx, pad); c2d.lineTo(gx, H - pad); c2d.stroke();
        c2d.beginPath(); c2d.moveTo(pad, gy); c2d.lineTo(W - pad, gy); c2d.stroke();
      }

      // Room border
      c2d.strokeStyle = st.enabled ? "rgba(255,77,109,0.55)" : "rgba(255,255,255,0.2)";
      c2d.lineWidth = 2;
      c2d.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

      // Listener + orientation cone
      const lp = worldToCanvas(st.listenerX, st.listenerZ);
      const yawRad = ((st.listenerYaw || 0) * Math.PI) / 180;
      const dirX = Math.sin(yawRad);
      const dirY = -Math.cos(yawRad);

      // Acoustic rays from sources to listener
      for (const s of st.sources) {
        const sp = worldToCanvas(s.x, s.z);
        c2d.strokeStyle = (STAGE_COLORS[s.id] || "#fff") + "44";
        c2d.lineWidth = 1.5;
        c2d.setLineDash([4, 4]);
        c2d.beginPath();
        c2d.moveTo(sp.x, sp.y);
        c2d.lineTo(lp.x, lp.y);
        c2d.stroke();
        c2d.setLineDash([]);
      }

      // Listener field-of-hearing cone
      c2d.save();
      c2d.translate(lp.x, lp.y);
      c2d.rotate(yawRad);
      c2d.fillStyle = "rgba(255,255,255,0.09)";
      c2d.beginPath();
      c2d.moveTo(0, 0);
      c2d.arc(0, 0, 56, -Math.PI * 0.72, -Math.PI * 0.28);
      c2d.closePath();
      c2d.fill();
      c2d.restore();

      // Draw sources
      for (const s of st.sources) {
        const sp = worldToCanvas(s.x, s.z);
        const col = STAGE_COLORS[s.id] || "#38bdf8";
        const isSel = selectedId === s.id;
        c2d.beginPath();
        c2d.arc(sp.x, sp.y, isSel ? 15 : 12, 0, Math.PI * 2);
        c2d.fillStyle = col;
        c2d.fill();
        if (isSel) {
          c2d.strokeStyle = "#fff";
          c2d.lineWidth = 2.5;
          c2d.stroke();
        }
        c2d.fillStyle = "#fff";
        c2d.font = "600 11px Inter, system-ui, sans-serif";
        c2d.textAlign = "center";
        c2d.fillText(s.label, sp.x, sp.y - 18);
      }

      // Draw listener dot
      c2d.beginPath();
      c2d.arc(lp.x, lp.y, 13, 0, Math.PI * 2);
      c2d.fillStyle = "#ffffff";
      c2d.fill();
      c2d.strokeStyle = "#111";
      c2d.lineWidth = 2;
      c2d.stroke();
      // Nose indicator
      c2d.beginPath();
      c2d.moveTo(lp.x, lp.y);
      c2d.lineTo(lp.x + dirX * 19, lp.y + dirY * 19);
      c2d.strokeStyle = "#ff4d6d";
      c2d.lineWidth = 3;
      c2d.stroke();
      c2d.fillStyle = "rgba(255,255,255,0.85)";
      c2d.font = "700 10.5px Inter, system-ui, sans-serif";
      c2d.textAlign = "center";
      c2d.fillText("LISTENER", lp.x, lp.y + 24);
    }

    function syncSelectedUi() {
      const src = st.sources.find((s) => s.id === selectedId);
      const lbl = document.getElementById("p2-node-gain-lbl");
      const val = document.getElementById("p2-node-gain-val");
      const rng = document.getElementById("p2-node-gain");
      if (src && lbl && val && rng) {
        lbl.textContent = `${src.label} Gain`;
        val.textContent = `${Math.round((src.gain ?? 1) * 100)}%`;
        rng.value = String(src.gain ?? 1);
        rng.disabled = false;
      } else if (rng) {
        rng.disabled = true;
      }
    }

    function pointerPos(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * canvas.width,
        y: ((e.clientY - rect.top) / rect.height) * canvas.height
      };
    }

    canvas.addEventListener("pointerdown", (e) => {
      const pt = pointerPos(e);
      const lp = worldToCanvas(st.listenerX, st.listenerZ);
      if (Math.hypot(pt.x - lp.x, pt.y - lp.y) <= 20) {
        draggingId = "listener";
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      for (const s of st.sources) {
        const sp = worldToCanvas(s.x, s.z);
        if (Math.hypot(pt.x - sp.x, pt.y - sp.y) <= 20) {
          draggingId = s.id;
          selectedId = s.id;
          syncSelectedUi();
          canvas.setPointerCapture(e.pointerId);
          draw();
          return;
        }
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!draggingId) return;
      const pt = pointerPos(e);
      const w = canvasToWorld(pt.x, pt.y);
      if (draggingId === "listener") {
        st.listenerX = w.x;
        st.listenerZ = w.z;
      } else {
        const s = st.sources.find((x) => x.id === draggingId);
        if (s) {
          s.x = w.x;
          s.z = w.z;
        }
      }
      commit();
    });

    const endDrag = () => { draggingId = null; };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    document.getElementById("p2-stage-en").onchange = (e) => {
      st.enabled = e.target.checked;
      commit();
    };
    const bindSlider = (id, valId, fn) => {
      const el = document.getElementById(id);
      const vel = document.getElementById(valId);
      if (!el) return;
      el.oninput = () => {
        const text = fn(Number(el.value));
        if (vel) vel.textContent = text;
        commit();
      };
    };
    bindSlider("p2-rw", "p2-rw-val", (v) => { st.roomW = v; return `${v.toFixed(1)}m`; });
    bindSlider("p2-rd", "p2-rd-val", (v) => { st.roomD = v; return `${v.toFixed(1)}m`; });
    bindSlider("p2-rh", "p2-rh-val", (v) => { st.roomH = v; return `${v.toFixed(1)}m`; });
    bindSlider("p2-damp", "p2-damp-val", (v) => { st.damping = v; return `${Math.round(v * 100)}%`; });
    bindSlider("p2-yaw", "p2-yaw-val", (v) => { st.listenerYaw = v; return `${Math.round(v)}°`; });
    bindSlider("p2-node-gain", "p2-node-gain-val", (v) => {
      const s = st.sources.find((x) => x.id === selectedId);
      if (s) s.gain = v;
      return `${Math.round(v * 100)}%`;
    });

    document.querySelectorAll("[data-stage-preset]").forEach((btn) => {
      btn.onclick = () => {
        const p = STAGE_PRESETS[btn.dataset.stagePreset];
        if (!p) return;
        st.enabled = true;
        st.roomW = p.roomW;
        st.roomD = p.roomD;
        st.roomH = p.roomH;
        st.damping = p.damping;
        st.listenerX = p.listenerX;
        st.listenerZ = p.listenerZ;
        st.listenerYaw = p.listenerYaw;
        st.sources = JSON.parse(JSON.stringify(p.sources));
        document.getElementById("p2-stage-en").checked = true;
        document.getElementById("p2-rw").value = st.roomW;
        document.getElementById("p2-rd").value = st.roomD;
        document.getElementById("p2-rh").value = st.roomH;
        document.getElementById("p2-damp").value = st.damping;
        document.getElementById("p2-yaw").value = st.listenerYaw;
        document.getElementById("p2-rw-val").textContent = `${st.roomW.toFixed(1)}m`;
        document.getElementById("p2-rd-val").textContent = `${st.roomD.toFixed(1)}m`;
        document.getElementById("p2-rh-val").textContent = `${st.roomH.toFixed(1)}m`;
        document.getElementById("p2-damp-val").textContent = `${Math.round(st.damping * 100)}%`;
        document.getElementById("p2-yaw-val").textContent = `${Math.round(st.listenerYaw)}°`;
        syncSelectedUi();
        commit();
      };
    });

    document.getElementById("p2-stage-done").onclick = modal.close;
    syncSelectedUi();
    draw();
    return modal;
  }

  // --------------------------------------------------------------------------
  // 3. 4-Bus Mixer & Sandboxed Custom DSP Script Modal (openMixerModal)
  // --------------------------------------------------------------------------
  const DSP_PRESETS = {
    warmTube: { label: "Warm Tube", expr: "f < 180 ? 3.5 : (f > 6000 ? -1.8 : 0.6 * sin(log10(f) * 2))" },
    vocalAir: { label: "Vocal + Air", expr: "(f >= 1000 && f <= 4000 ? 3.2 : 0) + (f >= 8000 ? 2.4 : 0) - (f < 100 ? 1.5 : 0)" },
    subPunch: { label: "Sub Punch", expr: "f <= 62 ? 5.5 : (f <= 125 ? 3.2 : (f >= 4000 ? 1.5 : 0))" },
    lofiRadio: { label: "Lo-Fi Radio", expr: "(f < 250 || f > 4000) ? -9.5 : 2.5" },
    flat: { label: "Flat", expr: "0" }
  };

  // Safe sandboxed math expression evaluator (no access to window/document/globalThis)
  function evalSandboxedDspExpr(expr, freqHz) {
    const clean = String(expr || "0").trim();
    if (!clean) return 0;
    // Allowlist tokens: numbers, f, math functions, operators, ternary, parens, whitespace
    const stripped = clean.replace(/\b(sin|cos|tan|abs|min|max|pow|sqrt|exp|log10|log2|log|round|floor|ceil|clamp|PI|E|f)\b/g, "");
    if (/[^0-9+\-*/()?:<>=!&|.,\s]/.test(stripped)) {
      throw new Error("Unsupported token in DSP expression");
    }
    const fn = new Function(
      "f", "sin", "cos", "tan", "abs", "min", "max", "pow", "sqrt", "exp", "log10", "log2", "log", "round", "floor", "ceil", "clamp", "PI", "E",
      `"use strict"; return (${clean});`
    );
    const val = Number(
      fn(
        freqHz, Math.sin, Math.cos, Math.tan, Math.abs, Math.min, Math.max, Math.pow,
        Math.sqrt, Math.exp, Math.log10, Math.log2, Math.log, Math.round, Math.floor, Math.ceil,
        clamp, Math.PI, Math.E
      )
    );
    return isFinite(val) ? clamp(val, -15, 15) : 0;
  }

  function openMixerModal(ctx) {
    const audio = ctx?.audio;
    const base =
      audio?.getMixerState?.() ||
      ctx?.getSettings?.()?.prefs?.audioLab?.mixer ||
      window.MochyAudioFX?.defaultMixerState?.() || {
        enabled: false,
        buses: [
          { id: "master", label: "Master", gainDb: 0, pan: 0, muted: false, solo: false },
          { id: "bass", label: "Bass (<180Hz)", gainDb: 0, pan: 0, muted: false, solo: false },
          { id: "mids", label: "Mids (180-3.5k)", gainDb: 0, pan: 0, muted: false, solo: false },
          { id: "highs", label: "Highs (>3.5kHz)", gainDb: 0, pan: 0, muted: false, solo: false }
        ]
      };
    const st = JSON.parse(JSON.stringify(base));
    const savedExpr = ctx?.getSettings?.()?.prefs?.audioLab?.dspScript || DSP_PRESETS.warmTube.expr;
    let rafId = 0;

    const modal = openOverlayModal({
      id: "p2-mixer-modal",
      title: MochyI18n.t("audio.mixer", "4-Bus Mixer & Custom DSP"),
      width: 620,
      onClose: () => {
        if (rafId) cancelAnimationFrame(rafId);
      },
      bodyHtml: `
        <div class="p2-between">
          <label class="p2-toggle">
            <input type="checkbox" id="p2-mix-en" ${st.enabled ? "checked" : ""} />
            <span>${esc(MochyI18n.t("common.enable", "Enable"))} 4-Bus Stereo Mixer</span>
          </label>
          <button class="p2-pill" id="p2-mix-reset">${esc(MochyI18n.t("common.reset", "Reset"))} Faders</button>
        </div>
        <div class="p2-mixer-grid">
          ${st.buses
            .map(
              (b) => `
              <div class="p2-strip" data-bus="${esc(b.id)}">
                <div class="p2-strip-title">${esc(b.label || b.id)}</div>
                <div class="p2-meter-fader">
                  <div class="p2-meters">
                    <div class="p2-meter-col"><div class="p2-meter-fill" id="p2-m-${esc(b.id)}-l"></div></div>
                    <div class="p2-meter-col"><div class="p2-meter-fill" id="p2-m-${esc(b.id)}-r"></div></div>
                  </div>
                  <input class="p2-vfader" type="range" min="-24" max="12" step="0.5" value="${b.gainDb}" data-bus-gain="${esc(b.id)}" />
                </div>
                <div class="p2-muted" id="p2-gval-${esc(b.id)}">${b.gainDb >= 0 ? "+" : ""}${Number(b.gainDb).toFixed(1)} dB</div>
                <div style="width:100%;">
                  <div class="p2-between" style="font-size:10px;color:rgba(255,255,255,0.5);"><span>L</span><span id="p2-pval-${esc(b.id)}">C</span><span>R</span></div>
                  <input type="range" min="-1" max="1" step="0.05" value="${b.pan}" data-bus-pan="${esc(b.id)}" style="width:100%;accent-color:#38bdf8;" />
                </div>
                <div class="p2-ms-btns">
                  <button class="p2-ms-btn ${b.muted ? "mute-on" : ""}" data-bus-mute="${esc(b.id)}" title="Mute">M</button>
                  ${b.id !== "master" ? `<button class="p2-ms-btn ${b.solo ? "solo-on" : ""}" data-bus-solo="${esc(b.id)}" title="Solo">S</button>` : ""}
                </div>
              </div>
            `
            )
            .join("")}
        </div>
        <div class="p2-card" style="display:flex;flex-direction:column;gap:8px;">
          <div class="p2-between">
            <span class="p2-label">Custom DSP / Liveprog EQ Expression (variable: <code>f</code> in Hz)</span>
            <div class="p2-pills">
              ${Object.entries(DSP_PRESETS)
                .map(([k, p]) => `<button class="p2-pill" data-dsp-preset="${k}">${esc(p.label)}</button>`)
                .join("")}
            </div>
          </div>
          <textarea class="p2-dsp-code" id="p2-dsp-expr" spellcheck="false">${esc(savedExpr)}</textarea>
          <div class="p2-between">
            <span class="p2-muted" id="p2-dsp-status">Evaluates gain (dB) across 10 EQ bands (31Hz–16kHz).</span>
            <button class="pill-action-btn primary" id="p2-dsp-apply">${esc(MochyI18n.t("common.apply", "Apply"))} DSP</button>
          </div>
        </div>
      `
    });

    function commit() {
      if (audio?.setMixerState) audio.setMixerState(st);
      const settings = ctx?.getSettings?.();
      if (settings) {
        settings.prefs = settings.prefs || {};
        settings.prefs.audioLab = settings.prefs.audioLab || {};
        settings.prefs.audioLab.mixer = JSON.parse(JSON.stringify(st));
        saveSettings(ctx);
      }
    }

    function panLabel(v) {
      if (Math.abs(v) < 0.04) return "C";
      return v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`;
    }

    document.getElementById("p2-mix-en").onchange = (e) => {
      st.enabled = e.target.checked;
      commit();
    };

    document.getElementById("p2-mix-reset").onclick = () => {
      for (const b of st.buses) {
        b.gainDb = 0;
        b.pan = 0;
        b.muted = false;
        b.solo = false;
      }
      modal.root.querySelectorAll("[data-bus-gain]").forEach((el) => {
        el.value = "0";
        const lbl = document.getElementById(`p2-gval-${el.dataset.busGain}`);
        if (lbl) lbl.textContent = "+0.0 dB";
      });
      modal.root.querySelectorAll("[data-bus-pan]").forEach((el) => {
        el.value = "0";
        const lbl = document.getElementById(`p2-pval-${el.dataset.busPan}`);
        if (lbl) lbl.textContent = "C";
      });
      modal.root.querySelectorAll(".p2-ms-btn").forEach((b) => b.classList.remove("mute-on", "solo-on"));
      commit();
    };

    modal.root.querySelectorAll("[data-bus-gain]").forEach((el) => {
      el.oninput = () => {
        const b = st.buses.find((x) => x.id === el.dataset.busGain);
        if (!b) return;
        b.gainDb = Number(el.value);
        const lbl = document.getElementById(`p2-gval-${b.id}`);
        if (lbl) lbl.textContent = `${b.gainDb >= 0 ? "+" : ""}${b.gainDb.toFixed(1)} dB`;
        commit();
      };
    });

    modal.root.querySelectorAll("[data-bus-pan]").forEach((el) => {
      const lbl = document.getElementById(`p2-pval-${el.dataset.busPan}`);
      if (lbl) lbl.textContent = panLabel(Number(el.value));
      el.oninput = () => {
        const b = st.buses.find((x) => x.id === el.dataset.busPan);
        if (!b) return;
        b.pan = Number(el.value);
        if (lbl) lbl.textContent = panLabel(b.pan);
        commit();
      };
    });

    modal.root.querySelectorAll("[data-bus-mute]").forEach((btn) => {
      btn.onclick = () => {
        const b = st.buses.find((x) => x.id === btn.dataset.busMute);
        if (!b) return;
        b.muted = !b.muted;
        btn.classList.toggle("mute-on", b.muted);
        commit();
      };
    });

    modal.root.querySelectorAll("[data-bus-solo]").forEach((btn) => {
      btn.onclick = () => {
        const b = st.buses.find((x) => x.id === btn.dataset.busSolo);
        if (!b) return;
        b.solo = !b.solo;
        btn.classList.toggle("solo-on", b.solo);
        commit();
      };
    });

    // DSP preset buttons & apply
    const exprEl = document.getElementById("p2-dsp-expr");
    const statusEl = document.getElementById("p2-dsp-status");
    modal.root.querySelectorAll("[data-dsp-preset]").forEach((btn) => {
      btn.onclick = () => {
        const p = DSP_PRESETS[btn.dataset.dspPreset];
        if (p && exprEl) exprEl.value = p.expr;
      };
    });

    document.getElementById("p2-dsp-apply").onclick = () => {
      const expr = exprEl.value.trim();
      const freqs = window.MochyAudioFX?.EQ_FREQUENCIES || [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
      try {
        const nodes = freqs.map((freq) => ({
          freq,
          gain: Math.round(evalSandboxedDspExpr(expr, freq) * 10) / 10,
          q: 1.41,
          type: "PK",
          enabled: true
        }));
        const settings = ctx?.getSettings?.();
        if (settings) {
          settings.prefs = settings.prefs || {};
          settings.prefs.audioLab = settings.prefs.audioLab || window.MochyAudioFX?.defaultAudioLabState?.() || {};
          settings.prefs.audioLab.eq = {
            ...(settings.prefs.audioLab.eq || {}),
            enabled: true,
            presetId: "custom_dsp",
            nodes
          };
          settings.prefs.audioLab.dspScript = expr;
          if (audio?.updateLabState) audio.updateLabState(settings.prefs.audioLab);
          saveSettings(ctx);
        } else if (audio?.updateLabState) {
          audio.updateLabState({ eq: { enabled: true, nodes, preamp: 0, autoPreamp: true } });
        }
        statusEl.textContent = `Applied: ${nodes.map((n) => `${n.freq >= 1000 ? n.freq / 1000 + "k" : n.freq}:${n.gain > 0 ? "+" : ""}${n.gain}`).join("  ")}`;
      } catch (err) {
        statusEl.textContent = `DSP Error: ${err?.message || err}`;
      }
    };

    // Live stereo meter animation loop
    const dbToPct = (db) => clamp(((db + 60) / 60) * 100, 0, 100);
    function tickMeters() {
      const meters = audio?.getMixerMeters?.();
      if (meters) {
        for (const id of ["master", "bass", "mids", "highs"]) {
          const m = meters[id];
          if (!m) continue;
          const elL = document.getElementById(`p2-m-${id}-l`);
          const elR = document.getElementById(`p2-m-${id}-r`);
          if (elL) elL.style.height = `${dbToPct(m.rmsDbL).toFixed(1)}%`;
          if (elR) elR.style.height = `${dbToPct(m.rmsDbR).toFixed(1)}%`;
        }
      }
      rafId = requestAnimationFrame(tickMeters);
    }
    rafId = requestAnimationFrame(tickMeters);

    return modal;
  }

  // --------------------------------------------------------------------------
  // 4. MixIt Dual-Waveform DJ Transition Editor (openMixItModal)
  // --------------------------------------------------------------------------
  const MIXIT_EFFECTS = [
    { id: "crossfade", label: "Crossfade" },
    { id: "lowpass", label: "Low-Pass" },
    { id: "highpass", label: "High-Pass" },
    { id: "echo", label: "Echo" },
    { id: "reverb", label: "Reverb" },
    { id: "tapestop", label: "Tape Stop" },
    { id: "backspin", label: "Backspin" }
  ];

  function hashSeed(str) {
    let h = 2166136261;
    const s = String(str || "mochy");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function estimateBpm(song) {
    if (song?.bpm && isFinite(song.bpm)) return Math.round(song.bpm);
    const h = hashSeed(song?.id || song?.title || "");
    return 86 + (h % 56); // 86–141 BPM realistic range
  }

  function drawDualWaveform(canvas, songA, songB, durationSec, effect) {
    const c = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    c.clearRect(0, 0, W, H);
    c.fillStyle = "#0d0e14";
    c.fillRect(0, 0, W, H);

    const overlapFrac = clamp(durationSec / 12, 0.12, 0.52);
    const overlapW = W * overlapFrac;
    const midStart = (W - overlapW) / 2;
    const midEnd = midStart + overlapW;

    // Overlap highlight
    c.fillStyle = "rgba(255,77,109,0.12)";
    c.fillRect(midStart, 0, overlapW, H);

    let seedA = hashSeed(songA?.id || songA?.title || "A");
    let seedB = hashSeed(songB?.id || songB?.title || "B");
    const bars = 92;
    const bw = W / bars;

    for (let i = 0; i < bars; i++) {
      const x = i * bw;
      seedA = (seedA * 1664525 + 1013904223) >>> 0;
      seedB = (seedB * 1664525 + 1013904223) >>> 0;
      const ampA = 0.25 + ((seedA & 1023) / 1023) * 0.72;
      const ampB = 0.25 + ((seedB & 1023) / 1023) * 0.72;

      // Track A (top half, fades out across overlap)
      if (x <= midEnd) {
        const fade = x < midStart ? 1 : Math.max(0.08, 1 - (x - midStart) / overlapW);
        const bh = ampA * (H * 0.42) * fade;
        c.fillStyle = "rgba(56, 189, 248, 0.85)";
        c.fillRect(x + 1, H * 0.48 - bh, Math.max(1.5, bw - 2), bh);
      }

      // Track B (bottom half, fades in across overlap)
      if (x >= midStart) {
        const fade = x > midEnd ? 1 : Math.max(0.08, (x - midStart) / overlapW);
        const bh = ampB * (H * 0.42) * fade;
        c.fillStyle = "rgba(255, 77, 109, 0.88)";
        c.fillRect(x + 1, H * 0.52, Math.max(1.5, bw - 2), bh);
      }
    }

    // Center divider & effect label
    c.strokeStyle = "rgba(255,255,255,0.12)";
    c.beginPath();
    c.moveTo(0, H / 2);
    c.lineTo(W, H / 2);
    c.stroke();

    c.fillStyle = "rgba(255,255,255,0.86)";
    c.font = "700 10.5px Inter, system-ui, sans-serif";
    c.textAlign = "center";
    c.fillText(`${String(effect || "crossfade").toUpperCase()} • ${Number(durationSec).toFixed(1)}s`, W / 2, 13);
  }

  async function openMixItModal(playlist, songs, ctx) {
    const list = Array.isArray(songs) ? songs : [];
    const invoke = getInvoke(ctx);
    let savedMap = {};
    try {
      const res = await invoke("lib_get_transitions");
      if (res && typeof res === "object") savedMap = res;
    } catch (_) {}

    const pairs = [];
    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i];
      const b = list[i + 1];
      const key = `${playlist?.id || "queue"}:${a.id}:${b.id}`;
      const existing = savedMap[key] || { effect: "crossfade", durationSec: 4.0 };
      pairs.push({
        index: i,
        key,
        a,
        b,
        bpmA: estimateBpm(a),
        bpmB: estimateBpm(b),
        effect: existing.effect || "crossfade",
        durationSec: clamp(existing.durationSec ?? 4.0, 1.0, 10.0)
      });
    }

    const modal = openOverlayModal({
      id: "p2-mixit-modal",
      title: `${MochyI18n.t("audio.mixit", "MixIt DJ Transitions")}${playlist?.name ? ` — ${playlist.name}` : ""}`,
      width: 640,
      bodyHtml: pairs.length
        ? `
          <div class="p2-muted">Customize beat-matched DJ transitions between consecutive tracks.</div>
          <div style="display:flex;flex-direction:column;gap:10px;" id="p2-mixit-list">
            ${pairs
              .map(
                (p) => `
                <div class="p2-mixit-pair" data-pair-idx="${p.index}">
                  <div class="p2-mixit-tracks">
                    <span style="color:#38bdf8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:44%;">1. ${esc(p.a.title || "Track A")}</span>
                    <span class="p2-bpm-badge">${p.bpmA} → ${p.bpmB} BPM</span>
                    <span style="color:#ff4d6d;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:44%;">2. ${esc(p.b.title || "Track B")}</span>
                  </div>
                  <canvas class="p2-mixit-wave" data-wave-idx="${p.index}" width="570" height="68" style="width:100%;height:68px;border-radius:8px;display:block;"></canvas>
                  <div class="p2-between">
                    <div class="p2-row">
                      <select class="ms-input" data-eff-idx="${p.index}" style="width:auto;padding:5px 10px;font-size:12px;">
                        ${MIXIT_EFFECTS.map((ef) => `<option value="${ef.id}" ${p.effect === ef.id ? "selected" : ""}>${esc(ef.label)}</option>`).join("")}
                      </select>
                      <label class="p2-muted" style="display:flex;align-items:center;gap:6px;">
                        Overlap
                        <input type="range" min="1" max="10" step="0.5" value="${p.durationSec}" data-dur-idx="${p.index}" style="width:95px;accent-color:#ff4d6d;" />
                        <span data-durlbl-idx="${p.index}">${p.durationSec.toFixed(1)}s</span>
                      </label>
                    </div>
                    <div class="p2-row">
                      <button class="p2-pill" data-prev-idx="${p.index}">${esc(MochyI18n.t("common.preview", "Preview"))}</button>
                      <button class="p2-pill active" data-save-idx="${p.index}">${esc(MochyI18n.t("common.save", "Save"))}</button>
                    </div>
                  </div>
                </div>
              `
              )
              .join("")}
          </div>
        `
        : `<div class="p2-card p2-muted">Add at least 2 songs to a playlist or queue to configure MixIt DJ transitions.</div>`
    });

    for (const p of pairs) {
      const cv = modal.root.querySelector(`[data-wave-idx="${p.index}"]`);
      if (cv) drawDualWaveform(cv, p.a, p.b, p.durationSec, p.effect);

      const effEl = modal.root.querySelector(`[data-eff-idx="${p.index}"]`);
      const durEl = modal.root.querySelector(`[data-dur-idx="${p.index}"]`);
      const durLbl = modal.root.querySelector(`[data-durlbl-idx="${p.index}"]`);
      const prevBtn = modal.root.querySelector(`[data-prev-idx="${p.index}"]`);
      const saveBtn = modal.root.querySelector(`[data-save-idx="${p.index}"]`);

      if (effEl) {
        effEl.onchange = () => {
          p.effect = effEl.value;
          if (cv) drawDualWaveform(cv, p.a, p.b, p.durationSec, p.effect);
        };
      }
      if (durEl) {
        durEl.oninput = () => {
          p.durationSec = Number(durEl.value);
          if (durLbl) durLbl.textContent = `${p.durationSec.toFixed(1)}s`;
          if (cv) drawDualWaveform(cv, p.a, p.b, p.durationSec, p.effect);
        };
      }
      if (prevBtn) {
        prevBtn.onclick = async () => {
          prevBtn.textContent = "Playing…";
          prevBtn.disabled = true;
          try {
            await ctx?.audio?.triggerTransitionFx?.(p.effect, Math.min(p.durationSec, 3.5));
          } finally {
            prevBtn.textContent = MochyI18n.t("common.preview", "Preview");
            prevBtn.disabled = false;
          }
        };
      }
      if (saveBtn) {
        saveBtn.onclick = async () => {
          saveBtn.textContent = "Saving…";
          try {
            await invoke("lib_set_transition", {
              key: p.key,
              transition: { effect: p.effect, durationSec: p.durationSec }
            });
            saveBtn.textContent = "Saved ✓";
            setTimeout(() => { saveBtn.textContent = MochyI18n.t("common.save", "Save"); }, 1400);
          } catch (err) {
            saveBtn.textContent = "Error";
            ctx?.showError?.(String(err?.message || err));
          }
        };
      }
    }

    return modal;
  }

  // --------------------------------------------------------------------------
  // 5. Shazam Mic Song Recognition Modal (openShazamModal)
  // --------------------------------------------------------------------------
  function crc32Bytes(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc ^= bytes[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  // In-place radix-2 Cooley-Tukey FFT
  function fftRadix2(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      const wlenRe = Math.cos(ang);
      const wlenIm = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let wRe = 1;
        let wIm = 0;
        const half = len >> 1;
        for (let j = 0; j < half; j++) {
          const uRe = re[i + j];
          const uIm = im[i + j];
          const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
          const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
          re[i + j] = uRe + vRe;
          im[i + j] = uIm + vIm;
          re[i + j + half] = uRe - vRe;
          im[i + j + half] = uIm - vIm;
          const nextWRe = wRe * wlenRe - wIm * wlenIm;
          wIm = wRe * wlenIm + wIm * wlenRe;
          wRe = nextWRe;
        }
      }
    }
  }

  function resampleMonoTo16k(samples, srcRate) {
    const targetRate = 16000;
    if (srcRate === targetRate) return samples;
    const ratio = srcRate / targetRate;
    const outLen = Math.floor(samples.length / ratio);
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = samples[idx] || 0;
      const s1 = samples[Math.min(samples.length - 1, idx + 1)] || 0;
      out[i] = s0 + (s1 - s0) * frac;
    }
    return out;
  }

  function buildShazamSignatureUri(pcm16k) {
    const fftSize = 2048;
    const hop = 512;
    const sampleRate = 16000;
    const bands = [
      { id: 0x60030040, lo: 250, hi: 520, peaks: [] },
      { id: 0x60030041, lo: 520, hi: 1450, peaks: [] },
      { id: 0x60030042, lo: 1450, hi: 3500, peaks: [] },
      { id: 0x60030043, lo: 3500, hi: 5500, peaks: [] }
    ];

    const hann = new Float32Array(fftSize);
    for (let i = 0; i < fftSize; i++) hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));

    const re = new Float32Array(fftSize);
    const im = new Float32Array(fftSize);
    const numFrames = Math.max(1, Math.floor((pcm16k.length - fftSize) / hop));
    const hzPerBin = sampleRate / fftSize;

    for (let f = 0; f < numFrames; f++) {
      const offset = f * hop;
      for (let i = 0; i < fftSize; i++) {
        re[i] = (pcm16k[offset + i] || 0) * hann[i];
        im[i] = 0;
      }
      fftRadix2(re, im);

      for (const band of bands) {
        const bLo = Math.max(1, Math.floor(band.lo / hzPerBin));
        const bHi = Math.min(fftSize / 2 - 1, Math.ceil(band.hi / hzPerBin));
        let maxMag = 0;
        let maxBin = bLo;
        for (let b = bLo; b <= bHi; b++) {
          const mag = re[b] * re[b] + im[b] * im[b];
          if (mag > maxMag) {
            maxMag = mag;
            maxBin = b;
          }
        }
        const magDb = Math.max(0, Math.min(65535, Math.round(Math.log10(1 + maxMag * 1000) * 1400)));
        if (magDb > 800) {
          band.peaks.push({ pass: f, mag: magDb, bin: Math.round(maxBin * 64) });
        }
      }
    }

    // Serialize Shazam-compatible binary signature container
    const bodyChunks = [];
    for (const band of bands) {
      const arr = [];
      let prevPass = 0;
      for (const pk of band.peaks.slice(0, 240)) {
        const delta = Math.max(0, pk.pass - prevPass);
        prevPass = pk.pass;
        if (delta >= 255) {
          arr.push(255, pk.pass & 0xff, (pk.pass >> 8) & 0xff, (pk.pass >> 16) & 0xff, (pk.pass >> 24) & 0xff);
        } else {
          arr.push(delta & 0xff);
        }
        arr.push(pk.mag & 0xff, (pk.mag >> 8) & 0xff, pk.bin & 0xff, (pk.bin >> 8) & 0xff);
      }
      if (!arr.length) continue;
      while (arr.length % 4 !== 0) arr.push(0);
      const chunkBuf = new Uint8Array(8 + arr.length);
      const dv = new DataView(chunkBuf.buffer);
      dv.setUint32(0, band.id, true);
      dv.setUint32(4, arr.length, true);
      chunkBuf.set(arr, 8);
      bodyChunks.push(chunkBuf);
    }

    const bodyLen = bodyChunks.reduce((s, c) => s + c.length, 0);
    const totalLen = 48 + 8 + bodyLen;
    const full = new Uint8Array(totalLen);
    const hdr = new DataView(full.buffer);
    hdr.setUint32(0, 0xcafe2580, true); // Shazam signature magic
    hdr.setUint32(8, totalLen - 48, true);
    hdr.setUint32(12, 0x94119c00, true); // Signature version
    hdr.setUint32(28, (3 << 27), true); // 16kHz sample rate ID
    hdr.setUint32(36, pcm16k.length, true);
    hdr.setUint32(40, (15 << 19) + 0x40000, true);
    hdr.setUint32(48, 0x40000000, true);
    hdr.setUint32(52, bodyLen, true);

    let cursor = 56;
    for (const c of bodyChunks) {
      full.set(c, cursor);
      cursor += c.length;
    }
    hdr.setUint32(4, crc32Bytes(full.subarray(8)), true);

    let bin = "";
    for (let i = 0; i < full.length; i++) bin += String.fromCharCode(full[i]);
    return `data:audio/vnd.shazam.sig;base64,${btoa(bin)}`;
  }

  function openShazamModal(ctx) {
    const invoke = getInvoke(ctx);
    let stream = null;
    let recCtx = null;
    let rafId = 0;
    let aborted = false;

    const cleanupAudio = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      if (stream) {
        stream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} });
        stream = null;
      }
      if (recCtx) {
        try { recCtx.close(); } catch (_) {}
        recCtx = null;
      }
    };

    const modal = openOverlayModal({
      id: "p2-shazam-modal",
      title: MochyI18n.t("audio.shazam", "Recognize Song"),
      width: 440,
      onClose: () => {
        aborted = true;
        cleanupAudio();
      },
      bodyHtml: `
        <div class="p2-shazam-stage">
          <canvas id="p2-shazam-radar" width="220" height="220" style="width:180px;height:180px;"></canvas>
          <div id="p2-shazam-status" style="font-size:14px;font-weight:700;">Tap Start to listen via microphone (6s)</div>
          <div class="p2-muted" id="p2-shazam-sub">Computes a local spectral peak constellation signature and queries Shazam.</div>
          <div id="p2-shazam-result" style="width:100%;"></div>
          <div class="p2-row" style="justify-content:center;">
            <button class="pill-action-btn primary" id="p2-shazam-start">Start Listening</button>
            <button class="pill-action-btn secondary" id="p2-shazam-cancel">${esc(MochyI18n.t("common.close", "Close"))}</button>
          </div>
        </div>
      `
    });

    const radar = document.getElementById("p2-shazam-radar");
    const r2d = radar.getContext("2d");
    const statusEl = document.getElementById("p2-shazam-status");
    const subEl = document.getElementById("p2-shazam-sub");
    const resEl = document.getElementById("p2-shazam-result");
    const startBtn = document.getElementById("p2-shazam-start");

    let pulseLevel = 0;
    let listening = false;

    function drawRadar(ts) {
      const W = radar.width;
      const H = radar.height;
      r2d.clearRect(0, 0, W, H);
      const t = (ts || 0) * 0.002;
      const cx = W / 2;
      const cy = H / 2;

      for (let i = 0; i < 3; i++) {
        const phase = (t + i * 0.33) % 1;
        const rad = listening ? 34 + phase * 68 + pulseLevel * 18 : 42 + i * 18;
        r2d.beginPath();
        r2d.arc(cx, cy, rad, 0, Math.PI * 2);
        r2d.strokeStyle = listening ? `rgba(56, 189, 248, ${(1 - phase) * 0.7})` : "rgba(255,255,255,0.1)";
        r2d.lineWidth = 2.5;
        r2d.stroke();
      }

      const grad = r2d.createLinearGradient(cx - 36, cy - 36, cx + 36, cy + 36);
      grad.addColorStop(0, "#38bdf8");
      grad.addColorStop(1, "#6366f1");
      r2d.beginPath();
      r2d.arc(cx, cy, 36 + pulseLevel * 10, 0, Math.PI * 2);
      r2d.fillStyle = grad;
      r2d.fill();

      r2d.fillStyle = "#fff";
      r2d.font = "800 22px Inter, system-ui, sans-serif";
      r2d.textAlign = "center";
      r2d.textBaseline = "middle";
      r2d.fillText("S", cx, cy + 1);

      rafId = requestAnimationFrame(drawRadar);
    }
    rafId = requestAnimationFrame(drawRadar);

    async function runListen() {
      resEl.innerHTML = "";
      startBtn.disabled = true;
      listening = true;
      statusEl.textContent = "Requesting microphone…";
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Microphone API is unavailable in this webview.");
        }
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        });
        const AC = window.AudioContext || window.webkitAudioContext;
        recCtx = new AC();
        const src = recCtx.createMediaStreamSource(stream);
        const proc = recCtx.createScriptProcessor(4096, 1, 1);
        const chunks = [];
        let totalSamples = 0;
        const targetMs = 6000;
        const startedAt = performance.now();

        proc.onaudioprocess = (ev) => {
          if (aborted) return;
          const data = ev.inputBuffer.getChannelData(0);
          chunks.push(new Float32Array(data));
          totalSamples += data.length;
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
          pulseLevel = Math.min(1, Math.sqrt(sum / data.length) * 6);
        };

        src.connect(proc);
        proc.connect(recCtx.destination);

        await new Promise((resolve) => {
          const iv = setInterval(() => {
            if (aborted) {
              clearInterval(iv);
              resolve();
              return;
            }
            const elapsed = performance.now() - startedAt;
            const rem = Math.max(0, Math.ceil((targetMs - elapsed) / 1000));
            statusEl.textContent = `Listening… ${rem}s`;
            if (elapsed >= targetMs) {
              clearInterval(iv);
              resolve();
            }
          }, 120);
        });

        try { src.disconnect(); proc.disconnect(); } catch (_) {}
        const srcRate = recCtx.sampleRate || 48000;
        cleanupAudio();
        listening = false;
        pulseLevel = 0;
        if (aborted) return;

        statusEl.textContent = "Matching spectral constellation…";
        const merged = new Float32Array(totalSamples);
        let pos = 0;
        for (const ch of chunks) {
          merged.set(ch, pos);
          pos += ch.length;
        }
        const pcm16k = resampleMonoTo16k(merged, srcRate);
        const sampleMs = Math.round((pcm16k.length / 16000) * 1000);
        const signatureUri = buildShazamSignatureUri(pcm16k);

        const match = await invoke("shazam_recognize", { signatureUri, sampleMs });
        const title = match?.title || match?.track?.title || "";
        const artist = match?.artist || match?.subtitle || match?.track?.subtitle || "";
        const cover = match?.cover || match?.artwork || match?.track?.images?.coverart || "";

        if (!title) {
          statusEl.textContent = "No match found";
          subEl.textContent = "Try moving closer to the speaker and listening again.";
        } else {
          statusEl.textContent = "Match Found!";
          subEl.textContent = "";
          const query = `${title} ${artist}`.trim();
          resEl.innerHTML = `
            <div class="p2-shazam-result">
              ${cover ? `<img src="${esc(ctx?.proxyImg ? ctx.proxyImg(cover) : cover)}" alt="" />` : ""}
              <div style="flex:1;min-width:0;">
                <div style="font-size:14px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(title)}</div>
                <div class="p2-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(artist)}</div>
              </div>
              <button class="pill-action-btn primary" id="p2-shazam-play">${esc(MochyI18n.t("common.searchAndPlay", "Search & Play"))}</button>
            </div>
          `;
          const playBtn = document.getElementById("p2-shazam-play");
          if (playBtn) {
            playBtn.onclick = async () => {
              modal.close();
              if (typeof ctx?.onSearchAndPlay === "function") {
                ctx.onSearchAndPlay(query, match);
                return;
              }
              const searchInput = document.getElementById("search-input") || document.querySelector("input[type='search']");
              if (searchInput) {
                searchInput.value = query;
                searchInput.dispatchEvent(new Event("input", { bubbles: true }));
                searchInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
              }
            };
          }
        }
      } catch (err) {
        cleanupAudio();
        listening = false;
        pulseLevel = 0;
        statusEl.textContent = "Recognition failed";
        subEl.textContent = String(err?.message || err);
      } finally {
        startBtn.disabled = false;
        startBtn.textContent = "Listen Again";
      }
    }

    startBtn.onclick = runListen;
    document.getElementById("p2-shazam-cancel").onclick = modal.close;
    return modal;
  }

  // --------------------------------------------------------------------------
  // 6. Music Video Mode (toggleVideoMode)
  // --------------------------------------------------------------------------
  const activeVideoMounts = new WeakMap();

  async function toggleVideoMode(song, container, ctx) {
    ensureParity2Styles();
    if (!container) return { active: false };

    const existing = activeVideoMounts.get(container);
    if (existing) {
      existing.destroy();
      return { active: false };
    }

    if (!song?.id) {
      ctx?.showError?.("No active track to load music video.");
      return { active: false };
    }

    const invoke = getInvoke(ctx);
    const audio = ctx?.audio;

    const wrap = document.createElement("div");
    wrap.className = "p2-video-wrap";
    wrap.innerHTML = `<div class="p2-muted">Loading Music Video…</div>`;
    if (getComputedStyle(container).position === "static") {
      container.style.position = "relative";
    }
    container.appendChild(wrap);

    let destroyed = false;
    const destroy = () => {
      if (destroyed) return;
      destroyed = true;
      if (audio) {
        audio.removeEventListener("play", onPlay);
        audio.removeEventListener("pause", onPause);
        audio.removeEventListener("timeupdate", onTimeUpdate);
      }
      wrap.remove();
      activeVideoMounts.delete(container);
    };

    let video = null;
    const onPlay = () => {
      if (video && video.paused) video.play().catch(() => {});
    };
    const onPause = () => {
      if (video && !video.paused) video.pause();
    };
    const onTimeUpdate = (detail) => {
      if (!video || !isFinite(video.duration)) return;
      const t = detail?.currentTime ?? audio?.currentTime ?? 0;
      if (Math.abs(video.currentTime - t) > 0.45) {
        try { video.currentTime = t; } catch (_) {}
      }
      const rate = audio?.playbackRate || 1.0;
      if (Math.abs(video.playbackRate - rate) > 0.02) {
        try { video.playbackRate = rate; } catch (_) {}
      }
    };

    activeVideoMounts.set(container, { destroy });

    try {
      const res = await invoke("yt_video_stream", { videoId: song.id });
      if (destroyed) return { active: false };
      const streamUrl = typeof res === "string" ? res : (res?.url || res?.streamUrl || res?.videoUrl || "");
      if (!streamUrl) throw new Error("No video stream returned for this track.");

      wrap.innerHTML = `
        <video class="p2-video-el" playsinline muted crossorigin="anonymous"></video>
        <div class="p2-video-hud">
          <button class="p2-video-btn" data-vid-close>Exit Video</button>
        </div>
      `;
      video = wrap.querySelector("video");
      video.src = streamUrl;
      video.muted = true; // Keep Web Audio FX engine as primary audio source
      video.addEventListener("loadedmetadata", () => {
        if (destroyed) return;
        try {
          if (audio) {
            video.currentTime = audio.currentTime || 0;
            video.playbackRate = audio.playbackRate || 1.0;
            if (!audio.paused) video.play().catch(() => {});
          } else {
            video.play().catch(() => {});
          }
        } catch (_) {}
      });

      const closeBtn = wrap.querySelector("[data-vid-close]");
      if (closeBtn) closeBtn.onclick = (e) => { e.stopPropagation(); destroy(); };

      if (audio) {
        audio.addEventListener("play", onPlay);
        audio.addEventListener("pause", onPause);
        audio.addEventListener("timeupdate", onTimeUpdate);
      }
      return { active: true, video, destroy };
    } catch (err) {
      destroy();
      ctx?.showError?.(`Music Video unavailable: ${err?.message || err}`);
      return { active: false, error: String(err?.message || err) };
    }
  }

  // --------------------------------------------------------------------------
  // 7. Lyrics & Song Share Card Exporter (openShareCardModal)
  // --------------------------------------------------------------------------
  function drawRoundedRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function wrapCanvasText(c, text, maxWidth) {
    const words = String(text || "").split(/\s+/);
    const lines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (c.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function loadImageSafe(url) {
    return new Promise((resolve) => {
      if (!url) return resolve(null);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  async function saveCanvasPng(canvas, defaultName, ctx) {
    const dataUrl = canvas.toDataURL("image/png");
    const base64Png = dataUrl.split(",")[1] || "";
    try {
      await getInvoke(ctx)("save_png_base64", { base64Png, defaultName });
      return true;
    } catch (_) {
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = defaultName;
      a.click();
      return true;
    }
  }

  async function copyCanvasPng(canvas) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob || !navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
      throw new Error("Clipboard image copy is not supported in this webview.");
    }
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  }

  function openShareCardModal(song, lyrics, ctx) {
    const rawLines = (lyrics?.lines || []).map((l) => l.text).filter(Boolean);
    const state = {
      ratio: "1:1", // "1:1" | "9:16"
      mode: rawLines.length ? "lyrics" : "song",
      backdrop: "gradient", // "gradient" | "blur" | "black"
      selectedIdx: rawLines.length ? [0, Math.min(1, rawLines.length - 1)].filter((v, i, a) => a.indexOf(v) === i) : []
    };

    const modal = openOverlayModal({
      id: "p2-share-modal",
      title: MochyI18n.t("player.share", "Lyrics & Song Share Card"),
      width: 680,
      bodyHtml: `
        <div class="p2-share-grid">
          <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
            <canvas id="p2-share-preview" width="540" height="540" style="width:236px;height:236px;border-radius:14px;border:1px solid rgba(255,255,255,0.14);background:#000;"></canvas>
            <div class="p2-muted" id="p2-share-status">Ready to export (1080px HD)</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:11px;">
            <div class="p2-between">
              <span class="p2-label">Aspect Ratio</span>
              <div class="p2-pills">
                <button class="p2-pill active" data-sc-ratio="1:1">1:1 Square</button>
                <button class="p2-pill" data-sc-ratio="9:16">9:16 Story</button>
              </div>
            </div>
            <div class="p2-between">
              <span class="p2-label">Card Mode</span>
              <div class="p2-pills">
                <button class="p2-pill ${state.mode === "lyrics" ? "active" : ""}" data-sc-mode="lyrics">Lyric Card</button>
                <button class="p2-pill ${state.mode === "song" ? "active" : ""}" data-sc-mode="song">Song Card</button>
              </div>
            </div>
            <div class="p2-between">
              <span class="p2-label">Backdrop</span>
              <div class="p2-pills">
                <button class="p2-pill active" data-sc-bg="gradient">Gradient</button>
                <button class="p2-pill" data-sc-bg="blur">Art Blur</button>
                <button class="p2-pill" data-sc-bg="black">Pure Black</button>
              </div>
            </div>
            <div id="p2-sc-lyrics-box" style="${state.mode === "lyrics" ? "" : "display:none;"}">
              <div class="p2-label" style="margin-bottom:5px;">Select up to 4 lyric lines</div>
              <div class="p2-lyric-pick-list">
                ${rawLines.length
                  ? rawLines
                      .slice(0, 60)
                      .map(
                        (ln, i) =>
                          `<button class="p2-lyric-pick ${state.selectedIdx.includes(i) ? "selected" : ""}" data-sc-line="${i}">${esc(ln)}</button>`
                      )
                      .join("")
                  : `<div class="p2-muted">No lyrics available for this track — switch to Song Card mode.</div>`}
              </div>
            </div>
            <div class="p2-row" style="justify-content:flex-end;margin-top:4px;">
              <button class="pill-action-btn secondary" id="p2-sc-copy">${esc(MochyI18n.t("common.copy", "Copy Image"))}</button>
              <button class="pill-action-btn primary" id="p2-sc-save">${esc(MochyI18n.t("common.savePng", "Save PNG"))}</button>
            </div>
          </div>
        </div>
      `
    });

    const preview = document.getElementById("p2-share-preview");
    const statusEl = document.getElementById("p2-share-status");
    const coverSrc = coverUrlOf(song);
    let artImg = null;

    async function renderCardTo(canvas) {
      const W = state.ratio === "9:16" ? 1080 : 1080;
      const H = state.ratio === "9:16" ? 1920 : 1080;
      canvas.width = W;
      canvas.height = H;
      const c = canvas.getContext("2d");

      // Backdrop
      if (state.backdrop === "black") {
        c.fillStyle = "#050507";
        c.fillRect(0, 0, W, H);
      } else if (state.backdrop === "blur" && artImg) {
        c.save();
        c.filter = "blur(64px) brightness(0.45) saturate(1.4)";
        c.drawImage(artImg, -80, -80, W + 160, H + 160);
        c.restore();
      } else {
        const g = c.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, "#241432");
        g.addColorStop(0.52, "#15192b");
        g.addColorStop(1, "#090a10");
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
        const orb = c.createRadialGradient(W * 0.8, H * 0.2, 40, W * 0.8, H * 0.2, W * 0.65);
        orb.addColorStop(0, "rgba(255, 77, 109, 0.34)");
        orb.addColorStop(1, "rgba(255, 77, 109, 0)");
        c.fillStyle = orb;
        c.fillRect(0, 0, W, H);
      }

      const pad = 88;
      if (state.mode === "song") {
        const artSize = 620;
        const ax = (W - artSize) / 2;
        const ay = state.ratio === "9:16" ? 390 : 110;
        c.save();
        drawRoundedRect(c, ax, ay, artSize, artSize, 42);
        c.clip();
        if (artImg) c.drawImage(artImg, ax, ay, artSize, artSize);
        else {
          c.fillStyle = "#22232c";
          c.fillRect(ax, ay, artSize, artSize);
        }
        c.restore();

        c.fillStyle = "#ffffff";
        c.font = "800 54px Inter, system-ui, sans-serif";
        c.textAlign = "center";
        c.fillText((song?.title || "Untitled").slice(0, 28), W / 2, ay + artSize + 86);
        c.fillStyle = "rgba(255,255,255,0.72)";
        c.font = "600 34px Inter, system-ui, sans-serif";
        c.fillText((artistText(song) || "Unknown Artist").slice(0, 36), W / 2, ay + artSize + 138);
      } else {
        // Header with cover + song info
        const topY = state.ratio === "9:16" ? 260 : 96;
        c.save();
        drawRoundedRect(c, pad, topY, 132, 132, 22);
        c.clip();
        if (artImg) c.drawImage(artImg, pad, topY, 132, 132);
        else {
          c.fillStyle = "#24242c";
          c.fillRect(pad, topY, 132, 132);
        }
        c.restore();

        c.textAlign = "left";
        c.fillStyle = "#ffffff";
        c.font = "800 40px Inter, system-ui, sans-serif";
        c.fillText((song?.title || "Untitled").slice(0, 28), pad + 162, topY + 56);
        c.fillStyle = "rgba(255,255,255,0.7)";
        c.font = "600 30px Inter, system-ui, sans-serif";
        c.fillText((artistText(song) || "Unknown Artist").slice(0, 34), pad + 162, topY + 104);

        // Selected lyric lines
        const chosen = state.selectedIdx
          .slice()
          .sort((a, b) => a - b)
          .map((idx) => rawLines[idx])
          .filter(Boolean);
        const linesToDraw = chosen.length ? chosen : [song?.title || "Mochy Music"];

        c.fillStyle = "#ffffff";
        c.font = "800 56px Inter, system-ui, sans-serif";
        let y = state.ratio === "9:16" ? 640 : 340;
        for (const l of linesToDraw) {
          const wrapped = wrapCanvasText(c, l, W - pad * 2);
          for (const wl of wrapped) {
            c.fillText(wl, pad, y);
            y += 74;
          }
          y += 18;
        }
      }

      // Mochy badge watermark at bottom
      c.textAlign = "left";
      c.fillStyle = "rgba(255,255,255,0.86)";
      c.font = "800 28px Inter, system-ui, sans-serif";
      c.fillText("▶ MOCHY MUSIC", pad, H - 72);
      c.textAlign = "right";
      c.fillStyle = "rgba(255,255,255,0.45)";
      c.font = "600 24px Inter, system-ui, sans-serif";
      c.fillText("8.5.2 Desktop", W - pad, H - 72);
    }

    async function refreshPreview() {
      const off = document.createElement("canvas");
      await renderCardTo(off);
      preview.width = off.width;
      preview.height = off.height;
      preview.style.height = state.ratio === "9:16" ? "360px" : "236px";
      preview.style.width = state.ratio === "9:16" ? "202px" : "236px";
      preview.getContext("2d").drawImage(off, 0, 0);
    }

    loadImageSafe(ctx?.proxyImg ? ctx.proxyImg(coverSrc) : coverSrc).then((img) => {
      artImg = img;
      refreshPreview();
    });

    modal.root.querySelectorAll("[data-sc-ratio]").forEach((btn) => {
      btn.onclick = () => {
        state.ratio = btn.dataset.scRatio;
        modal.root.querySelectorAll("[data-sc-ratio]").forEach((b) => b.classList.toggle("active", b === btn));
        refreshPreview();
      };
    });
    modal.root.querySelectorAll("[data-sc-mode]").forEach((btn) => {
      btn.onclick = () => {
        state.mode = btn.dataset.scMode;
        modal.root.querySelectorAll("[data-sc-mode]").forEach((b) => b.classList.toggle("active", b === btn));
        document.getElementById("p2-sc-lyrics-box").style.display = state.mode === "lyrics" ? "" : "none";
        refreshPreview();
      };
    });
    modal.root.querySelectorAll("[data-sc-bg]").forEach((btn) => {
      btn.onclick = () => {
        state.backdrop = btn.dataset.scBg;
        modal.root.querySelectorAll("[data-sc-bg]").forEach((b) => b.classList.toggle("active", b === btn));
        refreshPreview();
      };
    });
    modal.root.querySelectorAll("[data-sc-line]").forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.scLine);
        const pos = state.selectedIdx.indexOf(idx);
        if (pos >= 0) {
          state.selectedIdx.splice(pos, 1);
          btn.classList.remove("selected");
        } else if (state.selectedIdx.length < 4) {
          state.selectedIdx.push(idx);
          btn.classList.add("selected");
        }
        refreshPreview();
      };
    });

    document.getElementById("p2-sc-save").onclick = async () => {
      const off = document.createElement("canvas");
      await renderCardTo(off);
      const safeName = `${(song?.title || "mochy-card").replace(/[^a-z0-9-_]+/gi, "_")}.png`;
      await saveCanvasPng(off, safeName, ctx);
      statusEl.textContent = "Saved PNG!";
    };

    document.getElementById("p2-sc-copy").onclick = async () => {
      try {
        const off = document.createElement("canvas");
        await renderCardTo(off);
        await copyCanvasPng(off);
        statusEl.textContent = "Copied image to clipboard!";
      } catch (err) {
        statusEl.textContent = String(err?.message || err);
      }
    };

    refreshPreview();
    return modal;
  }

  // --------------------------------------------------------------------------
  // 8. Recap / Rewarp Stories Viewer (openRecapStoriesModal)
  // --------------------------------------------------------------------------
  function openRecapStoriesModal(recap, ctx) {
    ensureParity2Styles();
    const data = recap || { monthLabel: "Your Recap", plays: 0, minutes: 0, topSongs: [], topArtists: [] };
    const topSongEntry = data.topSongs?.[0] || null;
    const topSong = topSongEntry?.song || topSongEntry || null;
    const topArtist = data.topArtists?.[0] || null;
    const top5 = (data.topSongs || []).slice(0, 5);
    const totalSlides = 5;
    let idx = 0;
    let timerId = null;
    let startAt = performance.now();
    const SLIDE_MS = 6000;

    const layer = ensureModalHost();
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      if (timerId) cancelAnimationFrame(timerId);
      window.removeEventListener("keydown", onKey, true);
      layer.classList.add("hidden");
      layer.innerHTML = "";
    };

    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); go(idx + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(idx - 1); }
    };

    layer.classList.remove("hidden");
    layer.innerHTML = `
      <div class="p2-stories-shell" id="p2-stories-shell">
        <div class="p2-story-bars">
          ${Array.from({ length: totalSlides }, (_, i) => `<div class="p2-story-bar"><div class="p2-story-bar-fill" data-sbar="${i}"></div></div>`).join("")}
        </div>
        <button class="p2-story-close" id="p2-story-close">✕</button>
        <div class="p2-story-tap-l" id="p2-story-prev"></div>
        <div class="p2-story-tap-r" id="p2-story-next"></div>
        <div class="p2-story-body" id="p2-story-body"></div>
      </div>
    `;

    layer.onclick = (e) => { if (!e.target.closest("#p2-stories-shell")) close(); };
    document.getElementById("p2-story-close").onclick = close;
    document.getElementById("p2-story-prev").onclick = () => go(idx - 1);
    document.getElementById("p2-story-next").onclick = () => go(idx + 1);
    window.addEventListener("keydown", onKey, true);

    const body = document.getElementById("p2-story-body");
    const shell = document.getElementById("p2-stories-shell");

    const backgrounds = [
      "linear-gradient(155deg, #2a1040, #0d1224)",
      "linear-gradient(155deg, #431424, #0f1018)",
      "linear-gradient(155deg, #0d2e3d, #0b0d16)",
      "linear-gradient(155deg, #1f1b2e, #0c0c12)",
      "linear-gradient(155deg, #34162d, #101628)"
    ];

    function renderSlide() {
      shell.style.background = backgrounds[idx] || backgrounds[0];
      startAt = performance.now();

      if (idx === 0) {
        const hrs = ((data.minutes || 0) / 60).toFixed(1);
        body.innerHTML = `
          <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:rgba(255,255,255,0.62);margin-bottom:10px;">${esc(data.monthLabel || "Rewarp")}</div>
          <div style="font-size:66px;font-weight:900;letter-spacing:-0.04em;line-height:1;">${esc(data.minutes || 0)}</div>
          <div style="font-size:18px;font-weight:700;color:#ff4d6d;margin-top:6px;">Minutes Listened</div>
          <div class="p2-muted" style="margin-top:14px;">${hrs} hours across ${esc(data.plays || 0)} total plays.</div>
        `;
      } else if (idx === 1) {
        const art = coverUrlOf(topSong);
        body.innerHTML = `
          <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#ff4d6d;font-weight:700;margin-bottom:14px;">#1 Top Song</div>
          ${art ? `<img src="${esc(ctx?.proxyImg ? ctx.proxyImg(art) : art)}" style="width:190px;height:190px;border-radius:18px;object-fit:cover;box-shadow:0 20px 50px rgba(0,0,0,0.55);margin-bottom:18px;" />` : ""}
          <div style="font-size:24px;font-weight:800;line-height:1.2;">${esc(topSong?.title || "Play some tracks!")}</div>
          <div class="p2-muted" style="font-size:14px;margin-top:6px;">${esc(artistText(topSong))}</div>
          ${topSongEntry?.count ? `<div class="p2-pill active" style="margin-top:14px;">${topSongEntry.count} plays</div>` : ""}
        `;
      } else if (idx === 2) {
        const name = topArtist?.name || topArtist?.artist || artistText(topSong) || "Your Favorite Artist";
        const count = topArtist?.count || topArtist?.plays || 0;
        body.innerHTML = `
          <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#38bdf8;font-weight:700;margin-bottom:18px;">#1 Top Artist</div>
          <div style="width:136px;height:136px;border-radius:50%;background:linear-gradient(135deg,#38bdf8,#a855f7);display:flex;align-items:center;justify-content:center;font-size:52px;font-weight:900;margin-bottom:18px;">${esc(name.slice(0, 1).toUpperCase())}</div>
          <div style="font-size:28px;font-weight:900;">${esc(name)}</div>
          ${count ? `<div class="p2-muted" style="margin-top:8px;">${count} plays this period</div>` : ""}
        `;
      } else if (idx === 3) {
        body.innerHTML = `
          <div class="p2-receipt">
            <div style="text-align:center;font-weight:800;font-size:14px;letter-spacing:0.08em;">MOCHY RECEIPT</div>
            <div style="text-align:center;font-size:10.5px;opacity:0.65;margin-bottom:10px;">${esc(data.monthLabel || "RECAP")} • TOP 5 TRACKS</div>
            ${top5.length
              ? top5
                  .map((e, i) => {
                    const s = e.song || e;
                    return `<div class="p2-receipt-row"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${i + 1}. ${esc(s?.title || "Track")}</span><span>${esc(e.count ? `${e.count}x` : formatMmSs(s?.duration || 0))}</span></div>`;
                  })
                  .join("")
              : `<div class="p2-receipt-row"><span>No tracks yet</span><span>—</span></div>`}
            <div style="display:flex;justify-content:space-between;font-weight:800;font-size:12px;margin-top:10px;">
              <span>TOTAL MINUTES</span><span>${esc(data.minutes || 0)} MIN</span>
            </div>
          </div>
        `;
      } else {
        body.innerHTML = `
          <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#ff4d6d;font-weight:700;margin-bottom:10px;">Share Your Rewarp</div>
          <div style="font-size:26px;font-weight:900;margin-bottom:8px;">${esc(data.monthLabel || "Mochy Recap")}</div>
          <div class="p2-muted" style="margin-bottom:20px;">Export a 9:16 high-resolution PNG card of your listening recap.</div>
          <div class="p2-row" style="justify-content:center;position:relative;z-index:15;">
            <button class="pill-action-btn primary" id="p2-recap-save">Save Story PNG</button>
            <button class="pill-action-btn secondary" id="p2-recap-copy">Copy Image</button>
          </div>
          <div class="p2-muted" id="p2-recap-export-msg" style="margin-top:12px;"></div>
        `;
        const buildRecapCanvas = () => {
          const cv = document.createElement("canvas");
          cv.width = 1080;
          cv.height = 1920;
          const c = cv.getContext("2d");
          const g = c.createLinearGradient(0, 0, 1080, 1920);
          g.addColorStop(0, "#2f113d");
          g.addColorStop(0.5, "#11162a");
          g.addColorStop(1, "#06070c");
          c.fillStyle = g;
          c.fillRect(0, 0, 1080, 1920);
          c.fillStyle = "#ff4d6d";
          c.font = "800 36px Inter, system-ui, sans-serif";
          c.fillText((data.monthLabel || "MOCHY REWARP").toUpperCase(), 90, 220);
          c.fillStyle = "#ffffff";
          c.font = "900 132px Inter, system-ui, sans-serif";
          c.fillText(`${data.minutes || 0} min`, 90, 390);
          c.font = "600 40px Inter, system-ui, sans-serif";
          c.fillStyle = "rgba(255,255,255,0.72)";
          c.fillText(`${data.plays || 0} plays • Top Artist: ${topArtist?.name || topArtist?.artist || "—"}`, 90, 465);
          c.fillStyle = "#ffffff";
          c.font = "800 42px Inter, system-ui, sans-serif";
          c.fillText("Top Tracks", 90, 620);
          top5.forEach((e, i) => {
            const s = e.song || e;
            c.fillStyle = "rgba(255,255,255,0.9)";
            c.font = "700 38px Inter, system-ui, sans-serif";
            c.fillText(`${i + 1}. ${(s?.title || "Track").slice(0, 34)}`, 90, 710 + i * 95);
            c.fillStyle = "rgba(255,255,255,0.55)";
            c.font = "500 28px Inter, system-ui, sans-serif";
            c.fillText(artistText(s).slice(0, 40), 135, 748 + i * 95);
          });
          c.fillStyle = "rgba(255,255,255,0.85)";
          c.font = "800 32px Inter, system-ui, sans-serif";
          c.fillText("▶ MOCHY MUSIC REWARP", 90, 1810);
          return cv;
        };
        const msg = document.getElementById("p2-recap-export-msg");
        document.getElementById("p2-recap-save").onclick = async (ev) => {
          ev.stopPropagation();
          await saveCanvasPng(buildRecapCanvas(), "mochy-recap-story.png", ctx);
          if (msg) msg.textContent = "Saved Story PNG!";
        };
        document.getElementById("p2-recap-copy").onclick = async (ev) => {
          ev.stopPropagation();
          try {
            await copyCanvasPng(buildRecapCanvas());
            if (msg) msg.textContent = "Copied Story to clipboard!";
          } catch (err) {
            if (msg) msg.textContent = String(err?.message || err);
          }
        };
      }
    }

    function go(next) {
      if (next < 0) next = 0;
      if (next >= totalSlides) {
        close();
        return;
      }
      idx = next;
      renderSlide();
    }

    function tick() {
      if (closed) return;
      const elapsed = performance.now() - startAt;
      const pct = idx === totalSlides - 1 ? 100 : clamp((elapsed / SLIDE_MS) * 100, 0, 100);
      for (let i = 0; i < totalSlides; i++) {
        const bar = shell.querySelector(`[data-sbar="${i}"]`);
        if (!bar) continue;
        bar.style.width = i < idx ? "100%" : i === idx ? `${pct}%` : "0%";
      }
      if (idx < totalSlides - 1 && elapsed >= SLIDE_MS) {
        go(idx + 1);
      }
      timerId = requestAnimationFrame(tick);
    }

    renderSlide();
    timerId = requestAnimationFrame(tick);
    return { close };
  }

  // --------------------------------------------------------------------------
  // 9. iPod Classic Click-Wheel Controller (mountIpodWheel)
  // --------------------------------------------------------------------------
  function mountIpodWheel(container, ctx) {
    ensureParity2Styles();
    if (!container) return null;

    const menuItems = ["Now Playing", "Cover Flow", "3D Spatial Stage", "4-Bus Mixer", "Player Studio"];
    let screenMode = "nowPlaying"; // "nowPlaying" | "menu"
    let menuIndex = 0;
    let lastAngle = null;
    let accumRad = 0;

    container.innerHTML = `
      <div class="p2-ipod-shell">
        <div class="p2-ipod-lcd" id="p2-ipod-lcd"></div>
        <div class="p2-ipod-wheel" id="p2-ipod-wheel">
          <button class="p2-ipod-wbtn top" data-ipod="menu">MENU</button>
          <button class="p2-ipod-wbtn left" data-ipod="prev">⏮</button>
          <button class="p2-ipod-wbtn right" data-ipod="next">⏭</button>
          <button class="p2-ipod-wbtn bottom" data-ipod="play">⏯</button>
          <button class="p2-ipod-center" data-ipod="select" title="Select"></button>
        </div>
      </div>
    `;

    const lcd = container.querySelector("#p2-ipod-lcd");
    const wheel = container.querySelector("#p2-ipod-wheel");
    let currentSong = ctx?.getCurrentSong?.() || null;

    function pulseWheel() {
      wheel.classList.add("pulse");
      setTimeout(() => wheel.classList.remove("pulse"), 110);
    }

    function renderLcd() {
      const audio = ctx?.audio;
      const playing = audio ? !audio.paused : false;
      const cur = audio?.currentTime || 0;
      const dur = audio?.duration || 0;
      const pct = dur > 0 ? clamp((cur / dur) * 100, 0, 100) : 0;

      if (screenMode === "menu") {
        lcd.innerHTML = `
          <div style="display:flex;justify-content:space-between;font-size:10px;font-weight:800;color:rgba(255,255,255,0.7);border-bottom:1px solid rgba(255,255,255,0.12);padding-bottom:4px;">
            <span>iPod • Mochy</span><span>${playing ? "▶" : "❚❚"}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:2px;margin:6px 0;flex:1;overflow:hidden;">
            ${menuItems
              .map(
                (item, i) =>
                  `<div style="padding:4px 8px;border-radius:5px;font-size:12px;font-weight:700;${i === menuIndex ? "background:#38bdf8;color:#051018;" : "color:rgba(255,255,255,0.85);"}">${esc(item)}</div>`
              )
              .join("")}
          </div>
        `;
        return;
      }

      const art = coverUrlOf(currentSong);
      lcd.innerHTML = `
        <div style="display:flex;justify-content:space-between;font-size:10px;font-weight:800;color:rgba(255,255,255,0.65);">
          <span>Now Playing</span><span>${playing ? "▶" : "❚❚"} ${Math.round((audio?.volume ?? 0.85) * 100)}%</span>
        </div>
        <div style="display:flex;align-items:center;gap:10px;margin:6px 0;">
          <div style="width:74px;height:74px;border-radius:8px;overflow:hidden;background:#1e202a;flex-shrink:0;box-shadow:0 6px 18px rgba(0,0,0,0.45);">
            ${art ? `<img src="${esc(ctx?.proxyImg ? ctx.proxyImg(art) : art)}" style="width:100%;height:100%;object-fit:cover;" />` : ""}
          </div>
          <div style="min-width:0;flex:1;">
            <div style="font-size:13px;font-weight:800;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(currentSong?.title || "Mochy Classic")}</div>
            <div style="font-size:11px;color:rgba(255,255,255,0.68);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${esc(artistText(currentSong) || "Select a track")}</div>
            <div style="font-size:10px;color:rgba(255,255,255,0.45);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${esc(albumText(currentSong))}</div>
          </div>
        </div>
        <div>
          <div style="height:5px;border-radius:99px;background:rgba(255,255,255,0.16);overflow:hidden;">
            <div style="height:100%;width:${pct.toFixed(1)}%;background:linear-gradient(90deg,#38bdf8,#ff4d6d);"></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:9.5px;color:rgba(255,255,255,0.55);margin-top:3px;">
            <span>${formatMmSs(cur)}</span><span>-${formatMmSs(Math.max(0, dur - cur))}</span>
          </div>
        </div>
      `;
    }

    function stepRotary(dir) {
      pulseWheel();
      if (screenMode === "menu") {
        menuIndex = (menuIndex + dir + menuItems.length) % menuItems.length;
        renderLcd();
      } else if (ctx?.audio) {
        const nextVol = clamp((ctx.audio.volume ?? 0.85) + dir * 0.04, 0, 1);
        ctx.audio.setVolume?.(nextVol, false);
        renderLcd();
      }
    }

    const onWheel = (e) => {
      e.preventDefault();
      stepRotary(e.deltaY > 0 ? 1 : -1);
    };
    wheel.addEventListener("wheel", onWheel, { passive: false });

    const angleOf = (e) => {
      const r = wheel.getBoundingClientRect();
      return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
    };

    wheel.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      lastAngle = angleOf(e);
      accumRad = 0;
      wheel.setPointerCapture(e.pointerId);
    });
    wheel.addEventListener("pointermove", (e) => {
      if (lastAngle === null) return;
      const a = angleOf(e);
      let d = a - lastAngle;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      lastAngle = a;
      accumRad += d;
      if (Math.abs(accumRad) >= 0.36) {
        stepRotary(accumRad > 0 ? 1 : -1);
        accumRad = 0;
      }
    });
    const endRotary = () => { lastAngle = null; };
    wheel.addEventListener("pointerup", endRotary);
    wheel.addEventListener("pointercancel", endRotary);

    container.querySelectorAll("[data-ipod]").forEach((btn) => {
      btn.onclick = () => {
        pulseWheel();
        const act = btn.dataset.ipod;
        if (act === "menu") {
          screenMode = screenMode === "menu" ? "nowPlaying" : "menu";
          renderLcd();
        } else if (act === "play") {
          if (ctx?.onTogglePlay) ctx.onTogglePlay();
          else if (ctx?.audio) (ctx.audio.paused ? ctx.audio.play() : ctx.audio.pause());
          renderLcd();
        } else if (act === "next") {
          ctx?.onNext?.();
        } else if (act === "prev") {
          ctx?.onPrev?.();
        } else if (act === "select") {
          if (screenMode === "menu") {
            const chosen = menuItems[menuIndex];
            screenMode = "nowPlaying";
            if (chosen === "3D Spatial Stage") openStageModal(ctx);
            else if (chosen === "4-Bus Mixer") openMixerModal(ctx);
            else if (chosen === "Player Studio") openPlayerStudioModal(ctx);
            renderLcd();
          } else {
            screenMode = "menu";
            renderLcd();
          }
        }
      };
    });

    const onAudioTick = () => renderLcd();
    ctx?.audio?.addEventListener?.("timeupdate", onAudioTick);
    ctx?.audio?.addEventListener?.("play", onAudioTick);
    ctx?.audio?.addEventListener?.("pause", onAudioTick);

    renderLcd();
    return {
      update(song) {
        if (song !== undefined) currentSong = song;
        renderLcd();
      },
      destroy() {
        wheel.removeEventListener("wheel", onWheel);
        ctx?.audio?.removeEventListener?.("timeupdate", onAudioTick);
        ctx?.audio?.removeEventListener?.("play", onAudioTick);
        ctx?.audio?.removeEventListener?.("pause", onAudioTick);
        container.innerHTML = "";
      }
    };
  }

  // --------------------------------------------------------------------------
  // 10. Custom Font Loader (applyCustomFonts) & Player Studio (openPlayerStudioModal)
  // --------------------------------------------------------------------------
  function applyCustomFonts(prefs) {
    if (typeof document === "undefined") return;
    const fonts = Array.isArray(prefs?.customFonts) ? prefs.customFonts : [];
    let styleEl = document.getElementById("mochy-custom-fonts");
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "mochy-custom-fonts";
      document.head.appendChild(styleEl);
    }

    const rules = [];
    let activeFamily = "";
    for (const f of fonts) {
      if (!f?.name || !f?.dataUrl) continue;
      const fam = `MochyCustom_${String(f.id || f.name).replace(/[^a-zA-Z0-9_]/g, "_")}`;
      const fmt = f.dataUrl.includes("otf") ? "opentype" : f.dataUrl.includes("woff2") ? "woff2" : "truetype";
      rules.push(`@font-face { font-family: "${fam}"; src: url("${f.dataUrl}") format("${fmt}"); font-display: swap; }`);
      if (f.active) activeFamily = fam;
    }
    if (activeFamily) {
      rules.push(`:root { --mochy-custom-font: "${activeFamily}"; } body, button, input, textarea { font-family: "${activeFamily}", "Inter", system-ui, sans-serif !important; }`);
    }
    styleEl.textContent = rules.join("\n");
  }

  function applyPlayerStudioPrefs(prefs) {
    ensureParity2Styles();
    const np = prefs?.nowPlaying || {};
    const fp = document.getElementById("full-player");
    if (fp) {
      for (const cls of [...fp.classList]) {
        if (cls.startsWith("fp-style-") || cls.startsWith("fp-cover-") || cls.startsWith("fp-backdrop-") || cls.startsWith("fp-transport-")) {
          fp.classList.remove(cls);
        }
      }
      fp.classList.add(`fp-style-${np.playerStyle || "flagship"}`);
      fp.classList.add(`fp-cover-${np.coverStyle || "rounded"}`);
      fp.classList.add(`fp-backdrop-${np.backdrop || "ambient"}`);
      fp.classList.add(`fp-transport-${np.transportLayout || "three"}`);
    }
    applyCustomFonts(prefs);
  }

  function openPlayerStudioModal(ctx) {
    const settings = ctx?.getSettings?.() || { prefs: {} };
    settings.prefs = settings.prefs || {};
    settings.prefs.nowPlaying = settings.prefs.nowPlaying || {};
    settings.prefs.customFonts = Array.isArray(settings.prefs.customFonts) ? settings.prefs.customFonts : [];
    const np = settings.prefs.nowPlaying;

    const styles = ["flagship", "turntable", "poster", "timeline", "bedside", "ipod", "lyrics"];
    const covers = ["squared", "rounded", "edge", "vinyl"];
    const backdrops = ["ambient", "gradient", "blur", "black"];
    const transports = [
      { id: "three", label: "3-Button Classic" },
      { id: "ten-sec", label: "±10s Skip" },
      { id: "queue-repeat", label: "Queue + Repeat" }
    ];

    const modal = openOverlayModal({
      id: "p2-studio-modal",
      title: MochyI18n.t("audio.studio", "WYSIWYG Player Studio"),
      width: 600,
      bodyHtml: `
        <div class="p2-studio-preview" id="p2-studio-preview">
          <div id="p2-prev-art" style="width:74px;height:74px;background:linear-gradient(135deg,#ff4d6d,#6366f1);box-shadow:0 12px 28px rgba(0,0,0,0.45);transition:all 0.2s;"></div>
          <div style="text-align:center;">
            <div style="font-size:14px;font-weight:800;">Live Player Preview</div>
            <div class="p2-muted" id="p2-prev-meta"></div>
          </div>
          <div id="p2-prev-transport" class="p2-row" style="font-size:13px;opacity:0.9;"></div>
        </div>

        <div class="p2-card" style="display:flex;flex-direction:column;gap:10px;">
          <div>
            <div class="p2-label" style="margin-bottom:6px;">Player Style</div>
            <div class="p2-pills">
              ${styles.map((s) => `<button class="p2-pill ${(np.playerStyle || "flagship") === s ? "active" : ""}" data-st-style="${s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join("")}
            </div>
          </div>
          <div>
            <div class="p2-label" style="margin-bottom:6px;">Cover Style</div>
            <div class="p2-pills">
              ${covers.map((c) => `<button class="p2-pill ${(np.coverStyle || "rounded") === c ? "active" : ""}" data-st-cover="${c}">${c[0].toUpperCase() + c.slice(1)}</button>`).join("")}
            </div>
          </div>
          <div>
            <div class="p2-label" style="margin-bottom:6px;">Backdrop</div>
            <div class="p2-pills">
              ${backdrops.map((b) => `<button class="p2-pill ${(np.backdrop || "ambient") === b ? "active" : ""}" data-st-bg="${b}">${b[0].toUpperCase() + b.slice(1)}</button>`).join("")}
            </div>
          </div>
          <div>
            <div class="p2-label" style="margin-bottom:6px;">Transport Layout</div>
            <div class="p2-pills">
              ${transports.map((t) => `<button class="p2-pill ${(np.transportLayout || "three") === t.id ? "active" : ""}" data-st-tr="${t.id}">${esc(t.label)}</button>`).join("")}
            </div>
          </div>
        </div>

        <div class="p2-card" style="display:flex;flex-direction:column;gap:8px;">
          <div class="p2-between">
            <span class="p2-label">Custom Font (.TTF / .OTF / .WOFF2)</span>
            <label class="p2-pill active" style="cursor:pointer;">
              Upload Font
              <input type="file" id="p2-font-upload" accept=".ttf,.otf,.woff,.woff2" style="display:none;" />
            </label>
          </div>
          <div id="p2-fonts-list" style="display:flex;flex-direction:column;gap:6px;"></div>
        </div>

        <div class="p2-row" style="justify-content:flex-end;">
          <button class="pill-action-btn primary" id="p2-studio-done">${esc(MochyI18n.t("common.done", "Done"))}</button>
        </div>
      `
    });

    function renderPreview() {
      const box = document.getElementById("p2-studio-preview");
      const art = document.getElementById("p2-prev-art");
      const meta = document.getElementById("p2-prev-meta");
      const tr = document.getElementById("p2-prev-transport");
      const bg = np.backdrop || "ambient";
      const cov = np.coverStyle || "rounded";
      const sty = np.playerStyle || "flagship";
      const tlay = np.transportLayout || "three";

      box.style.background =
        bg === "black" ? "#050507"
        : bg === "gradient" ? "linear-gradient(135deg, rgba(255,77,109,0.34), rgba(20,22,38,0.95))"
        : bg === "blur" ? "rgba(255,255,255,0.08)"
        : "radial-gradient(circle at 30% 25%, rgba(56,189,248,0.28), rgba(14,14,20,0.95))";

      art.style.borderRadius = cov === "vinyl" ? "50%" : cov === "squared" ? "4px" : cov === "edge" ? "0px" : "18px";
      meta.textContent = `${sty} • ${cov} • ${bg}`;
      tr.innerHTML =
        tlay === "ten-sec" ? "<span>↺10</span><span>⏮</span><span>⏯</span><span>⏭</span><span>10↻</span>"
        : tlay === "queue-repeat" ? "<span>🔀</span><span>⏮</span><span>⏯</span><span>⏭</span><span>🔁</span><span>☰</span>"
        : "<span>⏮</span><span>⏯</span><span>⏭</span>";

      applyPlayerStudioPrefs(settings.prefs);
      saveSettings(ctx);
    }

    function renderFonts() {
      const box = document.getElementById("p2-fonts-list");
      const list = settings.prefs.customFonts;
      if (!list.length) {
        box.innerHTML = `<div class="p2-muted">Using default Inter font. Upload a .ttf or .otf file to customize typography.</div>`;
        return;
      }
      box.innerHTML = list
        .map(
          (f) => `
          <div class="p2-between" style="background:rgba(255,255,255,0.04);padding:6px 10px;border-radius:8px;">
            <span style="font-size:12.5px;font-weight:600;">${esc(f.name)}</span>
            <div class="p2-row">
              <button class="p2-pill ${f.active ? "active" : ""}" data-font-act="${esc(f.id)}">${f.active ? "Active" : "Use"}</button>
              <button class="p2-pill" data-font-del="${esc(f.id)}">✕</button>
            </div>
          </div>
        `
        )
        .join("");

      box.querySelectorAll("[data-font-act]").forEach((btn) => {
        btn.onclick = () => {
          const id = btn.dataset.fontAct;
          for (const f of settings.prefs.customFonts) {
            f.active = f.id === id ? !f.active : false;
          }
          applyCustomFonts(settings.prefs);
          saveSettings(ctx);
          renderFonts();
        };
      });
      box.querySelectorAll("[data-font-del]").forEach((btn) => {
        btn.onclick = () => {
          const id = btn.dataset.fontDel;
          settings.prefs.customFonts = settings.prefs.customFonts.filter((f) => f.id !== id);
          applyCustomFonts(settings.prefs);
          saveSettings(ctx);
          renderFonts();
        };
      });
    }

    modal.root.querySelectorAll("[data-st-style]").forEach((btn) => {
      btn.onclick = () => {
        np.playerStyle = btn.dataset.stStyle;
        modal.root.querySelectorAll("[data-st-style]").forEach((b) => b.classList.toggle("active", b === btn));
        renderPreview();
      };
    });
    modal.root.querySelectorAll("[data-st-cover]").forEach((btn) => {
      btn.onclick = () => {
        np.coverStyle = btn.dataset.stCover;
        modal.root.querySelectorAll("[data-st-cover]").forEach((b) => b.classList.toggle("active", b === btn));
        renderPreview();
      };
    });
    modal.root.querySelectorAll("[data-st-bg]").forEach((btn) => {
      btn.onclick = () => {
        np.backdrop = btn.dataset.stBg;
        modal.root.querySelectorAll("[data-st-bg]").forEach((b) => b.classList.toggle("active", b === btn));
        renderPreview();
      };
    });
    modal.root.querySelectorAll("[data-st-tr]").forEach((btn) => {
      btn.onclick = () => {
        np.transportLayout = btn.dataset.stTr;
        modal.root.querySelectorAll("[data-st-tr]").forEach((b) => b.classList.toggle("active", b === btn));
        renderPreview();
      };
    });

    document.getElementById("p2-font-upload").onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        for (const f of settings.prefs.customFonts) f.active = false;
        settings.prefs.customFonts.push({
          id: `font_${Date.now()}`,
          name: file.name.replace(/\.(ttf|otf|woff2?)$/i, ""),
          dataUrl,
          active: true
        });
        applyCustomFonts(settings.prefs);
        saveSettings(ctx);
        renderFonts();
      };
      reader.readAsDataURL(file);
    };

    document.getElementById("p2-studio-done").onclick = modal.close;
    renderPreview();
    renderFonts();
    return modal;
  }

  // --------------------------------------------------------------------------
  // 11. Module Look Applier (applyInstalledModules)
  // --------------------------------------------------------------------------
  async function applyInstalledModules(ctx) {
    if (typeof document === "undefined") return [];
    let modules = [];
    try {
      const res = await getInvoke(ctx)("modules_list");
      if (Array.isArray(res)) modules = res;
    } catch (_) {
      return [];
    }

    let styleEl = document.getElementById("mochy-installed-modules");
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "mochy-installed-modules";
      document.head.appendChild(styleEl);
    }

    const cssParts = [];
    const appliedIds = [];
    for (const mod of modules) {
      if (!mod || mod.enabled === false) continue;
      appliedIds.push(mod.id || mod.name || "module");
      const manifest = mod.manifest || mod;
      if (manifest.vars && typeof manifest.vars === "object") {
        const decls = Object.entries(manifest.vars)
          .filter(([k]) => /^--[a-zA-Z0-9-_]+$/.test(k))
          .map(([k, v]) => `${k}: ${String(v).replace(/[;{}]/g, "")};`)
          .join(" ");
        if (decls) cssParts.push(`:root { ${decls} }`);
      }
      if (typeof manifest.css === "string" && manifest.css.trim()) {
        cssParts.push(`/* module: ${esc(mod.id || mod.name)} */\n${manifest.css}`);
      } else if (typeof manifest.styles === "string" && manifest.styles.trim()) {
        cssParts.push(`/* module: ${esc(mod.id || mod.name)} */\n${manifest.styles}`);
      }
    }
    styleEl.textContent = cssParts.join("\n\n");
    return appliedIds;
  }

  // --------------------------------------------------------------------------
  // Public API: window.MochyParity2
  // --------------------------------------------------------------------------
  window.MochyParity2 = {
    STAGE_PRESETS,
    MIXIT_EFFECTS,
    DSP_PRESETS,
    openStageModal,
    openMixerModal,
    openMixItModal,
    openShazamModal,
    toggleVideoMode,
    openShareCardModal,
    openRecapStoriesModal,
    mountIpodWheel,
    openPlayerStudioModal,
    applyPlayerStudioPrefs,
    applyCustomFonts,
    applyInstalledModules
  };
})();
