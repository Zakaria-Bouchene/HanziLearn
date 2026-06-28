/**
 * HanziLearn — script.js
 * Chinese flashcard learning application
 * Pure vanilla JS, no dependencies.
 *
 * Modules:
 *  1. Storage    — localStorage abstraction
 *  2. State      — global application state
 *  3. Router     — screen navigation
 *  4. Theme      — dark/light toggle
 *  5. Toast      — notification system
 *  6. Modal      — confirmation dialogs
 *  7. Home       — home screen & JSON upload
 *  8. Flashcard  — flashcard review engine
 *  9. Reading    — reading practice mode
 * 10. Builder    — collection creation/management
 * 11. Stats      — statistics & charts
 * 12. Init       — app bootstrap
 */

/* ════════════════════════════════════════════════════════
   1. STORAGE — localStorage abstraction
════════════════════════════════════════════════════════ */
const Storage = {
  get(key, fallback = null) {
    try {
      const val = localStorage.getItem(key);
      return val !== null ? JSON.parse(val) : fallback;
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch {}
  }
};

/* ════════════════════════════════════════════════════════
   2. STATE — global application state
════════════════════════════════════════════════════════ */
const State = {
  // Active session
  currentCards: [],        // cards being studied
  currentIndex: 0,
  currentStep: 1,          // 1=chinese, 2=pinyin, 3=full
  reverseMode: false,
  collectionName: '',

  // Persistent (loaded from localStorage)
  reviews: {},             // { cardId: { again,hard,good,easy, lastSeen } }
  difficult: new Set(),    // set of card IDs marked difficult
  customCollections: {},   // { name: [cards] }
  studyDays: {},           // { 'YYYY-MM-DD': count }

  // Stats counters (in memory + persisted)
  totalStudied: 0,
  totalReviews: 0,

  load() {
    this.reviews      = Storage.get('reviews', {});
    this.difficult    = new Set(Storage.get('difficult', []));
    this.customCollections = Storage.get('customCollections', {});
    this.studyDays    = Storage.get('studyDays', {});
    this.totalStudied = Storage.get('totalStudied', 0);
    this.totalReviews = Storage.get('totalReviews', 0);
  },

  save() {
    Storage.set('reviews', this.reviews);
    Storage.set('difficult', [...this.difficult]);
    Storage.set('customCollections', this.customCollections);
    Storage.set('studyDays', this.studyDays);
    Storage.set('totalStudied', this.totalStudied);
    Storage.set('totalReviews', this.totalReviews);
  },

  recordStudy(cardId) {
    const today = new Date().toISOString().split('T')[0];
    this.studyDays[today] = (this.studyDays[today] || 0) + 1;
    this.totalStudied++;
    this.save();
  },

  recordReview(cardId, rating) {
    if (!this.reviews[cardId]) {
      this.reviews[cardId] = { again: 0, hard: 0, good: 0, easy: 0, lastSeen: null };
    }
    this.reviews[cardId][rating]++;
    this.reviews[cardId].lastSeen = Date.now();
    this.totalReviews++;
    this.save();
  },

  getReviewSummary(cardId) {
    const r = this.reviews[cardId];
    if (!r) return null;
    const total = r.again + r.hard + r.good + r.easy;
    if (total === 0) return null;
    return `Seen ${total}× — A:${r.again} H:${r.hard} G:${r.good} E:${r.easy}`;
  },

  getRatingTotals() {
    let again = 0, hard = 0, good = 0, easy = 0;
    for (const r of Object.values(this.reviews)) {
      again += r.again; hard += r.hard; good += r.good; easy += r.easy;
    }
    return { again, hard, good, easy };
  },

  getStreak() {
    let streak = 0;
    const today = new Date();
    for (let i = 0; i < 365; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split('T')[0];
      if (this.studyDays[key]) streak++;
      else if (i > 0) break;
    }
    return streak;
  }
};

/* ════════════════════════════════════════════════════════
   3. ROUTER — screen navigation
════════════════════════════════════════════════════════ */
const Router = {
  screens: ['Home', 'Flashcard', 'Reading', 'Builder', 'Stats'],
  current: 'Home',

  go(name) {
    this.screens.forEach(s => {
      const el = document.getElementById(`screen${s}`);
      if (el) el.classList.add('hidden');
    });
    const target = document.getElementById(`screen${name}`);
    if (target) {
      target.classList.remove('hidden');
      this.current = name;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }
};

/* ════════════════════════════════════════════════════════
   4. THEME — dark/light toggle
════════════════════════════════════════════════════════ */
const Theme = {
  init() {
    const saved = Storage.get('theme', 'dark');
    document.documentElement.setAttribute('data-theme', saved);
    document.getElementById('themeToggle').addEventListener('click', () => this.toggle());
  },
  toggle() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    Storage.set('theme', next);
  }
};

/* ════════════════════════════════════════════════════════
   5. TOAST — notification system
════════════════════════════════════════════════════════ */
const Toast = {
  _timer: null,
  show(msg, duration = 2500) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._timer);
    this._timer = setTimeout(() => el.classList.remove('show'), duration);
  }
};

/* ════════════════════════════════════════════════════════
   6. MODAL — confirmation dialogs
════════════════════════════════════════════════════════ */
const Modal = {
  _resolve: null,
  show(title, body) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').textContent = body;
    document.getElementById('modalOverlay').classList.remove('hidden');
    return new Promise(res => { this._resolve = res; });
  },
  confirm() {
    document.getElementById('modalOverlay').classList.add('hidden');
    if (this._resolve) { this._resolve(true); this._resolve = null; }
  },
  cancel() {
    document.getElementById('modalOverlay').classList.add('hidden');
    if (this._resolve) { this._resolve(false); this._resolve = null; }
  },
  init() {
    document.getElementById('modalConfirm').addEventListener('click', () => this.confirm());
    document.getElementById('modalCancel').addEventListener('click', () => this.cancel());
    document.getElementById('modalOverlay').addEventListener('click', e => {
      if (e.target === document.getElementById('modalOverlay')) this.cancel();
    });
  }
};

/* ════════════════════════════════════════════════════════
   7. HOME — home screen, upload, built-in collections
════════════════════════════════════════════════════════ */
const Home = {
  // JSON template for users
  TEMPLATE: JSON.stringify([
    { id: 1, type: "word", chinese: "你好", pinyin: "nǐ hǎo", english: "hello", category: "greeting" },
    { id: 2, type: "word", chinese: "谢谢", pinyin: "xiè xie", english: "thank you", category: "greeting" },
    { id: 3, type: "sentence", chinese: "你叫什么名字？", pinyin: "nǐ jiào shén me míng zi?", english: "What is your name?", category: "greeting" }
  ], null, 2),

  // Built-in collection file mapping
  BUILTIN_FILES: {
    hsk1:   'data/hsk1.json',
    hsk2:   'data/hsk2.json',
    daily:  'data/daily.json',
    travel: 'data/travel.json',
  },

  BUILTIN_NAMES: {
    hsk1: 'HSK Level 1', hsk2: 'HSK Level 2',
    daily: 'Daily Conversation', travel: 'Travel Chinese'
  },

  init() {
    // Upload zone
    document.getElementById('fileInput').addEventListener('change', e => this.handleFile(e.target.files[0]));

    // Drag-and-drop on upload zone
    const zone = document.getElementById('uploadZone');
    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', e => {
      e.preventDefault();
      zone.classList.remove('dragover');
      const file = e.dataTransfer.files[0];
      if (file) this.handleFile(file);
    });

    // Template / sample buttons
    document.getElementById('copyTemplate').addEventListener('click', () => {
      navigator.clipboard?.writeText(this.TEMPLATE)
        .then(() => Toast.show('📋 Template copied to clipboard'))
        .catch(() => Toast.show('Copy failed — try manually'));
    });

    document.getElementById('downloadSample').addEventListener('click', () => {
      this.downloadJSON(this.TEMPLATE, 'hanzi-sample.json');
    });

    // Built-in collection buttons
    document.querySelectorAll('.collection-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.collection;
        this.loadBuiltin(key);
      });
    });

    // Difficult words
    document.getElementById('studyDifficult').addEventListener('click', () => {
      this.studyDifficultCards();
    });

    this.renderCustomCollections();
    this.updateDifficultCount();
  },

  async handleFile(file) {
    if (!file) return;
    const errEl = document.getElementById('uploadError');
    errEl.textContent = '';
    if (!file.name.endsWith('.json')) {
      errEl.textContent = '✗ File must be a .json file';
      return;
    }
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      this.validateAndStart(data, file.name.replace('.json', ''));
    } catch {
      errEl.textContent = '✗ Invalid JSON — check your file format';
    }
  },

  validateAndStart(data, name) {
    const errEl = document.getElementById('uploadError');
    if (!Array.isArray(data)) {
      errEl.textContent = '✗ JSON must be an array of card objects';
      return;
    }
    const valid = data.filter(d => d.chinese && d.english);
    if (valid.length === 0) {
      errEl.textContent = '✗ No valid cards found. Each card needs at least "chinese" and "english" fields.';
      return;
    }
    // Ensure IDs
    valid.forEach((c, i) => { if (!c.id) c.id = `upload_${i}_${Date.now()}`; });
    Toast.show(`✓ Loaded ${valid.length} cards from "${name}"`);
    Flashcard.start(valid, name);
    Router.go('Flashcard');
  },

  async loadBuiltin(key) {
    try {
      const resp = await fetch(this.BUILTIN_FILES[key]);
      if (!resp.ok) throw new Error();
      const data = await resp.json();
      Flashcard.start(data, this.BUILTIN_NAMES[key]);
      Router.go('Flashcard');
    } catch {
      // Fallback: use inline sample data if fetch fails (e.g., file:// protocol)
      Toast.show('⚠ Could not load file — try a local server or upload JSON directly', 3500);
    }
  },

  studyDifficultCards() {
    if (State.difficult.size === 0) return;
    // Gather difficult cards from all known sources
    const allCards = this._gatherAllKnownCards();
    const difficult = allCards.filter(c => State.difficult.has(String(c.id)));
    if (difficult.length === 0) {
      Toast.show('No difficult card data found. Study the collection first.');
      return;
    }
    Flashcard.start(difficult, 'Difficult Words ★');
    Router.go('Flashcard');
  },

  _gatherAllKnownCards() {
    // Merge cards from custom collections
    const all = [];
    for (const cards of Object.values(State.customCollections)) {
      all.push(...cards);
    }
    return all;
  },

  renderCustomCollections() {
    const list = document.getElementById('customCollectionsList');
    const names = Object.keys(State.customCollections);
    if (names.length === 0) {
      list.innerHTML = '<p class="empty-state">No custom collections yet.<br/>Use the Builder to create one.</p>';
      return;
    }
    list.innerHTML = names.map(name => {
      const cards = State.customCollections[name];
      return `
        <div class="custom-coll-item">
          <button class="custom-coll-btn" data-name="${escHtml(name)}">${escHtml(name)}</button>
          <span class="custom-coll-meta">${cards.length} cards</span>
        </div>`;
    }).join('');
    list.querySelectorAll('.custom-coll-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.name;
        const cards = State.customCollections[name];
        if (cards?.length) {
          Flashcard.start(cards, name);
          Router.go('Flashcard');
        }
      });
    });
  },

  updateDifficultCount() {
    const n = State.difficult.size;
    document.getElementById('difficultCount').textContent = `${n} card${n !== 1 ? 's' : ''} marked`;
    document.getElementById('studyDifficult').disabled = n === 0;
  },

  downloadJSON(content, filename) {
    const blob = new Blob([content], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
};

/* ════════════════════════════════════════════════════════
   8. FLASHCARD — review engine
════════════════════════════════════════════════════════ */
const Flashcard = {
  start(cards, name) {
    State.currentCards = [...cards];
    State.currentIndex = 0;
    State.currentStep  = 1;
    State.reverseMode  = false;
    State.collectionName = name;

    // Reset toggle button
    document.getElementById('reverseMode').classList.remove('active');

    this.render();
  },

  render() {
    const cards  = State.currentCards;
    const index  = State.currentIndex;
    const step   = State.currentStep;
    const card   = cards[index];
    const rev    = State.reverseMode;
    const total  = cards.length;

    if (!card) return;

    // Header
    document.getElementById('fcCollectionName').textContent = State.collectionName;
    document.getElementById('fcProgress').textContent = `${index + 1} / ${total}`;
    document.getElementById('fcCounter').textContent = `Card ${index + 1} of ${total}`;

    // Progress bar
    document.getElementById('progressBar').style.width = `${((index + 1) / total) * 100}%`;

    // Difficult marker
    const dm = document.getElementById('difficultMarker');
    const isDifficult = State.difficult.has(String(card.id));
    dm.classList.toggle('marked', isDifficult);
    dm.title = isDifficult ? 'Remove from Difficult' : 'Mark as Difficult';

    // Determine what to show per step + mode
    const chinese = card.chinese || '';
    const pinyin  = card.pinyin  || '';
    const english = card.english || '';
    const cat     = card.category || card.type || '';

    // Hide all steps
    document.getElementById('stepChinese').classList.add('hidden');
    document.getElementById('stepPinyin').classList.add('hidden');
    document.getElementById('stepFull').classList.add('hidden');
    document.getElementById('evalRow').classList.add('hidden');

    if (!rev) {
      // Normal mode: Chinese → Pinyin → English
      this._setChineseContent(chinese, pinyin, english, cat);
      if (step === 1) {
        document.getElementById('stepChinese').classList.remove('hidden');
      } else if (step === 2) {
        document.getElementById('stepPinyin').classList.remove('hidden');
      } else {
        document.getElementById('stepFull').classList.remove('hidden');
        document.getElementById('evalRow').classList.remove('hidden');
      }
    } else {
      // Reverse mode: English → Chinese → Chinese+Pinyin+English
      this._setReverseContent(chinese, pinyin, english, cat);
      if (step === 1) {
        // Show English in the "Chinese" step slot (repurposed)
        document.getElementById('cardChinese').textContent = english;
        document.getElementById('stepChinese').classList.remove('hidden');
      } else if (step === 2) {
        document.getElementById('cardChinese2').textContent = chinese;
        document.getElementById('cardPinyin').textContent = ''; // hide pinyin in step 2 reverse
        document.getElementById('stepPinyin').classList.remove('hidden');
      } else {
        document.getElementById('stepFull').classList.remove('hidden');
        document.getElementById('evalRow').classList.remove('hidden');
      }
    }

    // Review mini
    const summary = State.getReviewSummary(String(card.id));
    document.getElementById('reviewMini').textContent = summary || '';

    // Reveal button label
    this._updateRevealButton(step);

    // Record study
    if (step === 1) State.recordStudy(card.id);
  },

  _setChineseContent(chinese, pinyin, english, cat) {
    document.getElementById('cardChinese').textContent  = chinese;
    document.getElementById('cardChinese2').textContent = chinese;
    document.getElementById('cardPinyin').textContent   = pinyin;
    document.getElementById('cardChinese3').textContent = chinese;
    document.getElementById('cardPinyin2').textContent  = pinyin;
    document.getElementById('cardEnglish').textContent  = english;
    document.getElementById('cardCategory').textContent = cat;
  },

  _setReverseContent(chinese, pinyin, english, cat) {
    // Step 1: show english in big slot
    document.getElementById('cardChinese').textContent  = english;
    // Step 2: show chinese
    document.getElementById('cardChinese2').textContent = chinese;
    document.getElementById('cardPinyin').textContent   = pinyin;
    // Step 3: full
    document.getElementById('cardChinese3').textContent = chinese;
    document.getElementById('cardPinyin2').textContent  = pinyin;
    document.getElementById('cardEnglish').textContent  = english;
    document.getElementById('cardCategory').textContent = cat;
  },

  _updateRevealButton(step) {
    const btn = document.getElementById('fcReveal');
    if (step === 1) {
      btn.textContent = State.reverseMode ? 'Show Chinese' : 'Show Pinyin';
      btn.disabled = false;
    } else if (step === 2) {
      btn.textContent = 'Show Meaning';
      btn.disabled = false;
    } else {
      btn.textContent = '✓ Revealed';
      btn.disabled = true;
    }
  },

  reveal() {
    if (State.currentStep < 3) {
      State.currentStep++;
      this.render();
      // Animate card
      const inner = document.getElementById('cardInner');
      inner.style.transform = 'scale(1.01)';
      setTimeout(() => inner.style.transform = '', 120);
    }
  },

  next() {
    if (State.currentIndex < State.currentCards.length - 1) {
      State.currentIndex++;
      State.currentStep = 1;
      this.render();
    } else {
      Toast.show('🎉 End of collection!');
    }
  },

  prev() {
    if (State.currentIndex > 0) {
      State.currentIndex--;
      State.currentStep = 1;
      this.render();
    }
  },

  toggleReverse() {
    State.reverseMode = !State.reverseMode;
    State.currentStep = 1;
    document.getElementById('reverseMode').classList.toggle('active', State.reverseMode);
    Toast.show(State.reverseMode ? '↔ Reverse mode ON' : '↔ Normal mode');
    this.render();
  },

  shuffle() {
    // Fisher-Yates shuffle
    const arr = State.currentCards;
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    State.currentIndex = 0;
    State.currentStep  = 1;
    Toast.show('🔀 Cards shuffled');
    this.render();
  },

  rate(rating) {
    const card = State.currentCards[State.currentIndex];
    if (!card) return;
    State.recordReview(String(card.id), rating);
    // Color flash feedback
    const inner = document.getElementById('cardInner');
    const colors = { again: '#e05252', hard: '#e09052', good: '#52a8e0', easy: '#52c47a' };
    inner.style.boxShadow = `0 0 0 2px ${colors[rating]}`;
    setTimeout(() => inner.style.boxShadow = '', 400);

    const labels = { again: 'Try again', hard: 'Hard — noted', good: 'Good work!', easy: 'Easy — great!' };
    Toast.show(labels[rating], 1400);

    // Auto advance after brief pause
    setTimeout(() => this.next(), 350);
  },

  toggleDifficult() {
    const card = State.currentCards[State.currentIndex];
    if (!card) return;
    const id = String(card.id);
    if (State.difficult.has(id)) {
      State.difficult.delete(id);
      Toast.show('⭐ Removed from Difficult');
    } else {
      State.difficult.add(id);
      Toast.show('★ Marked as Difficult');
    }
    State.save();
    Home.updateDifficultCount();
    this.render();
  },

  init() {
    document.getElementById('fcBack').addEventListener('click', () => {
      Router.go('Home');
      Home.renderCustomCollections();
      Home.updateDifficultCount();
    });
    document.getElementById('fcReveal').addEventListener('click', () => this.reveal());
    document.getElementById('fcNext').addEventListener('click',   () => this.next());
    document.getElementById('fcPrev').addEventListener('click',   () => this.prev());
    document.getElementById('reverseMode').addEventListener('click', () => this.toggleReverse());
    document.getElementById('shuffleBtn').addEventListener('click',  () => this.shuffle());
    document.getElementById('difficultMarker').addEventListener('click', () => this.toggleDifficult());

    // Eval buttons
    document.getElementById('evalRow').addEventListener('click', e => {
      const btn = e.target.closest('.eval-btn');
      if (btn) this.rate(btn.dataset.rating);
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', e => {
      if (Router.current !== 'Flashcard') return;
      switch (e.key) {
        case 'ArrowRight': case ' ': e.preventDefault();
          if (State.currentStep < 3) this.reveal(); else this.next(); break;
        case 'ArrowLeft':  e.preventDefault(); this.prev(); break;
        case '1': this.rate('again'); break;
        case '2': this.rate('hard');  break;
        case '3': this.rate('good');  break;
        case '4': this.rate('easy');  break;
      }
    });
  }
};

/* ════════════════════════════════════════════════════════
   9. READING — reading practice mode
════════════════════════════════════════════════════════ */
const Reading = {
  cards: [],
  index: 0,
  showPinyin: false,
  showTranslation: false,

  start(cards, name) {
    // Filter to sentences or use all
    const sentences = cards.filter(c => c.type === 'sentence' || (c.chinese && c.chinese.length > 4));
    this.cards = sentences.length ? sentences : cards;
    this.index = 0;
    this.render();
    Router.go('Reading');
  },

  render() {
    const card = this.cards[this.index];
    if (!card) return;
    const total = this.cards.length;

    document.getElementById('readProgress').textContent = `${this.index + 1} / ${total}`;
    document.getElementById('readProgressBar').style.width = `${((this.index + 1) / total) * 100}%`;
    document.getElementById('readChinese').textContent = card.chinese;
    document.getElementById('readPinyin').textContent  = card.pinyin || '';
    document.getElementById('readEnglish').textContent = card.english || '';

    // Reset reveal state
    this.showPinyin = false;
    this.showTranslation = false;
    document.getElementById('readPinyin').classList.add('hidden');
    document.getElementById('readEnglish').classList.add('hidden');

    // Button states
    document.getElementById('readShowPinyin').disabled      = !card.pinyin;
    document.getElementById('readShowTranslation').disabled = false;
  },

  init() {
    document.getElementById('readBack').addEventListener('click', () => Router.go('Home'));

    document.getElementById('readShowPinyin').addEventListener('click', () => {
      this.showPinyin = true;
      document.getElementById('readPinyin').classList.remove('hidden');
      document.getElementById('readShowPinyin').disabled = true;
    });

    document.getElementById('readShowTranslation').addEventListener('click', () => {
      this.showTranslation = true;
      document.getElementById('readEnglish').classList.remove('hidden');
      document.getElementById('readShowTranslation').disabled = true;
    });

    document.getElementById('readNext').addEventListener('click', () => {
      if (this.index < this.cards.length - 1) {
        this.index++;
        this.render();
      } else {
        Toast.show('🎉 End of reading set!');
      }
    });
  }
};

/* ════════════════════════════════════════════════════════
   10. BUILDER — collection creation & management
════════════════════════════════════════════════════════ */
const Builder = {
  activeCollection: null, // name string

  init() {
    document.getElementById('builderBack').addEventListener('click', () => {
      Router.go('Home');
      Home.renderCustomCollections();
    });

    document.getElementById('newCollection').addEventListener('click', () => this.createNew());

    document.getElementById('collectionNameInput').addEventListener('input', e => {
      if (this.activeCollection !== null) {
        this.renameCollection(this.activeCollection, e.target.value);
      }
    });

    document.getElementById('deleteCollection').addEventListener('click', () => this.deleteActive());
    document.getElementById('addCardBtn').addEventListener('click', () => this.addCard());
    document.getElementById('studyThisCollection').addEventListener('click', () => {
      if (this.activeCollection) {
        const cards = State.customCollections[this.activeCollection];
        if (cards?.length) {
          Flashcard.start(cards, this.activeCollection);
          Router.go('Flashcard');
        }
      }
    });

    this.renderCollectionList();
  },

  createNew() {
    const name = `Collection ${Object.keys(State.customCollections).length + 1}`;
    State.customCollections[name] = [];
    State.save();
    this.renderCollectionList();
    this.selectCollection(name);
  },

  renameCollection(oldName, newName) {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return;
    if (State.customCollections[trimmed] !== undefined) {
      Toast.show('A collection with that name already exists');
      return;
    }
    State.customCollections[trimmed] = State.customCollections[oldName];
    delete State.customCollections[oldName];
    this.activeCollection = trimmed;
    State.save();
    this.renderCollectionList();
    // Re-highlight active item
    document.querySelectorAll('.builder-coll-item').forEach(el => {
      el.classList.toggle('active', el.dataset.name === trimmed);
    });
  },

  async deleteActive() {
    if (!this.activeCollection) return;
    const ok = await Modal.show('Delete Collection', `Delete "${this.activeCollection}" and all its cards?`);
    if (!ok) return;
    delete State.customCollections[this.activeCollection];
    this.activeCollection = null;
    State.save();
    this.renderCollectionList();
    document.getElementById('editorEmpty').classList.remove('hidden');
    document.getElementById('editorActive').classList.add('hidden');
  },

  selectCollection(name) {
    this.activeCollection = name;
    const cards = State.customCollections[name] || [];
    document.getElementById('editorEmpty').classList.add('hidden');
    document.getElementById('editorActive').classList.remove('hidden');
    document.getElementById('collectionNameInput').value = name;
    document.getElementById('editorMeta').textContent = `${cards.length} card${cards.length !== 1 ? 's' : ''}`;
    this.renderCardList();

    // Highlight in sidebar
    document.querySelectorAll('.builder-coll-item').forEach(el => {
      el.classList.toggle('active', el.dataset.name === name);
    });
  },

  addCard() {
    if (!this.activeCollection) return;
    const chinese  = document.getElementById('formChinese').value.trim();
    const pinyin   = document.getElementById('formPinyin').value.trim();
    const english  = document.getElementById('formEnglish').value.trim();
    const category = document.getElementById('formCategory').value.trim();
    const type     = document.getElementById('formType').value;

    const fb = document.getElementById('formFeedback');
    if (!chinese || !english) {
      fb.textContent = '✗ Chinese and English are required';
      fb.style.color = 'var(--danger)';
      return;
    }

    const card = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      type, chinese, pinyin, english, category
    };

    State.customCollections[this.activeCollection].push(card);
    State.save();

    // Clear form
    ['formChinese','formPinyin','formEnglish','formCategory'].forEach(id => {
      document.getElementById(id).value = '';
    });
    fb.textContent = '✓ Card added!';
    fb.style.color = 'var(--success)';
    setTimeout(() => fb.textContent = '', 2000);

    this.renderCardList();
    const cnt = State.customCollections[this.activeCollection].length;
    document.getElementById('editorMeta').textContent = `${cnt} card${cnt !== 1 ? 's' : ''}`;
    this.renderCollectionList();
  },

  deleteCard(cardId) {
    if (!this.activeCollection) return;
    State.customCollections[this.activeCollection] =
      State.customCollections[this.activeCollection].filter(c => c.id !== cardId);
    State.save();
    this.renderCardList();
    const cnt = State.customCollections[this.activeCollection].length;
    document.getElementById('editorMeta').textContent = `${cnt} card${cnt !== 1 ? 's' : ''}`;
    this.renderCollectionList();
  },

  renderCollectionList() {
    const container = document.getElementById('builderCollectionList');
    const names = Object.keys(State.customCollections);
    if (names.length === 0) {
      container.innerHTML = '<p class="empty-state" style="font-size:0.8rem;color:var(--muted)">No collections yet</p>';
      return;
    }
    container.innerHTML = names.map(name => {
      const cnt = State.customCollections[name].length;
      return `<button class="builder-coll-item ${name === this.activeCollection ? 'active' : ''}" data-name="${escHtml(name)}">
        <span>${escHtml(name)}</span>
        <span class="builder-coll-meta">${cnt}</span>
      </button>`;
    }).join('');
    container.querySelectorAll('.builder-coll-item').forEach(el => {
      el.addEventListener('click', () => this.selectCollection(el.dataset.name));
    });
  },

  renderCardList() {
    const list = document.getElementById('cardList');
    const cnt  = document.getElementById('cardListCount');
    const studyBtn = document.getElementById('studyThisCollection');
    if (!this.activeCollection) return;
    const cards = State.customCollections[this.activeCollection] || [];
    cnt.textContent = cards.length;
    studyBtn.disabled = cards.length === 0;

    if (cards.length === 0) {
      list.innerHTML = '<p class="empty-state" style="padding:16px 0;">No cards yet — add one above.</p>';
      return;
    }
    list.innerHTML = cards.map(c => `
      <div class="card-list-item">
        <span class="cli-chinese">${escHtml(c.chinese)}</span>
        <span class="cli-pinyin">${escHtml(c.pinyin || '—')}</span>
        <span class="cli-english">${escHtml(c.english)}</span>
        <button class="cli-delete" data-id="${c.id}" title="Delete card" aria-label="Delete card">✕</button>
      </div>`).join('');
    list.querySelectorAll('.cli-delete').forEach(btn => {
      btn.addEventListener('click', () => this.deleteCard(btn.dataset.id));
    });
  }
};

/* ════════════════════════════════════════════════════════
   11. STATS — statistics & canvas charts
════════════════════════════════════════════════════════ */
const Stats = {
  render() {
    const totals = State.getRatingTotals();
    const totalR = totals.again + totals.hard + totals.good + totals.easy;

    document.getElementById('statTotal').textContent    = State.totalStudied;
    document.getElementById('statDifficult').textContent = State.difficult.size;
    document.getElementById('statReviews').textContent  = State.totalReviews;
    document.getElementById('statStreak').textContent   = State.getStreak();
    document.getElementById('numAgain').textContent     = totals.again;
    document.getElementById('numHard').textContent      = totals.hard;
    document.getElementById('numGood').textContent      = totals.good;
    document.getElementById('numEasy').textContent      = totals.easy;

    // Animated rating bars
    const max = Math.max(totals.again, totals.hard, totals.good, totals.easy, 1);
    setTimeout(() => {
      document.getElementById('barAgain').style.width = `${(totals.again / max) * 100}%`;
      document.getElementById('barHard').style.width  = `${(totals.hard  / max) * 100}%`;
      document.getElementById('barGood').style.width  = `${(totals.good  / max) * 100}%`;
      document.getElementById('barEasy').style.width  = `${(totals.easy  / max) * 100}%`;
    }, 80);

    this.drawRatingsChart(totals, totalR);
    this.drawActivityChart();
  },

  drawRatingsChart(totals, total) {
    const canvas = document.getElementById('ratingsChart');
    const ctx    = canvas.getContext('2d');
    const dpr    = window.devicePixelRatio || 1;
    const W = canvas.offsetWidth || 400;
    const H = 220;
    canvas.width  = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width  = W + 'px';
    canvas.style.height = H + 'px';
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    const textColor = isDark ? '#8a8599' : '#6b6558';

    const data   = [totals.again, totals.hard, totals.good, totals.easy];
    const colors = ['#e05252', '#e09052', '#52a8e0', '#52c47a'];
    const labels = ['Again', 'Hard', 'Good', 'Easy'];
    const barW   = 40;
    const gap    = (W - data.length * barW) / (data.length + 1);
    const maxVal = Math.max(...data, 1);
    const chartH = H - 48;

    // Grid lines
    ctx.strokeStyle = gridColor;
    ctx.lineWidth   = 1;
    for (let i = 0; i <= 4; i++) {
      const y = 16 + ((chartH) / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    data.forEach((val, i) => {
      const x   = gap + i * (barW + gap);
      const bH  = (val / maxVal) * chartH;
      const y   = 16 + chartH - bH;

      // Bar with rounded top
      const r = Math.min(6, barW / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + barW - r, y);
      ctx.quadraticCurveTo(x + barW, y, x + barW, y + r);
      ctx.lineTo(x + barW, y + bH);
      ctx.lineTo(x, y + bH);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
      ctx.fillStyle = colors[i];
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.globalAlpha = 1;

      // Value label
      if (val > 0) {
        ctx.fillStyle = colors[i];
        ctx.font = `600 12px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(val, x + barW / 2, y - 6);
      }

      // X label
      ctx.fillStyle = textColor;
      ctx.font = '12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(labels[i], x + barW / 2, H - 8);
    });
  },

  drawActivityChart() {
    const canvas = document.getElementById('activityChart');
    const ctx    = canvas.getContext('2d');
    const dpr    = window.devicePixelRatio || 1;
    const W = canvas.offsetWidth || 400;
    const H = 220;
    canvas.width  = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width  = W + 'px';
    canvas.style.height = H + 'px';
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    const textColor = isDark ? '#8a8599' : '#6b6558';
    const accentColor = '#E63946';

    // Build last 7 days data
    const days   = [];
    const values = [];
    const today  = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split('T')[0];
      days.push(['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]);
      values.push(State.studyDays[key] || 0);
    }

    const maxVal = Math.max(...values, 1);
    const padL = 32, padR = 16, padT = 16, padB = 36;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;
    const stepX  = chartW / (days.length - 1);

    // Grid
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padT + (chartH / 4) * i;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    }

    // Area fill
    const grad = ctx.createLinearGradient(0, padT, 0, H - padB);
    grad.addColorStop(0, 'rgba(230,57,70,0.25)');
    grad.addColorStop(1, 'rgba(230,57,70,0)');
    ctx.beginPath();
    ctx.moveTo(padL, H - padB);
    values.forEach((v, i) => {
      const x = padL + i * stepX;
      const y = padT + chartH - (v / maxVal) * chartH;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.lineTo(padL + (days.length - 1) * stepX, H - padB);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Line
    ctx.beginPath();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    values.forEach((v, i) => {
      const x = padL + i * stepX;
      const y = padT + chartH - (v / maxVal) * chartH;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Dots + labels
    values.forEach((v, i) => {
      const x = padL + i * stepX;
      const y = padT + chartH - (v / maxVal) * chartH;

      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = v > 0 ? accentColor : gridColor;
      ctx.fill();
      if (v > 0) {
        ctx.strokeStyle = isDark ? '#0f0f14' : '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      if (v > 0) {
        ctx.fillStyle = accentColor;
        ctx.font = '500 10px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(v, x, y - 10);
      }

      ctx.fillStyle = textColor;
      ctx.font = '11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(days[i], x, H - 6);
    });
  },

  init() {
    document.getElementById('statsBack').addEventListener('click', () => Router.go('Home'));
    document.getElementById('resetStats').addEventListener('click', async () => {
      const ok = await Modal.show('Reset Statistics', 'This will clear all review history and study data. Are you sure?');
      if (!ok) return;
      State.reviews      = {};
      State.studyDays    = {};
      State.totalStudied = 0;
      State.totalReviews = 0;
      State.save();
      this.render();
      Toast.show('Stats reset');
    });
  }
};

/* ════════════════════════════════════════════════════════
   UTILITY — HTML escape
════════════════════════════════════════════════════════ */
function escHtml(str) {
  return String(str ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* ════════════════════════════════════════════════════════
   12. INIT — app bootstrap
════════════════════════════════════════════════════════ */
function init() {
  State.load();
  Theme.init();
  Modal.init();
  Home.init();
  Flashcard.init();
  Reading.init();
  Builder.init();
  Stats.init();

  // Nav links
  document.getElementById('navBrand').addEventListener('click', () => {
    Router.go('Home');
    Home.renderCustomCollections();
    Home.updateDifficultCount();
  });

  document.getElementById('navStats').addEventListener('click', () => {
    Router.go('Stats');
    Stats.render();
  });

  document.getElementById('navBuilder').addEventListener('click', () => {
    Router.go('Builder');
    Builder.renderCollectionList();
  });

  // Add "Reading Practice" entry points to built-in collections
  // (accessible via shift-click on collection buttons)
  document.querySelectorAll('.collection-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      if (e.shiftKey) {
        // Shift+click = reading mode
        const key = btn.dataset.collection;
        try {
          const resp = await fetch(Home.BUILTIN_FILES[key]);
          const data = await resp.json();
          Reading.start(data, Home.BUILTIN_NAMES[key]);
        } catch {
          Toast.show('Could not load for reading practice', 2500);
        }
      }
      // Normal click handled by Home.init listener
    });
  });

  // Reading mode also accessible from flashcard header
  // (we wire it so that during flashcard, pressing 'R' goes to reading mode)
  document.addEventListener('keydown', e => {
    if (Router.current === 'Flashcard' && e.key === 'r') {
      Reading.start(State.currentCards, State.collectionName);
    }
  });

  Router.go('Home');
}

// Start when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
