import { getSupabase, EDGE_FUNCTION_URL, GOOGLE_HEALTH_SYNC_URL } from './supabaseClient.js';

const STORAGE_KEY = 'recomp_duo_v2';
const CODE_KEY = 'recomp_duo_code_v2';
const TOTAL_DAYS = 63;
const MAX_REST_DAYS_PER_WEEK = 2;
const WORKOUT_TAGS = ['Strength A', 'Strength B', 'Strength C', 'Run', 'Rest'];
const MEAL_KEYS = [
  { key: 'breakfast', label: 'Breakfast', placeholder: 'e.g., Greek yogurt & berries' },
  { key: 'lunch', label: 'Lunch', placeholder: 'e.g., Grilled chicken bowl' },
  { key: 'snack', label: 'Snack', placeholder: 'e.g., Protein shake & apple' },
  { key: 'dinner', label: 'Dinner', placeholder: 'e.g., Salmon, rice & broccoli' }
];
const HABITS = [
  { key: 'workout', label: 'Workout / Run', short: 'Train', desc: 'Session or Rest (max 2/wk)' },
  { key: 'protein', label: 'Hit Protein Target', short: 'Protein', desc: 'Stay on macro goal' },
  { key: 'calories', label: 'Stayed in Calorie Target', short: 'Calories', desc: 'Respect daily budget' },
  { key: 'steps', label: 'Daily Steps', short: 'Steps', desc: 'Auto-tracked from step count' }
];
const PHASES = [
  { id: 1, title: 'Phase 1: Base & Adaptation', subtitle: 'Build consistency, lock in protein & daily steps', weeks: [1, 2, 3] },
  { id: 2, title: 'Phase 2: Overload & Conditioning', subtitle: 'Progressive strength overload & steady cardio pace', weeks: [4, 5, 6] },
  { id: 3, title: 'Phase 3: Peak & Consolidation', subtitle: 'Maintain intensity, refine nutrition & finish strong', weeks: [7, 8, 9] }
];
const MILESTONE_SEEN_KEY = 'recomp_duo_milestone_seen_v2';
const STREAK_PICKS_KEY = 'recomp_duo_streak_picks_v1';

const STREAK_MOTIVATIONS = [
  'Keep going—you two are building unstoppable momentum.',
  'Three straight days locked in! Small wins stack into big changes.',
  'Consistency beats perfection. You are right on rhythm together.',
  'Habit circuit active: Day 3 is where discipline turns into autopilot.',
  'Strong energy, zero excuses. Four more days to unlock your reward!'
];

const STREAK_GIFT_IDEAS = [
  { title: 'Cozy Dinner Date', desc: 'Celebrate together with two mains and a shared dessert or wine.' },
  { title: '€50 Amazon Gift Card', desc: 'One surprise voucher worth €50 for a treat you actually want.' },
  { title: 'Specialty Coffee & Brunch', desc: 'Slow weekend brunch date with great coffee and pastries.' },
  { title: 'Cinema Night + Snacks', desc: 'Movie tickets plus popcorn and drinks—phones on silent.' },
  { title: 'Sushi / Ramen Feast Night', desc: 'Skip cooking and order your favorite takeout spread at home.' },
  { title: 'Home Spa & Relax Kit', desc: 'Bath salts, candles, massage oil, or sheet masks for recovery.' },
  { title: 'New Gym Gear (€50)', desc: 'Fresh workout socks, resistance bands, bottle, or lifting straps.' },
  { title: 'Arcade / Bowling / Mini-Golf', desc: 'A playful date night out competing off the scale.' },
  { title: 'Museum or Day-Trip Tickets', desc: 'Two tickets to an exhibit or a spontaneous nearby town trip.' },
  { title: 'Chef Night at Home', desc: 'Buy premium ingredients and cook a restaurant-level meal together.' }
];

const STREAK_PENALTIES = [
  { title: '30 Minutes of Cycling', desc: 'Hop on the bike for 30 steady minutes to reset your momentum.' },
  { title: '15 Minutes of Jump Rope', desc: 'Break a sharp sweat with 15 minutes of jump rope.' },
  { title: 'No Netflix for One Day', desc: 'Skip Netflix tonight—swap screen time for a walk or early sleep.' },
  { title: 'Move €50 to Savings', desc: 'Transfer €50 from your personal account into savings today.' }
];

function getPickedIndex(eventKey, length) {
  try {
    const store = JSON.parse(localStorage.getItem(STREAK_PICKS_KEY) || '{}');
    if (typeof store[eventKey] === 'number' && store[eventKey] >= 0 && store[eventKey] < length) {
      return store[eventKey];
    }
    const idx = Math.floor(Math.random() * length);
    store[eventKey] = idx;
    localStorage.setItem(STREAK_PICKS_KEY, JSON.stringify(store));
    return idx;
  } catch {
    return Math.floor(Math.random() * length);
  }
}

function getDuoMissedStreak() {
  const today = todayStr();
  if (today < state.startDate) return 0;
  const elapsed = diffDays(state.startDate, today) + 1;
  if (elapsed < 3) return 0;
  const maxEnd = addDays(state.startDate, TOTAL_DAYS - 1);
  let d = today > maxEnd ? maxEnd : today;
  // If today hasn't ended yet and isn't missed? Count consecutive incomplete challenge days backwards
  let missed = 0;
  while (missed < TOTAL_DAYS && d >= state.startDate && !isDuoDayComplete(d)) {
    missed++;
    d = addDays(d, -1);
  }
  return missed;
}

const ZERO_STREAK_QUOTES = [
  '"We are what we repeatedly do. Excellence, then, is not an act, but a habit." — Aristotle',
  '"Small daily improvements over time lead to stunning results." — Robin Sharma',
  '"You do not rise to the level of your goals. You fall to the level of your systems." — James Clear',
  '"Discipline is choosing between what you want now and what you want most." — Abraham Lincoln',
  '"Day one or one day. You decide."'
];

function getActiveStreakEvent() {
  const ds = getDuoStreak();
  if (ds >= 7 && ds % 7 === 0) {
    const cycle = Math.floor(ds / 7);
    const eventKey = `${state.startDate}:gift:${ds}`;
    return {
      type: 'gift',
      autoShow: true,
      streak: ds,
      eventKey,
      kicker: `7-Day Reward Unlocked · Cycle #${cycle}`,
      headline: `${ds} DAYS`,
      message: 'You nailed a fresh 7-day Duo Streak! Your random €50 gift voucher is locked in:',
      item: STREAK_GIFT_IDEAS[getPickedIndex(eventKey, STREAK_GIFT_IDEAS.length)]
    };
  }
  if (ds === 3) {
    const eventKey = `${state.startDate}:up:${ds}`;
    return {
      type: 'up',
      autoShow: true,
      streak: ds,
      eventKey,
      kicker: '3-Day Duo Streak',
      headline: '3 DAYS',
      message: STREAK_MOTIVATIONS[getPickedIndex(eventKey, STREAK_MOTIVATIONS.length)],
      item: null
    };
  }
  const missed = getDuoMissedStreak();
  if (missed >= 3) {
    const eventKey = `${state.startDate}:down:${missed}`;
    return {
      type: 'down',
      autoShow: true,
      streak: -missed,
      eventKey,
      kicker: `${missed} Missed Days in a Row`,
      headline: `-${missed} DAYS`,
      message: 'Reset time! Your random negative reward for missing 3+ continuous days:',
      item: STREAK_PENALTIES[getPickedIndex(eventKey, STREAK_PENALTIES.length)]
    };
  }
  if (ds === 0) {
    const eventKey = `${state.startDate}:zero:${todayStr()}`;
    return {
      type: 'zero',
      autoShow: false,
      streak: 0,
      eventKey,
      kicker: 'Start Your Duo Streak',
      headline: '0 DAYS',
      message: `Both ${state.users.p1.name} and ${state.users.p2.name} must complete today's core goals (Workout or Steps + Protein or Calories) to lock in a day. Hit 3 days for a boost, and 7 straight days for a surprise €50 gift!`,
      item: {
        title: 'Daily Spark',
        desc: ZERO_STREAK_QUOTES[getPickedIndex(eventKey, ZERO_STREAK_QUOTES.length)]
      }
    };
  }
  return null;
}

const STREAK_EVENT_ICONS = {
  gift: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C9 3 12 8 12 8s3-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>',
  up: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>',
  down: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/></svg>',
  zero: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>'
};

function showStreakEventModal(ev = null) {
  const event = ev || getActiveStreakEvent();
  if (!event) return;
  const existing = document.querySelector('.milestone-backdrop');
  if (existing) existing.remove();

  const isPenalty = event.type === 'down';
  const isZero = event.type === 'zero';
  const boxHead = isPenalty ? 'Negative Reward' : (isZero ? 'Motivation' : 'Your €50 Gift Voucher');
  const btnLabel = isPenalty ? 'Accepted' : (event.type === 'gift' ? 'Claimed!' : (isZero ? "Let's Go" : 'Keep Going'));

  const backdrop = document.createElement('div');
  backdrop.className = 'milestone-backdrop';
  backdrop.innerHTML = `
    <div class="milestone-modal ${isPenalty ? 'penalty' : ''}" role="dialog" aria-modal="true" aria-label="Duo Streak event">
      <div style="display:flex;justify-content:center;">
        <span class="duo-status-icon-btn ${event.type}" style="width:38px;height:38px;cursor:default;">
          ${STREAK_EVENT_ICONS[event.type]}
        </span>
      </div>
      <span class="milestone-kicker" style="${isPenalty ? 'color:#E8A194;' : ''}">${escapeHtml(event.kicker)}</span>
      <div class="milestone-num">${escapeHtml(event.headline)}</div>
      <p class="sub" style="font-size:13px;line-height:1.5;color:#DDD2C8;">${escapeHtml(event.message)}</p>
      ${event.item ? `
        <div class="milestone-gift ${isPenalty ? 'penalty' : ''}">
          <div class="milestone-gift-head">
            <span>${boxHead}</span>
          </div>
          ${!isZero ? `<div class="milestone-gift-title">${escapeHtml(event.item.title)}</div>` : ''}
          <div class="milestone-gift-desc" style="${isZero ? 'font-style:italic;color:#F5EFEA;' : ''}">${escapeHtml(event.item.desc)}</div>
        </div>
      ` : ''}
      <button id="ms-close" class="btn btn-primary" style="width:100%;background:${isPenalty ? '#E8A194' : 'var(--crema)'};color:#090605;margin-top:4px;">${btnLabel}</button>
    </div>
  `;
  backdrop.querySelector('#ms-close').onclick = () => backdrop.remove();
  backdrop.onclick = (e) => { if (e.target === backdrop) backdrop.remove(); };
  document.body.appendChild(backdrop);
}

function maybeAutoShowStreakEvent() {
  const ev = getActiveStreakEvent();
  if (!ev || !ev.autoShow) return;
  try {
    const seen = JSON.parse(localStorage.getItem(MILESTONE_SEEN_KEY) || '{}');
    if (seen[ev.eventKey]) return;
    seen[ev.eventKey] = true;
    localStorage.setItem(MILESTONE_SEEN_KEY, JSON.stringify(seen));
    showStreakEventModal(ev);
  } catch {
    showStreakEventModal(ev);
  }
}

function notifyDuoLockIn() {
  const ev = getActiveStreakEvent();
  if (ev && (ev.type === 'gift' || ev.type === 'up')) {
    showToast(ev.type === 'gift' ? `${ev.streak}-day Duo Streak! €50 gift unlocked!` : '3-day Duo Streak! Keep going!');
    maybeAutoShowStreakEvent();
  } else {
    const ds = getDuoStreak();
    showToast(`Duo Streak locked! ${ds} ${ds === 1 ? 'day' : 'days'} together`);
  }
}

// --- Date helpers ---
function toDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function parseDateStr(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function addDays(dateStr, delta) {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + delta);
  return toDateStr(d);
}
function diffDays(startStr, endStr) {
  return Math.round((parseDateStr(endStr) - parseDateStr(startStr)) / 86400000);
}
function formatShortDate(dateStr) {
  return parseDateStr(dateStr).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
function formatNiceDate(dateStr) {
  return parseDateStr(dateStr).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
function todayStr() { return toDateStr(new Date()); }
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function generateCode() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const rand = (n) => Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `duo-${rand(4)}-${rand(4)}`;
}

// --- Seeded Sample State ---
function emptyLog() {
  return {
    weight: null,
    stepCount: null,
    habits: { workout: false, workoutTag: '', protein: false, calories: false, steps: false },
    meals: {
      breakfast: { status: '', note: '', kcal: '', protein: '' },
      lunch: { status: '', note: '', kcal: '', protein: '' },
      snack: { status: '', note: '', kcal: '', protein: '' },
      dinner: { status: '', note: '', kcal: '', protein: '' }
    }
  };
}

function createSampleState() {
  const today = todayStr();
  const startDate = addDays(today, -9);
  const p1Weights = [68.4, 68.2, 68.3, 67.9, 67.7, 67.8, 67.5, 67.3, 67.1, 67.0];
  const p2Weights = [84.2, 84.0, 83.7, 83.9, 83.5, 83.2, 83.4, 83.0, 82.8, 82.7];
  const p1Steps = [9400, 8650, 9820, 11200, 8450, 9100, 10430, 8990, 9620, 10180];
  const p2Steps = [8920, 10240, 7420, 9650, 11300, 8840, 9120, 10540, 8310, 9450];
  const tags1 = ['Strength A', 'Run', '', 'Strength B', 'Run', 'Strength C', '', 'Strength A', 'Strength B', 'Run'];
  const tags2 = ['Strength A', 'Run', 'Strength B', '', 'Strength C', 'Run', '', 'Strength A', 'Run', 'Strength B'];

  const p1Meals = [
    { b: ['Greek yogurt parfait', 340, 26], l: ['Mediterranean chicken salad', 490, 42], s: ['Cottage cheese & berries', 190, 20], d: ['Baked cod, sweet potato & broccoli', 510, 40] },
    { b: ['Egg white omelette & spinach', 310, 28], l: ['Tuna brown rice bowl', 480, 38], s: ['Apple & peanut butter', 220, 7], d: ['Chicken fajita bowl', 520, 44] }
  ];
  const p2Meals = [
    { b: ['Oats, whey & blueberries', 420, 38], l: ['Grilled chicken quinoa bowl', 610, 48], s: ['Skyr & almonds', 240, 24], d: ['Seared salmon & greens', 640, 46] },
    { b: ['Scrambled eggs & sourdough', 450, 32], l: ['Turkey avocado wrap', 580, 44], s: ['Protein shake & banana', 260, 28], d: ['Lean beef stir-fry', 660, 50] }
  ];

  const logs = { p1: {}, p2: {} };
  for (let i = 0; i < 10; i++) {
    const d = addDays(startDate, i);
    const m1 = p1Meals[i % 2];
    const m2 = p2Meals[i % 2];
    const p1Miss = i === 2;
    const p2Miss = i === 4;
    logs.p1[d] = {
      weight: p1Weights[i],
      stepCount: p1Steps[i],
      habits: { workout: !!tags1[i], workoutTag: tags1[i], protein: true, calories: !p1Miss, steps: !p1Miss },
      meals: {
        breakfast: { status: 'on', note: m1.b[0], kcal: m1.b[1], protein: m1.b[2] },
        lunch: { status: 'on', note: m1.l[0], kcal: m1.l[1], protein: m1.l[2] },
        snack: { status: p1Miss ? 'off' : 'on', note: p1Miss ? 'Pastry with coffee' : m1.s[0], kcal: p1Miss ? 390 : m1.s[1], protein: p1Miss ? 6 : m1.s[2] },
        dinner: { status: 'on', note: m1.d[0], kcal: m1.d[1], protein: m1.d[2] }
      }
    };
    logs.p2[d] = {
      weight: p2Weights[i],
      stepCount: p2Steps[i],
      habits: { workout: !!tags2[i], workoutTag: tags2[i], protein: !p2Miss, calories: true, steps: true },
      meals: {
        breakfast: { status: 'on', note: m2.b[0], kcal: m2.b[1], protein: m2.b[2] },
        lunch: { status: 'on', note: m2.l[0], kcal: m2.l[1], protein: m2.l[2] },
        snack: { status: p2Miss ? 'off' : 'on', note: m2.s[0], kcal: m2.s[1], protein: m2.s[2] },
        dinner: { status: 'on', note: m2.d[0], kcal: m2.d[1], protein: m2.d[2] }
      }
    };
  }

  return {
    startDate,
    targetLossKg: 5,
    durationWeeks: 9,
    activeUserId: 'p1',
    users: {
      p1: { id: 'p1', name: 'Elisa', color: '#E5C199', startWeight: 68.4, heightCm: 165, targetCalories: 1650, targetProtein: 125, stepGoal: 8000 },
      p2: { id: 'p2', name: 'Tarang', color: '#B57A4E', startWeight: 84.2, heightCm: 178, targetCalories: 2150, targetProtein: 160, stepGoal: 8000 }
    },
    logs
  };
}

// --- Runtime State ---
let state = loadLocalState();
let challengeCode = detectInitialCode();
let syncStatus = 'local'; // 'local' | 'syncing' | 'live' | 'error'
let syncChannel = null;
let activeTab = 'dashboard';
let chartMode = 'steps';
let chartRange = 'day'; // 'day' | 'week' | '9w'
let selectedDate = todayStr();
let expandedWeeks = new Set([1, 2]);
let hoverDayIdx = null;
let healthPreview = null;

function detectInitialCode() {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = (params.get('code') || '').trim().toLowerCase();
  if (fromUrl.length >= 6) {
    localStorage.setItem(CODE_KEY, fromUrl);
    return fromUrl;
  }
  return (localStorage.getItem(CODE_KEY) || '').trim().toLowerCase();
}

function loadLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (p?.users?.p1 && p?.users?.p2 && p?.logs) {
        if (p.users.p1.name === 'Player 1') p.users.p1.name = 'Elisa';
        if (p.users.p2.name === 'Player 2') p.users.p2.name = 'Tarang';
        if (['#A47764', '#D49174'].includes(p.users.p1.color)) p.users.p1.color = '#E5C199';
        if (['#5E7A70', '#74A892'].includes(p.users.p2.color)) p.users.p2.color = '#B57A4E';
        return p;
      }
    }
  } catch (_) {}
  const seeded = createSampleState();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
}

function saveLocalState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
}

function setSyncStatus(status, label) {
  syncStatus = status;
  const pill = document.getElementById('sync-pill');
  const lbl = document.getElementById('sync-label');
  if (!pill || !lbl) return;
  pill.className = `sync-pill ${status === 'live' ? 'live' : status === 'syncing' ? 'syncing' : status === 'error' ? 'error' : ''}`;
  lbl.textContent = label || (status === 'live' ? 'Live' : status === 'syncing' ? 'Syncing…' : status === 'error' ? 'Offline' : 'Local');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.firstElementChild.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2300);
}

// --- Cloud Sync (Supabase + Realtime Broadcast) ---
async function connectCloud(code, { createIfMissing = false } = {}) {
  const normalized = (code || '').trim().toLowerCase();
  if (normalized.length < 6) {
    showToast('Code must be at least 6 characters');
    return false;
  }

  challengeCode = normalized;
  localStorage.setItem(CODE_KEY, normalized);
  setSyncStatus('syncing');

  const client = getSupabase(normalized);
  if (!client) return false;

  try {
    const { data: ch, error: chErr } = await client
      .from('challenges')
      .select('*')
      .eq('code', normalized)
      .maybeSingle();

    if (chErr) throw chErr;

    if (!ch) {
      if (!createIfMissing) {
        setSyncStatus('error', 'Not found');
        showToast('No challenge found for that code');
        return false;
      }
      // Create new cloud challenge seeded with current local state
      await pushChallengeConfig();
      await pushAllLogs();
    } else {
      await pullCloudData(ch);
    }

    subscribeRealtime(client, normalized);
    setSyncStatus('live', 'Live');
    renderAll();
    autoSyncGoogleHealth();
    return true;
  } catch (err) {
    console.error('Supabase connect error:', err);
    setSyncStatus('error', 'Offline');
    showToast('Could not connect — using local copy');
    return false;
  }
}

const GH_AUTOSYNC_KEY = 'recomp_gh_last_autosync_v1';
const GH_AUTOSYNC_COOLDOWN_MS = 15 * 60 * 1000;
let ghAutoSyncRunning = false;

async function autoSyncGoogleHealth() {
  if (!challengeCode || ghAutoSyncRunning) return;
  const last = Number(localStorage.getItem(GH_AUTOSYNC_KEY) || 0);
  if (Date.now() - last < GH_AUTOSYNC_COOLDOWN_MS) return;

  ghAutoSyncRunning = true;
  localStorage.setItem(GH_AUTOSYNC_KEY, String(Date.now()));
  try {
    let anyUpdated = false;
    await Promise.all(['p1', 'p2'].map(async (player) => {
      try {
        const statusRes = await fetch(
          `${GOOGLE_HEALTH_SYNC_URL}?action=status&code=${encodeURIComponent(challengeCode)}&player=${encodeURIComponent(player)}`
        );
        if (!statusRes.ok) return;
        const status = await statusRes.json();
        if (!status.configured || !status.connected) return;

        const syncRes = await fetch(GOOGLE_HEALTH_SYNC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: challengeCode, player, days: 3 })
        });
        if (!syncRes.ok) return;
        const data = await syncRes.json();
        if (data.updatedCount > 0) anyUpdated = true;
      } catch {
        // Ignore silent background sync errors
      }
    }));

    if (anyUpdated) {
      await pullCloudData();
      renderAll();
    }
  } finally {
    ghAutoSyncRunning = false;
  }
}

async function pullCloudData(existingChallenge = null) {
  const client = getSupabase(challengeCode);
  if (!client) return;
  setSyncStatus('syncing');

  let ch = existingChallenge;
  if (!ch) {
    const { data, error } = await client
      .from('challenges')
      .select('*')
      .eq('code', challengeCode)
      .maybeSingle();
    if (error) throw error;
    ch = data;
  }
  if (!ch) return;

  const { data: rows, error: logErr } = await client
    .from('daily_logs')
    .select('*')
    .eq('challenge_code', challengeCode)
    .order('log_date', { ascending: true });

  if (logErr) throw logErr;

  state.startDate = ch.start_date;
  state.targetLossKg = Number(ch.target_loss_kg);
  state.durationWeeks = Number(ch.duration_weeks);
  if (ch.users?.p1 && ch.users?.p2) state.users = ch.users;

  const nextLogs = { p1: {}, p2: {} };
  for (const r of rows || []) {
    nextLogs[r.player_id][r.log_date] = {
      weight: r.weight !== null ? Number(r.weight) : null,
      stepCount: r.step_count !== null ? Number(r.step_count) : null,
      habits: { ...emptyLog().habits, ...(r.habits || {}) },
      meals: { ...emptyLog().meals, ...(r.meals || {}) }
    };
  }
  state.logs = nextLogs;
  saveLocalState();
  setSyncStatus('live', 'Live');
}

async function pushChallengeConfig() {
  if (!challengeCode) return;
  const client = getSupabase(challengeCode);
  if (!client) return;
  try {
    setSyncStatus('syncing');
    const { error } = await client.from('challenges').upsert({
      code: challengeCode,
      start_date: state.startDate,
      target_loss_kg: state.targetLossKg,
      duration_weeks: state.durationWeeks,
      users: state.users,
      updated_at: new Date().toISOString()
    }, { onConflict: 'code' });
    if (error) throw error;
    broadcastSync('config');
    setSyncStatus('live', 'Live');
  } catch (err) {
    console.error('pushChallengeConfig:', err);
    setSyncStatus('error', 'Offline');
  }
}

async function pushDailyLog(playerId, dateStr) {
  if (!challengeCode) return;
  const client = getSupabase(challengeCode);
  if (!client) return;
  const log = state.logs[playerId]?.[dateStr];
  if (!log) return;
  try {
    setSyncStatus('syncing');
    const { error } = await client.from('daily_logs').upsert({
      challenge_code: challengeCode,
      player_id: playerId,
      log_date: dateStr,
      weight: log.weight ?? null,
      step_count: log.stepCount ?? null,
      habits: log.habits || {},
      meals: log.meals || {},
      source: 'app',
      updated_at: new Date().toISOString()
    }, { onConflict: 'challenge_code,player_id,log_date' });
    if (error) throw error;
    broadcastSync('log', playerId, dateStr);
    setSyncStatus('live', 'Live');
  } catch (err) {
    console.error('pushDailyLog:', err);
    setSyncStatus('error', 'Offline');
  }
}

async function pushAllLogs() {
  if (!challengeCode) return;
  const client = getSupabase(challengeCode);
  if (!client) return;
  const rows = [];
  for (const pid of ['p1', 'p2']) {
    for (const [dateStr, log] of Object.entries(state.logs[pid] || {})) {
      rows.push({
        challenge_code: challengeCode,
        player_id: pid,
        log_date: dateStr,
        weight: log.weight ?? null,
        step_count: log.stepCount ?? null,
        habits: log.habits || {},
        meals: log.meals || {},
        source: 'app',
        updated_at: new Date().toISOString()
      });
    }
  }
  if (!rows.length) return;
  const { error } = await client.from('daily_logs').upsert(rows, { onConflict: 'challenge_code,player_id,log_date' });
  if (error) throw error;
  broadcastSync('bulk');
}

function subscribeRealtime(client, code) {
  if (syncChannel) {
    try { client.removeChannel(syncChannel); } catch (_) {}
  }
  syncChannel = client.channel(`challenge:${code}`)
    .on('broadcast', { event: 'sync' }, async () => {
      try {
        await pullCloudData();
        renderAll();
      } catch (_) {}
    })
    .subscribe();
}

function broadcastSync(kind, player, date) {
  if (!syncChannel) return;
  try {
    syncChannel.send({ type: 'broadcast', event: 'sync', payload: { kind, player, date, at: Date.now() } });
  } catch (_) {}
}

// --- Domain Helpers ---
function ensureLog(userId, dateStr) {
  if (!state.logs[userId]) state.logs[userId] = {};
  if (!state.logs[userId][dateStr]) state.logs[userId][dateStr] = emptyLog();
  return state.logs[userId][dateStr];
}
function getLog(userId, dateStr) {
  return state.logs[userId]?.[dateStr] || null;
}
function getStepGoal(userId) {
  return Math.max(1, Number(state.users[userId]?.stepGoal) || 8000);
}
function getStepFraction(log, userId) {
  const count = Number(log?.stepCount);
  if (Number.isFinite(count) && count > 0) {
    return Math.min(1, count / getStepGoal(userId));
  }
  return log?.habits?.steps ? 1 : 0;
}
function getDayScorePct(userId, dateStr) {
  const log = getLog(userId, dateStr);
  if (!log) return 0;
  const h = log.habits || {};
  const score = (h.workout ? 1 : 0) + (h.protein ? 1 : 0) + (h.calories ? 1 : 0) + getStepFraction(log, userId);
  return Math.round((score / HABITS.length) * 100);
}
function countRestDaysInWeek(userId, dateStr, excludeDateStr = null) {
  const dayOffset = diffDays(state.startDate, dateStr);
  let weekStart;
  if (dayOffset >= 0 && dayOffset < TOTAL_DAYS) {
    weekStart = addDays(state.startDate, Math.floor(dayOffset / 7) * 7);
  } else {
    const dt = parseDateStr(dateStr);
    const monOffset = (dt.getDay() + 6) % 7;
    weekStart = addDays(dateStr, -monOffset);
  }
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekStart, i);
    if (excludeDateStr && d === excludeDateStr) continue;
    const h = getLog(userId, d)?.habits;
    if (h?.workout && h?.workoutTag === 'Rest') count++;
  }
  return count;
}
function countHabitsDone(log) {
  return log?.habits ? HABITS.reduce((acc, h) => acc + (log.habits[h.key] ? 1 : 0), 0) : 0;
}
function isDayComplete(userId, dateStr) {
  return countHabitsDone(getLog(userId, dateStr)) === HABITS.length;
}
function isCoreDayComplete(userId, dateStr) {
  const log = getLog(userId, dateStr);
  const h = log?.habits || {};
  const stepsHit = getStepFraction(log, userId) >= 1;
  const moveOk = !!(h.workout || stepsHit);
  const dietOk = !!(h.protein || h.calories);
  return moveOk && dietOk;
}
function isDuoDayComplete(dateStr) {
  return isCoreDayComplete('p1', dateStr) && isCoreDayComplete('p2', dateStr);
}
function isChallengeDate(dateStr) {
  return dateStr >= state.startDate && dateStr <= addDays(state.startDate, TOTAL_DAYS - 1);
}
function getStreak(userId) {
  let d = todayStr();
  const maxEnd = addDays(state.startDate, TOTAL_DAYS - 1);
  if (d > maxEnd) d = maxEnd;
  if (d < state.startDate) return 0;
  if (!isDayComplete(userId, d)) d = addDays(d, -1);
  let streak = 0;
  while (streak < TOTAL_DAYS && d >= state.startDate && isDayComplete(userId, d)) { streak++; d = addDays(d, -1); }
  return streak;
}
function getDuoStreak() {
  let d = todayStr();
  const maxEnd = addDays(state.startDate, TOTAL_DAYS - 1);
  if (d > maxEnd) d = maxEnd;
  if (d < state.startDate) return 0;
  if (!isDuoDayComplete(d)) d = addDays(d, -1);
  let streak = 0;
  while (streak < TOTAL_DAYS && d >= state.startDate && isDuoDayComplete(d)) { streak++; d = addDays(d, -1); }
  return streak;
}
function getDuoWeekStrip() {
  const today = todayStr();
  const dt = parseDateStr(today);
  // Monday-based index (Mon=0..Sun=6)
  const monOffset = (dt.getDay() + 6) % 7;
  const monStr = addDays(today, -monOffset);
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return labels.map((label, i) => {
    const date = addDays(monStr, i);
    const inChallenge = isChallengeDate(date);
    const p1 = inChallenge && isCoreDayComplete('p1', date);
    const p2 = inChallenge && isCoreDayComplete('p2', date);
    const status = !inChallenge ? 'none' : (p1 && p2 ? 'both' : (p1 ? 'p1' : (p2 ? 'p2' : 'none')));
    return { date, label, isToday: date === today, p1, p2, status, inChallenge };
  });
}
function getLatestWeight(userId) {
  const dates = Object.keys(state.logs[userId] || {})
    .filter(d => isChallengeDate(d))
    .sort()
    .reverse();
  for (const d of dates) {
    const w = state.logs[userId][d]?.weight;
    if (typeof w === 'number' && !Number.isNaN(w)) return { date: d, weight: w };
  }
  return null;
}
function getPreviousWeight(userId, beforeDateStr) {
  const dates = Object.keys(state.logs[userId] || {})
    .filter(d => d >= state.startDate && d < beforeDateStr)
    .sort()
    .reverse();
  for (const d of dates) {
    const w = state.logs[userId][d]?.weight;
    if (typeof w === 'number' && !Number.isNaN(w)) return { date: d, weight: w };
  }
  return null;
}
function computeBMI(weightKg, heightCm) {
  const w = Number(weightKg);
  const h = Number(heightCm) / 100;
  if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0.5) return null;
  const bmi = +(w / (h * h)).toFixed(1);
  const category = bmi < 18.5 ? 'Under' : bmi < 25 ? 'Healthy' : bmi < 30 ? 'Over' : 'Obese';
  return { bmi, category };
}
function getWaistMap(userId) {
  const u = state.users[userId];
  if (!u.waistByWeek || typeof u.waistByWeek !== 'object') u.waistByWeek = {};
  return u.waistByWeek;
}
function computeWaistMetrics(userId) {
  const map = getWaistMap(userId);
  const entries = [];
  for (let w = 1; w <= state.durationWeeks; w++) {
    const val = Number(map[w]);
    if (Number.isFinite(val) && val > 0) entries.push({ week: w, value: +val.toFixed(1) });
  }
  const baseline = entries.find(e => e.week === 1)?.value ?? entries[0]?.value ?? null;
  const latest = entries.length ? entries[entries.length - 1] : null;
  const delta = latest && baseline !== null ? +(latest.value - baseline).toFixed(1) : null;
  return { map, entries, baseline, latest, delta };
}

function computeUserMetrics(userId) {
  const u = state.users[userId];
  const latest = getLatestWeight(userId);
  const currentWeight = latest ? latest.weight : u.startWeight;
  const heightCm = u.heightCm || (userId === 'p1' ? 165 : 178);
  const bmiInfo = computeBMI(currentWeight, heightCm);
  const totalLost = latest ? +(u.startWeight - latest.weight).toFixed(2) : 0;
  const pct = state.targetLossKg > 0 ? +((totalLost / state.targetLossKg) * 100).toFixed(1) : 0;
  const elapsedDays = Math.min(TOTAL_DAYS, Math.max(1, diffDays(state.startDate, todayStr()) + 1));
  const targetByToday = +(state.targetLossKg * (elapsedDays / TOTAL_DAYS)).toFixed(1);
  const elapsed = latest ? Math.max(1, diffDays(state.startDate, latest.date) + 1) : 0;
  const weeklyPace = elapsed >= 1 ? +((totalLost / elapsed) * 7).toFixed(2) : 0;

  const stepVals = Object.entries(state.logs[userId] || {})
    .filter(([d]) => isChallengeDate(d))
    .map(([, l]) => Number(l?.stepCount))
    .filter(n => Number.isFinite(n) && n > 0);
  const stepsAvg = stepVals.length ? Math.round(stepVals.reduce((a, b) => a + b, 0) / stepVals.length) : null;
  const waist = computeWaistMetrics(userId);

  return {
    latest,
    currentWeight,
    heightCm,
    bmi: bmiInfo?.bmi ?? null,
    bmiCategory: bmiInfo?.category ?? '',
    totalLost,
    targetByToday,
    pct,
    weeklyPace,
    stepsAvg,
    waist,
    streak: getStreak(userId),
    todayLog: getLog(userId, todayStr())
  };
}
function getLastLoggedDayIdx(userId) {
  let max = -1;
  for (const d of Object.keys(state.logs[userId] || {})) {
    const w = state.logs[userId][d]?.weight;
    if (typeof w === 'number' && !Number.isNaN(w)) {
      const idx = diffDays(state.startDate, d);
      if (idx > max && idx < TOTAL_DAYS) max = idx;
    }
  }
  return max;
}
function buildSeries(userId) {
  const u = state.users[userId];
  const raw = [];
  const rawSteps = [];
  const lastIdx = getLastLoggedDayIdx(userId);
  return Array.from({ length: TOTAL_DAYS }, (_, i) => {
    const date = addDays(state.startDate, i);
    const log = getLog(userId, date);
    const w = log?.weight;
    const valid = typeof w === 'number' && !Number.isNaN(w) ? w : null;
    raw.push(valid);
    const win = [];
    for (let j = Math.max(0, i - 6); j <= i; j++) if (raw[j] !== null) win.push(raw[j]);
    const avgW = (valid !== null || (i <= lastIdx && win.length)) ? win.reduce((a, b) => a + b, 0) / win.length : null;
    const rawLost = valid !== null ? +(u.startWeight - valid).toFixed(2) : null;
    const avgLost = avgW !== null ? +(u.startWeight - avgW).toFixed(2) : null;

    const sc = log?.stepCount;
    const validSteps = typeof sc === 'number' && !Number.isNaN(sc) && sc > 0 ? sc : null;
    rawSteps.push(validSteps);
    const sWin = [];
    for (let j = Math.max(0, i - 6); j <= i; j++) if (rawSteps[j] !== null) sWin.push(rawSteps[j]);
    const avgSteps = validSteps !== null ? Math.round(sWin.reduce((a, b) => a + b, 0) / sWin.length) : null;

    return {
      idx: i, day: i + 1, date, weight: valid,
      avgWeight: avgW !== null ? +avgW.toFixed(2) : null,
      rawLost, avgLost,
      rawPct: rawLost !== null && state.targetLossKg > 0 ? +((rawLost / state.targetLossKg) * 100).toFixed(1) : null,
      avgPct: avgLost !== null && state.targetLossKg > 0 ? +((avgLost / state.targetLossKg) * 100).toFixed(1) : null,
      steps: validSteps,
      avgSteps
    };
  });
}

// --- Manual Health File Parser (Google Health CSV/JSON + Apple Health XML) ---
function normalizeDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (/^\d{10,13}$/.test(s)) return toDateStr(new Date(s.length === 13 ? Number(s) : Number(s) * 1000));
  const iso = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : toDateStr(d);
}
function parseCSVLine(line) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (ch === ',' && !q) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}
function parseHealthFile(filename, text) {
  const byDate = {};
  const add = (dt, f, v) => {
    if (!dt) return;
    if (!byDate[dt]) byDate[dt] = {};
    if (f === 'steps') byDate[dt].steps = (byDate[dt].steps || 0) + Math.round(v);
    if (f === 'weight') byDate[dt].weight = +Number(v).toFixed(2);
    if (f === 'workout') byDate[dt].workout = String(v).slice(0, 40) || 'Workout';
  };
  const trimmed = text.trim();
  let formatLabel = 'CSV';

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    formatLabel = 'Google Health / Fit JSON';
    const json = JSON.parse(trimmed);
    if (Array.isArray(json['Data Points'])) {
      for (const dp of json['Data Points']) {
        const dt = normalizeDate(dp.startTimeNanos ? Math.floor(Number(dp.startTimeNanos) / 1e6) : (dp.startTime || dp.date));
        const name = String(dp.dataTypeName || dp.type || '').toLowerCase();
        const vals = dp.fitValue || dp.value || [];
        const num = vals[0]?.value?.intVal ?? vals[0]?.value?.fpVal ?? vals[0]?.intVal ?? vals[0]?.fpVal ?? dp.value;
        if (name.includes('step') && Number.isFinite(Number(num))) add(dt, 'steps', Number(num));
        if (name.includes('weight') && Number.isFinite(Number(num))) add(dt, 'weight', Number(num));
        if (name.includes('activity') || name.includes('exercise')) add(dt, 'workout', dp.activityType || 'Workout');
      }
    } else {
      const arr = Array.isArray(json) ? json : (json.records || json.data || json.entries || [json]);
      for (const item of arr) {
        const dt = normalizeDate(item.date || item.day || item.startTime || item.timestamp || item.time);
        const steps = item.steps ?? item.stepCount ?? item.step_count;
        const weight = item.weight ?? item.weightKg ?? item.weight_kg;
        const workout = item.workout ?? item.activity ?? item.exercise;
        if (steps !== undefined && steps !== '' && Number.isFinite(Number(steps))) add(dt, 'steps', Number(steps));
        if (weight !== undefined && weight !== '' && Number.isFinite(Number(weight))) add(dt, 'weight', Number(weight));
        if (workout) add(dt, 'workout', workout);
      }
    }
  } else if (trimmed.startsWith('<?xml') || trimmed.includes('<HealthData')) {
    formatLabel = 'Apple Health XML';
    const doc = new DOMParser().parseFromString(trimmed, 'text/xml');
    doc.querySelectorAll('Record').forEach(r => {
      const type = r.getAttribute('type') || '';
      const dt = normalizeDate(r.getAttribute('startDate'));
      const val = Number(r.getAttribute('value'));
      if (type.includes('StepCount') && Number.isFinite(val)) add(dt, 'steps', val);
      if (type.includes('BodyMass') && Number.isFinite(val)) {
        add(dt, 'weight', (r.getAttribute('unit') || 'kg').toLowerCase() === 'lb' ? val * 0.453592 : val);
      }
    });
    doc.querySelectorAll('Workout').forEach(w => {
      const dt = normalizeDate(w.getAttribute('startDate'));
      add(dt, 'workout', (w.getAttribute('workoutActivityType') || 'Workout').replace('HKWorkoutActivityType', ''));
    });
  } else {
    const lines = trimmed.split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) throw new Error('CSV needs a header row and at least one data row.');
    const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase());
    const find = (pats) => headers.findIndex(h => pats.some(p => h.includes(p)));
    const di = find(['date', 'day', 'time', 'start']);
    const si = find(['step']);
    const wi = find(['weight', 'mass', 'body']);
    const ai = find(['workout', 'activity', 'exercise', 'session']);
    if (di === -1) throw new Error('Could not find a Date column in the CSV header.');
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCSVLine(lines[i]);
      const dt = normalizeDate(cols[di]);
      if (si !== -1 && cols[si] !== '' && Number.isFinite(Number(cols[si]))) add(dt, 'steps', Number(cols[si]));
      if (wi !== -1 && cols[wi] !== '' && Number.isFinite(Number(cols[wi]))) add(dt, 'weight', Number(cols[wi]));
      if (ai !== -1 && cols[ai]) add(dt, 'workout', cols[ai]);
    }
  }
  const dates = Object.keys(byDate).sort();
  if (!dates.length) throw new Error('No recognizable health records found.');
  return {
    filename, formatLabel,
    totalDays: dates.length,
    weightDays: dates.filter(d => byDate[d].weight !== undefined).length,
    stepDays: dates.filter(d => byDate[d].steps !== undefined).length,
    workoutDays: dates.filter(d => byDate[d].workout !== undefined).length,
    byDate
  };
}

// --- Chrome / Navigation ---
const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: '<path d="M3 12l9-9 9 9"/><path d="M5 10v10h14V10"/>' },
  { id: 'checkin', label: 'Check-In', icon: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 12l2 2 4-4"/>' },
  { id: 'plan', label: '9-Week Plan', icon: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>' },
  { id: 'settings', label: 'Settings', icon: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>' }
];

function renderChrome() {
  const dayNum = Math.min(TOTAL_DAYS, Math.max(1, diffDays(state.startDate, todayStr()) + 1));
  const phase = dayNum <= 21 ? 1 : dayNum <= 42 ? 2 : 3;
  document.getElementById('header-day-label').textContent = `D${dayNum}/63 · P${phase}`;

  const pill = document.getElementById('sync-pill');
  pill.onclick = () => { activeTab = 'settings'; renderAll(); };

  const sw = document.getElementById('profile-switcher');
  sw.innerHTML = ['p1', 'p2'].map(id => {
    const u = state.users[id];
    const active = state.activeUserId === id;
    return `<button class="switch-btn ${active ? 'active' : ''}" data-switch-user="${id}" style="${active ? `background:${escapeHtml(u.color)};` : ''}">
      <span class="switch-dot" style="background:${active ? '#0A0A0B' : escapeHtml(u.color)};"></span>
      <span>${escapeHtml(u.name)}</span>
    </button>`;
  }).join('');
  sw.querySelectorAll('[data-switch-user]').forEach(btn => {
    btn.onclick = () => { state.activeUserId = btn.dataset.switchUser; saveLocalState(); renderAll(); };
  });

  document.getElementById('desktop-nav').innerHTML = NAV_ITEMS.map(item => `
    <button class="nav-tab ${activeTab === item.id ? 'active' : ''}" data-nav="${item.id}">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${item.icon}</svg>
      <span>${item.label}</span>
    </button>
  `).join('');

  document.getElementById('mobile-nav').innerHTML = NAV_ITEMS.map(item => `
    <button class="m-nav-btn ${activeTab === item.id ? 'active' : ''}" data-nav="${item.id}">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${activeTab === item.id ? '2.2' : '1.8'}" stroke-linecap="round" stroke-linejoin="round">${item.icon}</svg>
      <span>${item.label.replace('9-Week ', '')}</span>
    </button>
  `).join('');

  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.onclick = () => { activeTab = btn.dataset.nav; renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  });
}

// --- Chart ---
function renderProgressChart(container) {
  const u1 = state.users.p1;
  const u2 = state.users.p2;

  if (chartMode === 'waist') {
    const wm1 = computeWaistMetrics('p1');
    const wm2 = computeWaistMetrics('p2');
    const buildDeltaPts = (wm) => {
      if (wm.baseline === null) return [];
      return wm.entries.map(e => ({ w: e.week, val: e.value, delta: +(e.value - wm.baseline).toFixed(1) }));
    };
    const pts1 = buildDeltaPts(wm1);
    const pts2 = buildDeltaPts(wm2);

    let minVal = 0, maxVal = 0;
    [...pts1, ...pts2].forEach(p => {
      minVal = Math.min(minVal, p.delta);
      maxVal = Math.max(maxVal, p.delta);
    });
    if (minVal === maxVal) { minVal = -2; maxVal = 0.5; }
    else { minVal = Math.floor((minVal - 0.5) * 2) / 2; maxVal = Math.ceil((maxVal + 0.5) * 2) / 2; }

    const W = 640, H = 128, padL = 38, padR = 10, padT = 10, padB = 22;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const xOfW = (w) => padL + ((w - 1) / Math.max(1, state.durationWeeks - 1)) * plotW;
    const yOfV = (v) => padT + (1 - (v - minVal) / (maxVal - minVal)) * plotH;

    let grid = '';
    for (let i = 0; i <= 2; i++) {
      const v = minVal + ((maxVal - minVal) / 2) * i;
      const y = yOfV(v);
      grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(229,193,153,0.10)" stroke-width="1" />
        <text x="${padL - 6}" y="${y + 3}" text-anchor="end" fill="#9D8F84" font-size="10">${v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)}</text>`;
    }
    let xTicks = '';
    for (let w = 1; w <= state.durationWeeks; w += 2) {
      const anchor = w === 1 ? 'start' : (w === state.durationWeeks ? 'end' : 'middle');
      xTicks += `<text x="${xOfW(w)}" y="${H - 6}" text-anchor="${anchor}" fill="#9D8F84" font-size="10">W${w}</text>`;
    }
    const lineOf = (pts) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOfW(p.w).toFixed(1)} ${yOfV(p.delta).toFixed(1)}`).join(' ');
    const dotsOf = (pts, color) => pts.map(p => `<circle cx="${xOfW(p.w).toFixed(1)}" cy="${yOfV(p.delta).toFixed(1)}" r="3.4" fill="${escapeHtml(color)}" stroke="#110D0B" stroke-width="1.2" />`).join('');
    const fmtLatest = (wm) => {
      if (!wm.latest) return '—';
      const d = wm.delta !== null ? ` (${wm.delta > 0 ? '+' : ''}${wm.delta})` : '';
      return `${wm.latest.value}cm${d}`;
    };

    const p1Path = lineOf(pts1), p2Path = lineOf(pts2);
    container.innerHTML = `
      <div class="chart-scroll">
        <svg class="chart-svg" style="min-width:260px;" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly waist delta graph">
          ${grid}${xTicks}
          <line x1="${padL}" y1="${yOfV(0)}" x2="${W - padR}" y2="${yOfV(0)}" stroke="rgba(255,255,255,0.22)" stroke-width="1.2" stroke-dasharray="4 4" />
          ${p1Path ? `<path d="${p1Path}" fill="none" stroke="${escapeHtml(u1.color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` : ''}
          ${p2Path ? `<path d="${p2Path}" fill="none" stroke="${escapeHtml(u2.color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` : ''}
          ${dotsOf(pts1, u1.color)}${dotsOf(pts2, u2.color)}
          ${!pts1.length && !pts2.length ? `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="#9D8F84" font-size="12">Log W1–W9 waist in Check-In</text>` : ''}
        </svg>
      </div>
      <div class="row-between tabular-nums" style="font-size:11px;margin-top:4px;padding-top:5px;border-top:1px solid rgba(229,193,153,0.10);">
        <span style="color:var(--muted);">Δ vs W1</span>
        <div class="row-wrap" style="gap:10px;">
          <span class="row-wrap" style="gap:4px;">
            <span class="dot filled" style="width:7px;height:7px;background:${escapeHtml(u1.color)};"></span>
            <span>${escapeHtml(u1.name)}</span>
            <strong>${fmtLatest(wm1)}</strong>
          </span>
          <span class="row-wrap" style="gap:4px;">
            <span class="dot filled" style="width:7px;height:7px;background:${escapeHtml(u2.color)};"></span>
            <span>${escapeHtml(u2.name)}</span>
            <strong>${fmtLatest(wm2)}</strong>
          </span>
        </div>
      </div>
    `;
    return;
  }

  const s1 = buildSeries('p1');
  const s2 = buildSeries('p2');
  const isPct = chartMode === 'percent';
  const isSteps = chartMode === 'steps';
  const targetMax = isSteps
    ? Math.max(u1.stepGoal || 8000, u2.stepGoal || 8000)
    : (isPct ? 100 : state.targetLossKg);

  const rawOf = (pt) => isSteps ? pt.steps : (isPct ? pt.rawPct : pt.rawLost);
  const avgOf = (pt) => isSteps ? pt.avgSteps : (isPct ? pt.avgPct : pt.avgLost);
  const targetAt = (idx) => isSteps ? targetMax : (idx / (TOTAL_DAYS - 1)) * targetMax;

  const todayIdx = Math.max(0, Math.min(TOTAL_DAYS - 1, diffDays(state.startDate, todayStr())));
  const lastStepIdx = Math.max(
    ...s1.filter(p => p.steps !== null).map(p => p.idx),
    ...s2.filter(p => p.steps !== null).map(p => p.idx),
    0
  );
  const focusIdx = isSteps
    ? Math.max(todayIdx, lastStepIdx)
    : Math.max(todayIdx, getLastLoggedDayIdx('p1'), getLastLoggedDayIdx('p2'), 0);

  let startIdx = 0, endIdx = TOTAL_DAYS - 1, rangeLabel = '9 Weeks';
  if (chartRange === 'week') {
    const wk = Math.floor(todayIdx / 7);
    startIdx = wk * 7;
    endIdx = Math.min(TOTAL_DAYS - 1, startIdx + 6);
    rangeLabel = `Week ${wk + 1}`;
  } else if (chartRange === 'day') {
    startIdx = focusIdx;
    endIdx = focusIdx;
    rangeLabel = focusIdx === todayIdx ? `Today · D${focusIdx + 1}` : `Day ${focusIdx + 1}`;
  }

  const fmtTick = (v) => {
    if (isSteps) return v === 0 ? '0' : `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
    return isPct ? `${Math.round(v)}%` : `${v.toFixed(1)}`;
  };
  const fmtStepsVal = (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`;
  const fmtPoint = (pt) => {
    if (isSteps) {
      const v = pt.steps ?? pt.avgSteps;
      return v !== null ? fmtStepsVal(v) : '—';
    }
    return pt.avgLost !== null ? (isPct ? `${pt.avgPct}%` : `-${pt.avgLost}`) : '—';
  };
  const fmtRawPoint = (pt) => {
    if (isSteps) return pt.steps !== null ? fmtStepsVal(pt.steps) : '—';
    return pt.rawLost !== null ? (isPct ? `${pt.rawPct}%` : `-${pt.rawLost}`) : '—';
  };

  const rangeControlsHtml = `
    <div class="row-between" style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(229,193,153,0.10);">
      <span style="font-size:10px;color:var(--muted);letter-spacing:0.04em;">${rangeLabel}</span>
      <div class="segmented" style="padding:2px;">
        <button class="seg-btn ${chartRange === 'day' ? 'active' : ''}" data-chart-range="day" style="padding:3px 9px;font-size:10px;">Day</button>
        <button class="seg-btn ${chartRange === 'week' ? 'active' : ''}" data-chart-range="week" style="padding:3px 9px;font-size:10px;">Week</button>
        <button class="seg-btn ${chartRange === '9w' ? 'active' : ''}" data-chart-range="9w" style="padding:3px 9px;font-size:10px;">9W</button>
      </div>
    </div>
  `;

  if (chartRange === 'day') {
    const d1 = s1[focusIdx], d2 = s2[focusIdx];
    const log1 = getLog('p1', d1.date), log2 = getLog('p2', d2.date);
    const isToday = d1.date === todayStr();
    const nowHour = new Date().getHours();
    const activeCutoff = isToday ? Math.max(1, Math.min(24, nowHour)) : 24;
    const tVal = +targetAt(focusIdx).toFixed(2);

    // Typical active-hours weight distribution (0h..24h) for cumulative step curve when hourly buckets aren't synced yet
    const hourlyWeights = [0, 0, 0, 0, 0, 0, 0.03, 0.06, 0.08, 0.06, 0.05, 0.07, 0.11, 0.09, 0.06, 0.06, 0.07, 0.09, 0.08, 0.05, 0.03, 0.01, 0, 0];

    const buildDayCurve = (userId, pt, log, prevPt) => {
      if (isSteps) {
        const total = pt.steps;
        if (total === null || total === undefined) return { points: [], estimated: false, hasData: false };
        if (Array.isArray(log?.hourlySteps) && log.hourlySteps.length === 24) {
          let sum = 0;
          const pts = [{ h: 0, v: 0 }];
          for (let h = 0; h < 24; h++) {
            sum += Number(log.hourlySteps[h]) || 0;
            if (h + 1 <= activeCutoff) pts.push({ h: h + 1, v: sum });
          }
          return { points: pts, estimated: false, hasData: true };
        }
        // Synthesize smooth cumulative climb reaching exact daily total at activeCutoff
        const endH = isToday ? Math.max(8, nowHour) : 22;
        let wSum = 0;
        for (let h = 0; h < endH; h++) wSum += hourlyWeights[h];
        if (wSum <= 0) wSum = 1;
        let acc = 0;
        const pts = [{ h: 0, v: 0 }];
        for (let h = 0; h < 24; h++) {
          if (h < endH) {
            acc += hourlyWeights[h] / wSum;
            pts.push({ h: h + 1, v: Math.round(total * Math.min(1, acc)) });
          } else if (!isToday || h + 1 <= activeCutoff) {
            pts.push({ h: h + 1, v: total });
          }
        }
        return { points: pts, estimated: true, hasData: true };
      } else {
        const vNow = rawOf(pt) ?? avgOf(pt);
        if (vNow === null || vNow === undefined) return { points: [], estimated: false, hasData: false };
        const vPrev = prevPt ? (rawOf(prevPt) ?? avgOf(prevPt) ?? vNow) : vNow;
        const weighHour = 8;
        const pts = [];
        for (let h = 0; h <= activeCutoff; h += 2) {
          const v = h < weighHour ? vPrev : vNow;
          pts.push({ h, v });
        }
        if (pts[pts.length - 1]?.h !== activeCutoff) pts.push({ h: activeCutoff, v: vNow });
        return { points: pts, estimated: false, hasData: true };
      }
    };

    const prev1 = focusIdx > 0 ? s1[focusIdx - 1] : null;
    const prev2 = focusIdx > 0 ? s2[focusIdx - 1] : null;
    const c1 = buildDayCurve('p1', d1, log1, prev1);
    const c2 = buildDayCurve('p2', d2, log2, prev2);
    const anyEstimated = c1.estimated || c2.estimated;

    let minVal = isSteps ? 0 : Math.min(0, tVal);
    let maxVal = Math.max(tVal, isSteps ? targetMax : 0);
    [...c1.points, ...c2.points].forEach(p => {
      minVal = Math.min(minVal, p.v);
      maxVal = Math.max(maxVal, p.v);
    });
    if (isSteps) {
      minVal = 0;
      maxVal = Math.ceil((maxVal + 1000) / 2000) * 2000;
      if (maxVal < 4000) maxVal = 10000;
    } else {
      const pad = isPct ? 6 : 0.35;
      minVal = Math.floor((minVal - (minVal < 0 ? pad : 0)) * (isPct ? 0.2 : 2)) / (isPct ? 0.2 : 2);
      maxVal = Math.ceil((maxVal + pad) * (isPct ? 0.2 : 2)) / (isPct ? 0.2 : 2);
      if (maxVal <= minVal) maxVal = minVal + (isPct ? 20 : 1);
    }

    const W = 640, H = 128, padL = 38, padR = 10, padT = 10, padB = 22;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const xOfH = (h) => padL + (h / 24) * plotW;
    const yOfV = (v) => padT + (1 - (v - minVal) / (maxVal - minVal)) * plotH;

    let grid = '';
    for (let i = 0; i <= 2; i++) {
      const v = minVal + ((maxVal - minVal) / 2) * i;
      const y = yOfV(v);
      grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(229,193,153,0.10)" stroke-width="1" />
        <text x="${padL - 6}" y="${y + 3}" text-anchor="end" fill="#9D8F84" font-size="10">${fmtTick(v)}</text>`;
    }
    let xTicks = '';
    [0, 6, 12, 18, 24].forEach(h => {
      const anchor = h === 0 ? 'start' : (h === 24 ? 'end' : 'middle');
      xTicks += `<text x="${xOfH(h)}" y="${H - 6}" text-anchor="${anchor}" fill="${isToday && Math.abs(h - nowHour) <= 2 ? '#E5C199' : '#9D8F84'}" font-size="10">${h}h</text>`;
    });

    const pathFor = (pts) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOfH(p.h).toFixed(1)} ${yOfV(p.v).toFixed(1)}`).join(' ');
    const areaFor = (pts) => {
      if (!pts.length) return '';
      const line = pathFor(pts);
      return `${line} L ${xOfH(pts[pts.length - 1].h).toFixed(1)} ${yOfV(minVal).toFixed(1)} L ${xOfH(pts[0].h).toFixed(1)} ${yOfV(minVal).toFixed(1)} Z`;
    };
    const lastPt = (pts) => pts.length ? pts[pts.length - 1] : null;
    const lp1 = lastPt(c1.points), lp2 = lastPt(c2.points);

    const p1Path = pathFor(c1.points), p2Path = pathFor(c2.points);
    const p1Area = isSteps ? areaFor(c1.points) : '';
    const p2Area = isSteps ? areaFor(c2.points) : '';

    const fmtDayVal = (val) => {
      if (val === null || val === undefined) return '—';
      if (isSteps) return fmtStepsVal(val);
      return isPct ? `${val.toFixed ? val.toFixed(1) : val}%` : `-${Number(val).toFixed(1)}`;
    };

    container.innerHTML = `
      <div class="chart-scroll">
        <svg id="progress-svg" class="chart-svg" style="min-width:260px;" viewBox="0 0 ${W} ${H}" role="img" aria-label="24-hour cumulative progress graph">
          ${grid}${xTicks}
          <path d="M ${xOfH(0)} ${yOfV(tVal)} L ${xOfH(24)} ${yOfV(tVal)}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.2" stroke-dasharray="4 4" />
          ${p1Area ? `<path d="${p1Area}" fill="${escapeHtml(u1.color)}" fill-opacity="0.12" />` : ''}
          ${p2Area ? `<path d="${p2Area}" fill="${escapeHtml(u2.color)}" fill-opacity="0.12" />` : ''}
          ${p1Path ? `<path d="${p1Path}" fill="none" stroke="${escapeHtml(u1.color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` : ''}
          ${p2Path ? `<path d="${p2Path}" fill="none" stroke="${escapeHtml(u2.color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` : ''}
          ${lp1 ? `<circle cx="${xOfH(lp1.h).toFixed(1)}" cy="${yOfV(lp1.v).toFixed(1)}" r="3.4" fill="${escapeHtml(u1.color)}" stroke="#110D0B" stroke-width="1.2" />` : ''}
          ${lp2 ? `<circle cx="${xOfH(lp2.h).toFixed(1)}" cy="${yOfV(lp2.v).toFixed(1)}" r="3.4" fill="${escapeHtml(u2.color)}" stroke="#110D0B" stroke-width="1.2" />` : ''}
        </svg>
      </div>
      <div class="row-between tabular-nums" style="font-size:11px;margin-top:4px;padding-top:5px;border-top:1px solid rgba(229,193,153,0.10);">
        <span style="color:var(--muted);">0–24h${anyEstimated ? ' (est.)' : ''}</span>
        <div class="row-wrap" style="gap:10px;">
          <span class="row-wrap" style="gap:4px;">
            <span class="dot filled" style="width:7px;height:7px;background:${escapeHtml(u1.color)};"></span>
            <span>${escapeHtml(u1.name)}</span>
            <strong>${lp1 ? fmtDayVal(lp1.v) : '—'}</strong>
          </span>
          <span class="row-wrap" style="gap:4px;">
            <span class="dot filled" style="width:7px;height:7px;background:${escapeHtml(u2.color)};"></span>
            <span>${escapeHtml(u2.name)}</span>
            <strong>${lp2 ? fmtDayVal(lp2.v) : '—'}</strong>
          </span>
        </div>
      </div>
      ${rangeControlsHtml}
    `;
    container.querySelectorAll('[data-chart-range]').forEach(btn => {
      btn.onclick = () => { chartRange = btn.dataset.chartRange; hoverDayIdx = null; renderProgressChart(container); };
    });
    return;
  }

  const vis1 = s1.slice(startIdx, endIdx + 1);
  const vis2 = s2.slice(startIdx, endIdx + 1);
  const span = Math.max(1, endIdx - startIdx);

  // 6 x 4-hour bucket weights (0-4h, 4-8h, 8-12h, 12-16h, 16-20h, 20-24h)
  const BUCKETS_PER_DAY = 6;
  const bucketWeights = [0.01, 0.08, 0.24, 0.30, 0.27, 0.10];
  const nowHour = new Date().getHours();
  const todayBucketEnd = Math.max(1, Math.min(BUCKETS_PER_DAY, Math.ceil(Math.max(1, nowHour) / 4)));

  // Cricket-worm cumulative total steps for Week & 9W modes (6 timestamps per day)
  const buildCumSteps = (userId, slice) => {
    let running = 0;
    let hasAny = false;
    const cutoff = Math.max(todayIdx, focusIdx);
    const subPts = [];
    const dayRows = slice.map((p) => {
      if (p.idx > cutoff) return { ...p, cumSteps: null, endPos: p.idx };
      const log = getLog(userId, p.date);
      const daySteps = (p.steps !== null && p.steps > 0) ? p.steps : 0;
      const isToday = p.idx === todayIdx;
      const bucketsThisDay = isToday ? todayBucketEnd : BUCKETS_PER_DAY;
      const prevTotal = running;

      if (daySteps > 0) {
        hasAny = true;
        const hasHourly = Array.isArray(log?.hourlySteps) && log.hourlySteps.length === 24;
        const rawBlocks = hasHourly
          ? Array.from({ length: BUCKETS_PER_DAY }, (_, b) => {
              let s = 0;
              for (let h = b * 4; h < b * 4 + 4; h++) s += Number(log.hourlySteps[h]) || 0;
              return s;
            })
          : bucketWeights;
        const activeSum = rawBlocks.slice(0, bucketsThisDay).reduce((a, b) => a + b, 0) || 1;
        let dayAcc = 0;

        for (let b = 0; b < bucketsThisDay; b++) {
          dayAcc += rawBlocks[b] / activeSum;
          const v = Math.round(prevTotal + daySteps * Math.min(1, dayAcc));
          const xPos = p.idx === startIdx && b === 0
            ? startIdx
            : Math.min(endIdx, p.idx + (b + 1) / BUCKETS_PER_DAY - 1 / BUCKETS_PER_DAY);
          subPts.push({ x: p.idx + (b + 1) / BUCKETS_PER_DAY - 1 / (BUCKETS_PER_DAY * 2), v, dayIdx: p.idx });
        }
        running = prevTotal + daySteps;
      } else if (hasAny || isToday) {
        for (let b = 0; b < bucketsThisDay; b++) {
          subPts.push({ x: p.idx + (b + 1) / BUCKETS_PER_DAY - 1 / (BUCKETS_PER_DAY * 2), v: running, dayIdx: p.idx });
        }
      }

      const endPos = isToday
        ? Math.min(endIdx, p.idx + bucketsThisDay / BUCKETS_PER_DAY - 1 / (BUCKETS_PER_DAY * 2))
        : p.idx;
      return { ...p, cumSteps: hasAny || p.idx <= todayIdx ? running : null, endPos };
    });
    return { dayRows, subPts };
  };

  const worm1 = isSteps ? buildCumSteps('p1', vis1) : null;
  const worm2 = isSteps ? buildCumSteps('p2', vis2) : null;
  const cum1 = isSteps ? worm1.dayRows : vis1;
  const cum2 = isSteps ? worm2.dayRows : vis2;
  const stepGoalMax = targetMax;
  const stepTargetAt = (idx) => ((idx - startIdx) + 1) * stepGoalMax;

  let minVal = isSteps ? 0 : Math.min(0, targetAt(startIdx));
  let maxVal = isSteps ? stepTargetAt(endIdx) : Math.max(targetAt(endIdx), 0);
  if (isSteps) {
    [...cum1, ...cum2].forEach(pt => {
      if (pt.cumSteps !== null) maxVal = Math.max(maxVal, pt.cumSteps);
    });
    minVal = 0;
    const stepRound = maxVal > 120000 ? 50000 : (maxVal > 30000 ? 10000 : 4000);
    maxVal = Math.ceil((maxVal * 1.08) / stepRound) * stepRound;
    if (maxVal < 10000) maxVal = 10000;
  } else {
    [...vis1, ...vis2].forEach(pt => {
      const a = rawOf(pt);
      const b = avgOf(pt);
      if (a !== null) { minVal = Math.min(minVal, a); maxVal = Math.max(maxVal, a); }
      if (b !== null) { minVal = Math.min(minVal, b); maxVal = Math.max(maxVal, b); }
    });
    const pad = isPct ? 6 : 0.35;
    minVal = Math.floor((minVal - (minVal < 0 ? pad : 0)) * (isPct ? 0.2 : 2)) / (isPct ? 0.2 : 2);
    maxVal = Math.ceil((maxVal + pad) * (isPct ? 0.2 : 2)) / (isPct ? 0.2 : 2);
    if (maxVal <= minVal) maxVal = minVal + (isPct ? 20 : 1);
  }

  const W = 640, H = 128, padL = 38, padR = 10, padT = 10, padB = 22;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const xSpan = isSteps ? span + 1 : span;
  const xOf = (i) => padL + ((i - startIdx) / xSpan) * plotW;
  const yOf = (v) => padT + (1 - (v - minVal) / (maxVal - minVal)) * plotH;

  let grid = '';
  for (let i = 0; i <= 2; i++) {
    const v = minVal + ((maxVal - minVal) / 2) * i;
    const y = yOf(v);
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(229,193,153,0.10)" stroke-width="1" />
      <text x="${padL - 6}" y="${y + 3}" text-anchor="end" fill="#9D8F84" font-size="10">${fmtTick(v)}</text>`;
  }

  let xTicks = '';
  if (chartRange === 'week') {
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (let i = startIdx; i <= endIdx; i++) {
      const dt = parseDateStr(s1[i].date);
      const label = dayNames[dt.getDay()];
      const tx = isSteps ? xOf(i + 0.5) : xOf(i);
      const anchor = !isSteps && i === startIdx ? 'start' : (!isSteps && i === endIdx ? 'end' : 'middle');
      xTicks += `<text x="${tx}" y="${H - 6}" text-anchor="${anchor}" fill="${i === todayIdx ? '#E5C199' : '#9D8F84'}" font-size="10">${label}</text>`;
    }
  } else {
    for (let w = 0; w <= 9; w += 3) {
      const i = Math.min(TOTAL_DAYS - 1, w === 0 ? 0 : w * 7 - 1);
      xTicks += `<text x="${xOf(i)}" y="${H - 6}" text-anchor="${w === 0 ? 'start' : w === 9 ? 'end' : 'middle'}" fill="#9D8F84" font-size="10">${w === 0 ? 'Start' : `W${w}`}</text>`;
    }
  }

  const subPathOf = (pts) => {
    if (!pts.length) return '';
    const startPt = `M ${xOf(startIdx).toFixed(1)} ${yOf(0).toFixed(1)}`;
    return `${startPt} ` + pts.map(p => `L ${xOf(p.x).toFixed(1)} ${yOf(p.v).toFixed(1)}`).join(' ');
  };
  const subAreaOf = (pts) => {
    if (!pts.length) return '';
    return `${subPathOf(pts)} L ${xOf(pts[pts.length - 1].x).toFixed(1)} ${yOf(0).toFixed(1)} L ${xOf(startIdx).toFixed(1)} ${yOf(0).toFixed(1)} Z`;
  };
  const pathOf = (s) => s.reduce((d, p) => {
    const v = avgOf(p);
    return v === null ? d : `${d}${d ? 'L' : 'M'} ${xOf(p.idx).toFixed(1)} ${yOf(v).toFixed(1)} `;
  }, '');
  const dotsOf = (s, color) => s.map(p => {
    const v = isSteps ? p.cumSteps : rawOf(p);
    if (v === null) return '';
    const cx = isSteps ? xOf(p.idx === todayIdx ? p.endPos : Math.min(endIdx + 0.95, p.idx + 0.92)) : xOf(p.idx);
    const r = hoverDayIdx === p.idx ? 4.2 : (chartRange === 'week' ? 2.8 : 1.7);
    return `<circle cx="${cx.toFixed(1)}" cy="${yOf(v).toFixed(1)}" r="${r}" fill="${escapeHtml(color)}" stroke="#110D0B" stroke-width="0.9" />`;
  }).join('');

  const p1Path = isSteps ? subPathOf(worm1.subPts) : pathOf(cum1);
  const p2Path = isSteps ? subPathOf(worm2.subPts) : pathOf(cum2);
  const p1Area = isSteps ? subAreaOf(worm1.subPts) : '';
  const p2Area = isSteps ? subAreaOf(worm2.subPts) : '';
  const clampedHover = hoverDayIdx !== null && hoverDayIdx >= startIdx && hoverDayIdx <= endIdx ? hoverDayIdx : null;
  const infoIdx = clampedHover !== null ? clampedHover : Math.max(startIdx, Math.min(endIdx, focusIdx));
  const d1 = cum1[infoIdx - startIdx] || s1[infoIdx];
  const d2 = cum2[infoIdx - startIdx] || s2[infoIdx];
  const targetY0 = isSteps ? yOf(0) : yOf(targetAt(startIdx));
  const targetY1 = isSteps ? yOf(stepTargetAt(endIdx)) : yOf(targetAt(endIdx));
  const targetX1 = isSteps ? xOf(endIdx + 1) : xOf(endIdx);

  const fmtFooterVal = (pt) => {
    if (isSteps) return pt.cumSteps !== null ? fmtStepsVal(pt.cumSteps) : '—';
    return fmtPoint(pt);
  };

  container.innerHTML = `
    <div class="chart-scroll">
      <svg id="progress-svg" class="chart-svg" style="min-width:260px;" viewBox="0 0 ${W} ${H}" role="img" aria-label="Shared progress line graph">
        ${grid}${xTicks}
        <path d="M ${xOf(startIdx)} ${targetY0} L ${targetX1} ${targetY1}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.2" stroke-dasharray="4 4" />
        ${clampedHover !== null ? `<line x1="${xOf(isSteps ? clampedHover + 0.5 : clampedHover)}" y1="${padT}" x2="${xOf(isSteps ? clampedHover + 0.5 : clampedHover)}" y2="${padT + plotH}" stroke="rgba(255,255,255,0.3)" stroke-width="1" stroke-dasharray="2 3" />` : ''}
        ${p1Area ? `<path d="${p1Area}" fill="${escapeHtml(u1.color)}" fill-opacity="0.09" />` : ''}
        ${p2Area ? `<path d="${p2Area}" fill="${escapeHtml(u2.color)}" fill-opacity="0.09" />` : ''}
        ${p1Path ? `<path d="${p1Path}" fill="none" stroke="${escapeHtml(u1.color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` : ''}
        ${p2Path ? `<path d="${p2Path}" fill="none" stroke="${escapeHtml(u2.color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` : ''}
        ${dotsOf(cum1, u1.color)}${dotsOf(cum2, u2.color)}
        <rect id="chart-hit" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent" />
      </svg>
    </div>
    <div class="row-between tabular-nums" style="font-size:11px;margin-top:4px;padding-top:5px;border-top:1px solid rgba(229,193,153,0.10);">
      <span style="color:var(--muted);">D${infoIdx + 1}${isSteps ? ' total · 6/day' : ''}</span>
      <div class="row-wrap" style="gap:10px;">
        <span class="row-wrap" style="gap:4px;">
          <span class="dot filled" style="width:7px;height:7px;background:${escapeHtml(u1.color)};"></span>
          <span>${escapeHtml(u1.name)}</span>
          <strong>${fmtFooterVal(d1)}</strong>
        </span>
        <span class="row-wrap" style="gap:4px;">
          <span class="dot filled" style="width:7px;height:7px;background:${escapeHtml(u2.color)};"></span>
          <span>${escapeHtml(u2.name)}</span>
          <strong>${fmtFooterVal(d2)}</strong>
        </span>
      </div>
    </div>
    ${rangeControlsHtml}
  `;

  const svg = container.querySelector('#progress-svg');
  const hit = container.querySelector('#chart-hit');
  const move = (clientX) => {
    const r = svg.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, (((clientX - r.left) / r.width) * W - padL) / plotW));
    const idx = startIdx + Math.round(t * span);
    if (idx !== hoverDayIdx) { hoverDayIdx = idx; renderProgressChart(container); }
  };
  hit.addEventListener('pointermove', (e) => move(e.clientX));
  hit.addEventListener('pointerdown', (e) => move(e.clientX));
  svg.addEventListener('pointerleave', () => { if (hoverDayIdx !== null) { hoverDayIdx = null; renderProgressChart(container); } });
  container.querySelectorAll('[data-chart-range]').forEach(btn => {
    btn.onclick = () => { chartRange = btn.dataset.chartRange; hoverDayIdx = null; renderProgressChart(container); };
  });
}

// --- Views ---
function renderDashboard(root) {
  const m1 = computeUserMetrics('p1'), m2 = computeUserMetrics('p2');
  const u1 = state.users.p1, u2 = state.users.p2;
  const activeId = state.activeUserId;
  const activeUser = state.users[activeId];
  const activeM = activeId === 'p1' ? m1 : m2;
  const bothDone = isDayComplete('p1', todayStr()) && isDayComplete('p2', todayStr());
  const paceTarget = +(state.targetLossKg / state.durationWeeks).toFixed(2);

  const dayNum = Math.min(TOTAL_DAYS, Math.max(1, diffDays(state.startDate, todayStr()) + 1));
  const weekNum = Math.min(state.durationWeeks, Math.ceil(dayNum / 7));
  const heroImg = activeId === 'p1' ? './images/elisa.jpg?v=10' : './images/tarang.jpg?v=7';
  const goalPct = Math.max(0, Math.min(100, Math.round(activeM.pct)));
  const todayDone = countHabitsDone(activeM.todayLog);
  const todayPct = getDayScorePct(activeId, todayStr());
  const duoStreak = getDuoStreak();
  const p1CoreToday = isCoreDayComplete('p1', todayStr());
  const p2CoreToday = isCoreDayComplete('p2', todayStr());
  const duoLockedToday = p1CoreToday && p2CoreToday;
  const duoWeek = getDuoWeekStrip();

  // Build horizontal ruler ticks for Weight Lost HUD card
  const rulerPos = Math.max(0, Math.min(12, Math.round((Math.max(0, activeM.totalLost) / Math.max(0.5, state.targetLossKg)) * 12)));
  const rulerTicks = Array.from({ length: 13 }, (_, i) => {
    const cls = i === rulerPos ? 'active' : (i % 4 === 0 ? 'tall' : '');
    return `<span class="${cls}"></span>`;
  }).join('');

  // Build vertical scale ticks for Today's Check-In HUD card
  const vertActive = Math.max(0, Math.min(6, 6 - Math.round((todayPct / 100) * 6)));
  const vertTicks = Array.from({ length: 7 }, (_, i) => `<span class="${i === vertActive ? 'active' : ''}"></span>`).join('');

  root.innerHTML = `
    <!-- Coffee-Lit Silhouette Hero HUD (2.5D Parallax) -->
    <div class="hero-perspective">
    <section class="hero-stage" id="hero-parallax">
      <div class="hero-bg-wrap">
        <img class="hero-bg-img" src="${heroImg}" alt="${escapeHtml(activeUser.name)} silhouette" />
        <div class="hero-vignette"></div>
      </div>
      <div class="hero-glare"></div>

      <!-- Top Row: Compact Dot-Matrix Day Numeral + Goal Card -->
      <div class="hero-top-row">
        <div class="hero-week-badge">
          <span class="hero-week-num">${dayNum}</span>
          <span class="hero-week-sub">W${weekNum} · ${escapeHtml(activeUser.name)}</span>
        </div>

        <div class="hud-card" style="min-width:118px;max-width:142px;">
          <div class="hud-title">
            <span>Goal</span>
            <span class="hud-dots">••</span>
          </div>
          <div style="margin-top:4px;">
            <span class="hud-val">${goalPct}</span><span class="hud-unit">%</span>
          </div>
          <div class="hud-linear-track">
            <div class="hud-linear-fill" style="width:${goalPct}%;"></div>
            <div class="hud-linear-marker" style="left:${goalPct}%;"></div>
          </div>
        </div>
      </div>

      <!-- Mid Row: Compact Edge Gauges (keeps body clearly visible in center) -->
      <div class="hud-mid-row">
        <div class="hud-left-col">
          <div class="hud-card">
            <div class="hud-title">
              <span>Steps</span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--crema)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/>
                <path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/>
              </svg>
            </div>
            <div style="margin-top:4px;display:flex;align-items:baseline;justify-content:center;gap:2px;">
              <span class="hud-val" style="font-size:19px;">${(() => {
                const s = Number(activeM.todayLog?.stepCount);
                if (!Number.isFinite(s) || s <= 0) return '—';
                return s >= 1000 ? `${(s / 1000).toFixed(1)}k` : `${s}`;
              })()}</span>
            </div>
            <div class="hud-linear-track" style="margin:5px 0 0;">
              <div class="hud-linear-fill" style="width:${Math.min(100, Math.round(((Number(activeM.todayLog?.stepCount) || 0) / Math.max(1, activeUser.stepGoal || 8000)) * 100))}%;"></div>
            </div>
          </div>

          <div class="hud-card duo-streak-card ${duoLockedToday ? 'locked' : ''}">
            <div class="hud-title">
              <span>Duo Streak</span>
              ${(() => {
                const ev = getActiveStreakEvent();
                if (!ev) return duoLockedToday ? '<span style="font-size:9px;color:#E5C199;">●</span>' : '';
                const label = ev.type === 'gift'
                  ? 'Open €50 gift voucher'
                  : (ev.type === 'up'
                    ? 'Open 3-day motivation'
                    : (ev.type === 'zero' ? 'How to win Duo Streak' : 'Open negative reward'));
                return `<button class="duo-status-icon-btn ${ev.type}" data-open-reward="1" title="${label}" aria-label="${label}">${STREAK_EVENT_ICONS[ev.type]}</button>`;
              })()}
            </div>
            <div class="duo-count-row">
              <span class="hud-val" style="font-size:21px;">${duoStreak}</span>
              <span class="hud-unit" style="font-size:9px;letter-spacing:0.06em;">${duoStreak === 1 ? 'DAY' : 'DAYS'}</span>
            </div>
            <div class="duo-indicators">
              <span class="duo-ind p1 ${p1CoreToday ? 'on' : ''}"><span class="duo-ind-dot"></span>${escapeHtml(u1.name.slice(0, 5))}</span>
              <span class="duo-ind p2 ${p2CoreToday ? 'on' : ''}"><span class="duo-ind-dot"></span>${escapeHtml(u2.name.slice(0, 6))}</span>
            </div>
            <div class="duo-week-strip" aria-label="Weekly Duo Streak progress">
              ${duoWeek.map(d => `
                <div class="duo-day-col ${d.isToday ? 'today' : ''}">
                  <span class="duo-day-dot ${d.status}"></span>
                  <span class="duo-day-lbl">${d.label}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="hud-card">
          <div class="hud-title"><span>Delta</span><span class="hud-dots">••</span></div>
          <div style="margin-top:6px;text-align:center;">
            <span class="hud-val" style="font-size:20px;">${activeM.totalLost >= 0 ? '-' : '+'}${Math.abs(activeM.totalLost).toFixed(1)}</span><span class="hud-unit">kg</span>
          </div>
          <div class="hud-ruler">${rulerTicks}</div>
          <div class="row-between tabular-nums" style="font-size:10px;color:var(--muted);margin-top:5px;">
            <span>BMI</span>
            <strong class="dot-font" style="font-size:12px;color:var(--crema);">${activeM.bmi !== null ? activeM.bmi : '—'}</strong>
          </div>
          <div class="row-between tabular-nums" style="font-size:10px;color:var(--muted);margin-top:3px;padding-top:3px;border-top:1px solid rgba(229,193,153,0.10);">
            <span>Waist</span>
            <strong class="dot-font" style="font-size:11px;color:${activeM.waist.delta !== null && activeM.waist.delta > 0 ? '#E8A194' : 'var(--crema)'};">${activeM.waist.latest ? `${activeM.waist.latest.value}${activeM.waist.delta !== null ? ` (${activeM.waist.delta > 0 ? '+' : ''}${activeM.waist.delta})` : ''}` : '—'}</strong>
          </div>
        </div>
      </div>

      <!-- Compact Check-In Pill -->
      <button class="hud-card hud-bottom-card" data-goto="checkin" style="text-align:left;cursor:pointer;">
        <div>
          <div class="hud-title"><span>Check-In</span></div>
          <p class="sub" style="margin-top:1px;font-size:10.5px;">${todayDone}/${HABITS.length} · Tap</p>
        </div>
        <div class="row-wrap" style="gap:10px;flex-wrap:nowrap;">
          <div><span class="hud-val" style="font-size:22px;">${todayPct}</span><span class="hud-unit">%</span></div>
          <div class="hud-vert-scale">${vertTicks}</div>
        </div>
      </button>

      <!-- Minimal Embedded Progress Graph -->
      <div class="hud-card hud-progress-card">
        <div class="section-head">
          <h2>Progress</h2>
          <div class="segmented">
            <button class="seg-btn ${chartMode === 'percent' ? 'active' : ''}" data-chart-mode="percent">%</button>
            <button class="seg-btn ${chartMode === 'kg' ? 'active' : ''}" data-chart-mode="kg">kg</button>
            <button class="seg-btn ${chartMode === 'waist' ? 'active' : ''}" data-chart-mode="waist">Waist</button>
            <button class="seg-btn ${chartMode === 'steps' ? 'active' : ''}" data-chart-mode="steps">Steps</button>
          </div>
        </div>
        <div id="chart-mount"></div>
      </div>
    </section>
    </div>

    ${!challengeCode ? `
      <div class="card row-between" style="border-style:dashed;">
        <div>
          <h3 style="margin:0;">Enable live sync between both phones</h3>
          <p class="sub">Create a free shared challenge code in Settings (no login required).</p>
        </div>
        <button class="btn btn-primary" data-goto="settings" style="background:var(--crema);">Set Up Cloud Sync</button>
      </div>
    ` : ''}

    ${bothDone ? `
      <div class="celebrate">
        <div class="row-wrap" style="gap:10px;">
          <div class="brand-mark" style="border-radius:999px;background:linear-gradient(135deg,${escapeHtml(u1.color)},${escapeHtml(u2.color)});">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#090605" stroke-width="2.6"><path d="M20 6L9 17l-5-5"/></svg>
          </div>
          <div>
            <strong>Both partners crushed today!</strong>
            <p class="sub">All ${HABITS.length} daily habits completed by ${escapeHtml(u1.name)} &amp; ${escapeHtml(u2.name)}.</p>
          </div>
        </div>
        <span class="badge">Duo Sync ✓</span>
      </div>
    ` : ''}

    <section>
      ${[[activeId, activeUser, activeM]].map(([, u, m]) => {
        const tH = m.todayLog?.habits || {};
        const done = countHabitsDone(m.todayLog);
        const pctClamped = Math.max(0, Math.min(100, m.pct));
        const stepsDisplay = m.stepsAvg !== null
          ? (m.stepsAvg >= 1000 ? `${(m.stepsAvg / 1000).toFixed(1)}k` : `${m.stepsAvg}`)
          : '—';
        return `
          <div class="card stack-md">
            <div class="row-between">
              <div class="row-wrap" style="gap:8px;">
                <span class="dot filled" style="width:11px;height:11px;background:${escapeHtml(u.color)};"></span>
                <h3>${escapeHtml(u.name)}</h3>
              </div>
              <span class="badge tabular-nums">${m.streak}d streak</span>
            </div>
            <div>
              <div class="row-between" style="font-size:12px;margin-bottom:5px;">
                <span style="color:var(--muted);">Goal: -${state.targetLossKg} kg</span>
                <strong class="tabular-nums" style="color:${escapeHtml(u.color)};">${m.pct}%</strong>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${pctClamped}%;background:${escapeHtml(u.color)};"></div></div>
            </div>
            <div class="grid-3 tabular-nums">
              <div class="stat-box"><p class="stat-label">Target</p><p class="stat-val" style="font-size:15px;">${m.totalLost.toFixed(1)}/${m.targetByToday} <span style="font-weight:400;color:var(--muted);font-size:9.5px;">kg</span></p></div>
              <div class="stat-box"><p class="stat-label">BMI</p><p class="stat-val" style="font-size:15px;">${m.bmi !== null ? m.bmi : '—'} <span style="font-weight:400;color:var(--muted);font-size:9.5px;">${escapeHtml(m.bmiCategory)}</span></p></div>
              <div class="stat-box"><p class="stat-label">Steps</p><p class="stat-val" style="font-size:15px;">${stepsDisplay} <span style="font-weight:400;color:var(--muted);font-size:9.5px;">avg</span></p></div>
            </div>
            <div class="divider">
              <div class="row-between" style="font-size:12px;margin-bottom:8px;">
                <span style="color:var(--muted);">Today's check-in</span>
                <strong class="tabular-nums">${done}/${HABITS.length}</strong>
              </div>
              <div class="habit-strip">
                ${HABITS.map(h => {
                  const ok = !!tH[h.key];
                  return `<div class="habit-chip ${ok ? 'done' : ''}" style="${ok ? `background:${escapeHtml(u.color)};` : ''}">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">${ok ? '<path d="M20 6L9 17l-5-5"/>' : '<circle cx="12" cy="12" r="5" opacity="0.35"/>'}</svg>
                    <span>${h.short}</span>
                  </div>`;
                }).join('')}
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </section>

    <div class="card row-between">
      <div>
        <strong>Ready to log today?</strong>
        <p class="sub">Check off habits, weigh-in, and meals for ${escapeHtml(state.users[state.activeUserId].name)}.</p>
      </div>
      <div class="row-wrap">
        <button class="btn" data-goto="settings">Health Sync</button>
        <button class="btn btn-primary" data-goto="checkin" style="background:${escapeHtml(state.users[state.activeUserId].color)};">Daily Check-In</button>
      </div>
    </div>
  `;

  renderProgressChart(root.querySelector('#chart-mount'));
  root.querySelectorAll('[data-chart-mode]').forEach(b => b.onclick = () => { chartMode = b.dataset.chartMode; renderDashboard(root); });
  root.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => { activeTab = b.dataset.goto; renderAll(); });
  root.querySelectorAll('[data-open-reward]').forEach(b => b.onclick = () => {
    showStreakEventModal();
  });
  initHeroParallax(root.querySelector('#hero-parallax'));
  maybeAutoShowStreakEvent();
}

let cleanupHeroParallax = null;
function initHeroParallax(stage) {
  if (cleanupHeroParallax) { cleanupHeroParallax(); cleanupHeroParallax = null; }
  if (!stage) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let targetRx = 0, targetRy = 0, curRx = 0, curRy = 0;
  let targetGx = 50, targetGy = 30, targetGlare = 0, curGlare = 0;
  let rafId = null;
  let gyroActive = false;
  let gyroBaseBeta = null, gyroBaseGamma = null;
  let dragging = false;
  let active = true;

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  const tick = () => {
    if (!active) return;
    const ease = 0.1;
    curRx += (targetRx - curRx) * ease;
    curRy += (targetRy - curRy) * ease;
    curGlare += (targetGlare - curGlare) * 0.12;

    stage.style.setProperty('--rx', `${curRx.toFixed(3)}deg`);
    stage.style.setProperty('--ry', `${curRy.toFixed(3)}deg`);
    stage.style.setProperty('--px', `${(-curRy * 2.5).toFixed(2)}px`);
    stage.style.setProperty('--py', `${(curRx * 2.2).toFixed(2)}px`);
    stage.style.setProperty('--gx', `${targetGx.toFixed(1)}%`);
    stage.style.setProperty('--gy', `${targetGy.toFixed(1)}%`);
    stage.style.setProperty('--glare-op', curGlare.toFixed(3));

    const moving = Math.abs(targetRx - curRx) > 0.01 || Math.abs(targetRy - curRy) > 0.01 || Math.abs(targetGlare - curGlare) > 0.005;
    if (moving || dragging || gyroActive) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
    }
  };
  const wake = () => { if (active && !rafId) rafId = requestAnimationFrame(tick); };

  const applyPointer = (clientX, clientY) => {
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const nx = clamp((clientX - r.left) / r.width, 0, 1);
    const ny = clamp((clientY - r.top) / r.height, 0, 1);
    targetRy = (nx - 0.5) * 15;   // ±7.5 deg
    targetRx = (0.5 - ny) * 12.5; // ±6.25 deg
    targetGx = nx * 100;
    targetGy = ny * 100;
    targetGlare = 1;
    wake();
  };

  const reset = () => {
    dragging = false;
    if (!gyroActive) {
      targetRx = 0;
      targetRy = 0;
    }
    targetGlare = 0;
    wake();
  };

  const onMouseMove = (e) => applyPointer(e.clientX, e.clientY);
  const onPointerDown = (e) => {
    if (e.pointerType === 'touch') {
      dragging = true;
      enableGyroIfNeeded();
      applyPointer(e.clientX, e.clientY);
    }
  };
  const onPointerMove = (e) => { if (dragging) applyPointer(e.clientX, e.clientY); };
  const onPointerUp = () => { if (dragging) reset(); };

  const onOrientation = (e) => {
    if (e.beta === null || e.gamma === null || dragging) return;
    gyroActive = true;
    if (gyroBaseBeta === null || gyroBaseGamma === null) {
      gyroBaseBeta = e.beta;
      gyroBaseGamma = e.gamma;
    }
    const db = clamp(e.beta - gyroBaseBeta, -26, 26);
    const dg = clamp(e.gamma - gyroBaseGamma, -26, 26);
    targetRx = -(db / 26) * 7;
    targetRy = (dg / 26) * 7.8;
    targetGx = clamp(50 + (dg / 26) * 38, 10, 90);
    targetGy = clamp(35 + (db / 26) * 34, 10, 90);
    targetGlare = 0.72;
    wake();
  };

  let gyroRequested = false;
  const enableGyroIfNeeded = () => {
    if (gyroRequested || typeof window.DeviceOrientationEvent === 'undefined') return;
    gyroRequested = true;
    if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
      window.DeviceOrientationEvent.requestPermission()
        .then(state => {
          if (state === 'granted' && active) {
            window.addEventListener('deviceorientation', onOrientation, { passive: true });
          }
        })
        .catch(() => { /* Permission denied — graceful fallback */ });
    } else {
      window.addEventListener('deviceorientation', onOrientation, { passive: true });
    }
  };

  // Start gyroscope immediately on browsers that don't require explicit permission
  if (typeof window.DeviceOrientationEvent !== 'undefined' && typeof window.DeviceOrientationEvent.requestPermission !== 'function') {
    window.addEventListener('deviceorientation', onOrientation, { passive: true });
  }

  stage.addEventListener('mousemove', onMouseMove, { passive: true });
  stage.addEventListener('mouseleave', reset, { passive: true });
  stage.addEventListener('pointerdown', onPointerDown, { passive: true });
  stage.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', onPointerUp, { passive: true });

  cleanupHeroParallax = () => {
    active = false;
    if (rafId) cancelAnimationFrame(rafId);
    stage.removeEventListener('mousemove', onMouseMove);
    stage.removeEventListener('mouseleave', reset);
    stage.removeEventListener('pointerdown', onPointerDown);
    stage.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('deviceorientation', onOrientation);
  };
}

function renderCheckin(root) {
  const uid = state.activeUserId;
  const u = state.users[uid];
  const log = ensureLog(uid, selectedDate);
  const done = countHabitsDone(log);
  const stepGoal = getStepGoal(uid);
  const stepFrac = getStepFraction(log, uid);
  const stepPct = Math.round(stepFrac * 100);
  const dayPct = getDayScorePct(uid, selectedDate);
  const restUsedOther = countRestDaysInWeek(uid, selectedDate, selectedDate);
  const restUsedTotal = countRestDaysInWeek(uid, selectedDate);
  const restLocked = restUsedOther >= MAX_REST_DAYS_PER_WEEK && log.habits.workoutTag !== 'Rest';
  const circ = 2 * Math.PI * 24;
  const offset = circ * (1 - dayPct / 100);
  const prevW = getPreviousWeight(uid, selectedDate);
  const curW = typeof log.weight === 'number' && !Number.isNaN(log.weight) ? log.weight : null;
  const dPrev = curW !== null && prevW ? +(curW - prevW.weight).toFixed(2) : null;
  const dStart = curW !== null ? +(curW - u.startWeight).toFixed(2) : null;
  const dayNum = diffDays(state.startDate, selectedDate) + 1;
  const currentWeek = Math.min(state.durationWeeks, Math.max(1, Math.ceil(Math.max(1, dayNum) / 7)));
  const waistM = computeWaistMetrics(uid);
  const totalKcal = MEAL_KEYS.reduce((s, m) => s + (Number(log.meals[m.key]?.kcal) || 0), 0);
  const totalProt = MEAL_KEYS.reduce((s, m) => s + (Number(log.meals[m.key]?.protein) || 0), 0);
  const partnerId = uid === 'p1' ? 'p2' : 'p1';
  const bothDone = isDayComplete(uid, selectedDate) && isDayComplete(partnerId, selectedDate);

  root.innerHTML = `
    <section class="card row-between">
      <div class="row-wrap" style="gap:8px;">
        <button id="prev-day" class="btn btn-icon" aria-label="Previous day">‹</button>
        <div>
          <div class="row-wrap" style="gap:6px;">
            <strong style="letter-spacing:0.02em;">${formatNiceDate(selectedDate)}</strong>
            ${selectedDate === todayStr() ? '<span class="badge">Today</span>' : ''}
          </div>
          <div class="row-wrap" style="gap:8px;margin-top:3px;">
            <span class="sub" style="text-transform:uppercase;letter-spacing:0.08em;font-size:10.5px;">${dayNum >= 1 && dayNum <= TOTAL_DAYS ? `D${dayNum}/${TOTAL_DAYS}` : 'Outside 9W'}</span>
            <input id="date-picker" type="date" value="${selectedDate}" class="input" style="width:auto;padding:3px 7px;font-size:11px;" />
          </div>
        </div>
        <button id="next-day" class="btn btn-icon" aria-label="Next day">›</button>
      </div>
      <div class="row-wrap" style="gap:10px;">
        <div style="text-align:right;">
          <p class="stat-label">${escapeHtml(u.name)}</p>
          <strong class="dot-font tabular-nums" style="font-size:18px;color:#FFFDFB;">${done}/${HABITS.length}</strong>
        </div>
        <svg width="56" height="56" viewBox="0 0 60 60">
          <circle cx="30" cy="30" r="24" fill="none" stroke="rgba(229,193,153,0.14)" stroke-width="4.5" />
          <circle class="progress-ring-circle" cx="30" cy="30" r="24" fill="none" stroke="${escapeHtml(u.color)}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${offset}" />
          <text x="30" y="34" text-anchor="middle" fill="#FFFDFB" font-family="Doto, monospace" font-size="13" font-weight="700">${dayPct}%</text>
        </svg>
      </div>
    </section>

    ${bothDone ? `<div class="celebrate"><span>Both <strong>${escapeHtml(state.users.p1.name)}</strong> and <strong>${escapeHtml(state.users.p2.name)}</strong> completed all goals on ${formatShortDate(selectedDate)}!</span><span class="badge">Duo ✓</span></div>` : ''}

    <section class="card stack-md">
      <div class="row-between">
        <div><h3>Weight Check-In</h3><p class="sub">Syncs live to the shared progress graph</p></div>
        ${dStart !== null ? `<div class="row-wrap tabular-nums">
          ${dPrev !== null ? `<span class="badge">Prev: ${dPrev > 0 ? '+' : ''}${dPrev} kg</span>` : ''}
          <span class="badge" style="background:${escapeHtml(u.color)};border-color:transparent;color:#0A0A0B;">Total: ${dStart > 0 ? '+' : ''}${dStart} kg</span>
        </div>` : ''}
      </div>
      <div class="row-wrap">
        <div class="weight-wrap">
          <input id="weight-input" type="number" step="0.1" inputmode="decimal" placeholder="${u.startWeight}" value="${curW !== null ? curW : ''}" class="input input-lg tabular-nums" />
          <span class="weight-unit">kg</span>
        </div>
        <button id="save-weight" class="btn btn-primary" style="background:${escapeHtml(u.color)};padding:12px 16px;">Save Weight</button>
        ${curW !== null ? '<button id="clear-weight" class="btn" style="padding:12px;">Clear</button>' : ''}
      </div>
    </section>

    <section class="card stack-sm">
      <h3 style="margin-bottom:4px;">Daily Habits</h3>
      ${HABITS.map(h => {
        if (h.key === 'steps') {
          const hit = stepFrac >= 1;
          const sc = Number(log.stepCount) || 0;
          return `
            <div class="habit-item" style="${hit ? `background:${escapeHtml(u.color)}14;border-color:${escapeHtml(u.color)}55;` : ''}">
              <div class="habit-row" style="cursor:default;">
                <div class="row-wrap" style="gap:11px;flex-wrap:nowrap;align-items:center;">
                  <span class="badge dot-font tabular-nums" style="min-width:44px;justify-content:center;${hit ? `background:${escapeHtml(u.color)};border-color:transparent;color:#0A0A0B;` : 'color:var(--crema);'}">${stepPct}%</span>
                  <div>
                    <strong style="font-size:13.5px;">${h.label}</strong>
                    <p class="sub tabular-nums">${sc > 0 ? `${sc.toLocaleString()} / ${stepGoal.toLocaleString()} steps` : `0 / ${stepGoal.toLocaleString()} steps (auto)`}</p>
                  </div>
                </div>
                <span style="font-size:12px;font-weight:600;color:${hit ? escapeHtml(u.color) : 'var(--muted)'};">${hit ? 'Goal Hit' : 'Auto'}</span>
              </div>
              <div class="habit-tags" style="flex-direction:column;align-items:stretch;gap:7px;">
                <div class="progress-track" style="height:5px;"><div class="progress-fill" style="width:${stepPct}%;background:${escapeHtml(u.color)};"></div></div>
                <div class="row-wrap" style="align-items:center;gap:8px;">
                  <input id="steps-input" type="number" inputmode="numeric" class="input tabular-nums" style="max-width:200px;background:var(--card);padding:6px 10px;" placeholder="Steps today" value="${log.stepCount ?? ''}" />
                  <span class="sub">goal: ${stepGoal.toLocaleString()}</span>
                </div>
              </div>
            </div>
          `;
        }
        const checked = !!log.habits[h.key];
        return `
          <div class="habit-item" style="${checked ? `background:${escapeHtml(u.color)}14;border-color:${escapeHtml(u.color)}55;` : ''}">
            <button class="habit-row" data-toggle-habit="${h.key}">
              <div class="row-wrap" style="gap:11px;flex-wrap:nowrap;">
                <span class="habit-check" style="${checked ? `background:${escapeHtml(u.color)};border-color:transparent;` : ''}">
                  ${checked ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8"><path d="M20 6L9 17l-5-5"/></svg>' : ''}
                </span>
                <div>
                  <strong style="font-size:13.5px;">${h.label}</strong>
                  <p class="sub">${h.key === 'workout' && log.habits.workoutTag === 'Rest' ? `Rest day (${restUsedTotal}/${MAX_REST_DAYS_PER_WEEK} used this week)` : h.desc}</p>
                </div>
              </div>
              <span style="font-size:12px;font-weight:600;color:${checked ? escapeHtml(u.color) : 'var(--muted)'};">${checked ? (h.key === 'workout' && log.habits.workoutTag === 'Rest' ? 'Rest' : 'Done') : 'Tap'}</span>
            </button>
            ${h.key === 'workout' ? `<div class="habit-tags" style="align-items:center;">
              ${WORKOUT_TAGS.map(t => {
                const isRest = t === 'Rest';
                const disabled = isRest && restLocked;
                const active = log.habits.workoutTag === t;
                return `<button class="tag-btn ${active ? 'active' : ''}" data-workout-tag="${t}" ${disabled ? 'disabled style="opacity:0.38;cursor:not-allowed;" title="Max 2 rest days per week"' : (active ? `style="background:${escapeHtml(u.color)};"` : '')}>${t}${isRest ? ` (${restUsedTotal}/${MAX_REST_DAYS_PER_WEEK})` : ''}</button>`;
              }).join('')}
            </div>` : ''}
          </div>
        `;
      }).join('')}
    </section>

    <section class="card stack-md">
      <div class="row-between">
        <div><h3>Food Check-In</h3><p class="sub">Quick-log meals as On Plan or Off Plan</p></div>
        <div class="row-wrap tabular-nums">
          <span class="badge">${totalKcal}${u.targetCalories ? ` / ${u.targetCalories}` : ''} kcal</span>
          <span class="badge">${totalProt}${u.targetProtein ? ` / ${u.targetProtein}` : ''} g prot</span>
        </div>
      </div>
      <div class="stack-sm">
        ${MEAL_KEYS.map(m => {
          const entry = log.meals[m.key] || { status: '', note: '', kcal: '', protein: '' };
          return `
            <div class="meal-card">
              <div class="row-between">
                <strong style="font-size:12.5px;">${m.label}</strong>
                <div class="plan-toggle">
                  <button data-meal-status="${m.key}:on" style="${entry.status === 'on' ? 'background:#E5C199;color:#090605;' : ''}">On Plan</button>
                  <button data-meal-status="${m.key}:off" style="${entry.status === 'off' ? 'background:#B57A4E;color:#090605;' : ''}">Off Plan</button>
                </div>
              </div>
              <div class="meal-inputs">
                <input data-meal-field="${m.key}:note" type="text" class="input note-inp" style="background:var(--card);" placeholder="${m.placeholder}" value="${escapeHtml(entry.note)}" />
                <input data-meal-field="${m.key}:kcal" type="number" inputmode="numeric" class="input tabular-nums" style="background:var(--card);" placeholder="kcal" value="${escapeHtml(entry.kcal)}" />
                <input data-meal-field="${m.key}:protein" type="number" inputmode="numeric" class="input tabular-nums" style="background:var(--card);" placeholder="protein (g)" value="${escapeHtml(entry.protein)}" />
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </section>

    ${(() => {
      const raw = waistM.map[currentWeek];
      const val = raw !== undefined && raw !== null && raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : null;
      const delta = val !== null && waistM.baseline !== null ? +(val - waistM.baseline).toFixed(1) : null;
      let badgeText = currentWeek === 1 ? 'W1 baseline' : 'Δ vs W1';
      if (val !== null) {
        if (currentWeek === 1) badgeText = 'Baseline';
        else if (delta !== null) badgeText = `${delta > 0 ? '+' : ''}${delta.toFixed(1)} cm vs W1`;
      }
      return `
        <section class="card stack-md">
          <div class="row-between">
            <div>
              <h3>Week ${currentWeek} Waist</h3>
              <p class="sub">${escapeHtml(u.name)} · Weekly measurement (cm)</p>
            </div>
            <span class="badge tabular-nums" style="${val !== null && delta !== null && delta <= 0 ? `background:${escapeHtml(u.color)};border-color:transparent;color:#0A0A0B;` : ''}">${badgeText}</span>
          </div>
          <div class="row-wrap">
            <div class="weight-wrap">
              <input id="waist-input" type="number" step="0.1" inputmode="decimal" placeholder="${waistM.baseline ?? '84.5'}" value="${val !== null ? val : ''}" class="input input-lg tabular-nums" aria-label="Week ${currentWeek} waist in cm" />
              <span class="weight-unit">cm</span>
            </div>
            <button id="save-waist" class="btn btn-primary" style="background:${escapeHtml(u.color)};padding:12px 16px;">Save Waist</button>
            ${val !== null ? '<button id="clear-waist" class="btn" style="padding:12px;">Clear</button>' : ''}
          </div>
        </section>
      `;
    })()}
  `;

  const persist = () => { saveLocalState(); pushDailyLog(uid, selectedDate); };

  root.querySelector('#prev-day').onclick = () => { selectedDate = addDays(selectedDate, -1); renderCheckin(root); };
  root.querySelector('#next-day').onclick = () => { selectedDate = addDays(selectedDate, 1); renderCheckin(root); };
  root.querySelector('#date-picker').onchange = (e) => { if (e.target.value) { selectedDate = e.target.value; renderCheckin(root); } };

  const saveWeight = () => {
    const v = parseFloat(root.querySelector('#weight-input').value);
    if (Number.isNaN(v) || v <= 0) return showToast('Enter a valid weight in kg');
    log.weight = +v.toFixed(2);
    persist();
    showToast(`Saved ${log.weight} kg`);
    renderCheckin(root);
  };
  root.querySelector('#save-weight').onclick = saveWeight;
  root.querySelector('#weight-input').onkeydown = (e) => { if (e.key === 'Enter') saveWeight(); };
  const clr = root.querySelector('#clear-weight');
  if (clr) clr.onclick = () => { log.weight = null; persist(); renderCheckin(root); };

  root.querySelectorAll('[data-toggle-habit]').forEach(b => b.onclick = () => {
    const wasDuo = isDuoDayComplete(selectedDate);
    const k = b.dataset.toggleHabit;
    log.habits[k] = !log.habits[k];
    if (k === 'workout' && !log.habits.workout) log.habits.workoutTag = '';
    persist();
    renderCheckin(root);
    if (!wasDuo && isDuoDayComplete(selectedDate)) {
      notifyDuoLockIn();
    }
  });
  root.querySelectorAll('[data-workout-tag]').forEach(b => b.onclick = () => {
    const tag = b.dataset.workoutTag;
    if (tag === 'Rest' && log.habits.workoutTag !== 'Rest') {
      const usedOther = countRestDaysInWeek(uid, selectedDate, selectedDate);
      if (usedOther >= MAX_REST_DAYS_PER_WEEK) {
        return showToast(`Rest limit reached (max ${MAX_REST_DAYS_PER_WEEK}/week)`);
      }
    }
    const wasDuo = isDuoDayComplete(selectedDate);
    log.habits.workoutTag = tag;
    log.habits.workout = true;
    persist();
    renderCheckin(root);
    if (!wasDuo && isDuoDayComplete(selectedDate)) {
      notifyDuoLockIn();
    }
  });
  const si = root.querySelector('#steps-input');
  if (si) si.onchange = (e) => {
    const wasDuo = isDuoDayComplete(selectedDate);
    const val = e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value)));
    log.stepCount = val;
    log.habits.steps = val !== null && val >= getStepGoal(uid);
    persist();
    renderCheckin(root);
    if (!wasDuo && isDuoDayComplete(selectedDate)) {
      notifyDuoLockIn();
    }
  };
  root.querySelectorAll('[data-meal-status]').forEach(b => b.onclick = () => {
    const [mk, st] = b.dataset.mealStatus.split(':');
    log.meals[mk].status = log.meals[mk].status === st ? '' : st;
    persist();
    renderCheckin(root);
  });
  root.querySelectorAll('[data-meal-field]').forEach(inp => inp.onchange = (e) => {
    const [mk, f] = inp.dataset.mealField.split(':');
    log.meals[mk][f] = e.target.value;
    persist();
    if (f === 'kcal' || f === 'protein') renderCheckin(root);
  });
  const saveWaist = () => {
    const inp = root.querySelector('#waist-input');
    if (!inp) return;
    const raw = inp.value.trim();
    const map = getWaistMap(uid);
    if (raw === '') {
      delete map[currentWeek];
      saveLocalState();
      pushChallengeConfig();
      showToast(`Cleared W${currentWeek} waist`);
      renderCheckin(root);
      return;
    }
    const num = parseFloat(raw);
    if (Number.isNaN(num) || num <= 0) return showToast('Enter a valid waist in cm');
    map[currentWeek] = +num.toFixed(1);
    saveLocalState();
    pushChallengeConfig();
    showToast(`Saved W${currentWeek} waist: ${map[currentWeek]} cm`);
    renderCheckin(root);
  };
  const saveWaistBtn = root.querySelector('#save-waist');
  if (saveWaistBtn) saveWaistBtn.onclick = saveWaist;
  const waistInp = root.querySelector('#waist-input');
  if (waistInp) waistInp.onkeydown = (e) => { if (e.key === 'Enter') saveWaist(); };
  const clearWaistBtn = root.querySelector('#clear-waist');
  if (clearWaistBtn) clearWaistBtn.onclick = () => {
    delete getWaistMap(uid)[currentWeek];
    saveLocalState();
    pushChallengeConfig();
    showToast(`Cleared W${currentWeek} waist`);
    renderCheckin(root);
  };
}

function renderPlan(root) {
  const u1 = state.users.p1, u2 = state.users.p2, today = todayStr();
  root.innerHTML = `
    <div class="row-between">
      <div>
        <h2 class="dot-font" style="margin:0;font-size:20px;color:#FFFDFB;">9-WEEK PLAN</h2>
        <p class="sub">Tap any day tile to jump to check-in.</p>
      </div>
      <div class="row-wrap" style="font-size:11.5px;color:var(--muted);">
        <span class="badge"><span class="dot filled" style="width:7px;height:7px;background:${escapeHtml(u1.color)};"></span>${escapeHtml(u1.name)}</span>
        <span class="badge"><span class="dot filled" style="width:7px;height:7px;background:${escapeHtml(u2.color)};"></span>${escapeHtml(u2.name)}</span>
      </div>
    </div>
    ${PHASES.map(phase => `
      <div class="stack-sm">
        <div style="padding:6px 2px 0;">
          <strong style="font-size:11.5px;text-transform:uppercase;letter-spacing:0.12em;color:var(--crema);">${phase.title}</strong>
          <p class="sub">${phase.subtitle}</p>
        </div>
        ${phase.weeks.map(weekNum => {
          const isOpen = expandedWeeks.has(weekNum);
          const days = Array.from({ length: 7 }, (_, i) => addDays(state.startDate, (weekNum - 1) * 7 + i));
          const p1d = days.filter(d => isDayComplete('p1', d)).length;
          const p2d = days.filter(d => isDayComplete('p2', d)).length;
          const both = days.filter(d => isDayComplete('p1', d) && isDayComplete('p2', d)).length;
          return `
            <div class="week-card">
              <button class="week-head" data-toggle-week="${weekNum}">
                <div class="row-wrap" style="gap:12px;">
                  <span class="dot-font" style="font-size:22px;color:#FFFDFB;min-width:34px;">W${weekNum}</span>
                  <div>
                    <div class="row-wrap" style="gap:8px;"><span class="sub" style="color:var(--text);font-weight:600;">${formatShortDate(days[0])} – ${formatShortDate(days[6])}</span></div>
                    <p class="sub tabular-nums" style="font-size:11px;">${escapeHtml(u1.name)} ${p1d}/7 · ${escapeHtml(u2.name)} ${p2d}/7 · Both ${both}/7</p>
                  </div>
                </div>
                <span style="color:var(--crema);font-size:14px;">${isOpen ? '▴' : '▾'}</span>
              </button>
              ${isOpen ? `<div class="week-grid">${days.map(d => {
                const d1 = isDayComplete('p1', d), d2 = isDayComplete('p2', d);
                return `<button class="day-tile ${d === today ? 'today' : ''}" data-jump-date="${d}">
                  <span style="font-size:10px;text-transform:uppercase;color:var(--muted);">${parseDateStr(d).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                  <strong class="dot-font tabular-nums" style="font-size:14px;color:#FFFDFB;">${parseDateStr(d).getDate()}</strong>
                  <div class="duo-dots">
                    <span class="dot ${d1 ? 'filled' : ''}" style="${d1 ? `background:${escapeHtml(u1.color)};` : ''}"></span>
                    <span class="dot ${d2 ? 'filled' : ''}" style="${d2 ? `background:${escapeHtml(u2.color)};` : ''}"></span>
                  </div>
                </button>`;
              }).join('')}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `).join('')}
  `;

  root.querySelectorAll('[data-toggle-week]').forEach(b => b.onclick = () => {
    const w = Number(b.dataset.toggleWeek);
    expandedWeeks.has(w) ? expandedWeeks.delete(w) : expandedWeeks.add(w);
    renderPlan(root);
  });
  root.querySelectorAll('[data-jump-date]').forEach(b => b.onclick = () => {
    selectedDate = b.dataset.jumpDate;
    activeTab = 'checkin';
    renderAll();
  });
}

function renderSettings(root) {
  const u1 = state.users.p1, u2 = state.users.p2;
  const inviteUrl = challengeCode ? `${window.location.origin}${window.location.pathname}?code=${encodeURIComponent(challengeCode)}` : '';
  const samplePayload = JSON.stringify({
    code: challengeCode || 'YOUR_SHARED_CODE',
    player: state.activeUserId,
    date: todayStr(),
    weight: state.users[state.activeUserId].startWeight,
    steps: 9420,
    workout: 'Strength A',
    source: state.activeUserId === 'p1' ? 'apple_health' : 'google_health'
  }, null, 2);

  root.innerHTML = `
    <!-- Shared Code Cloud Sync -->
    <section class="card stack-md">
      <div class="row-between">
        <div>
          <h2>Live Cloud Sync (Shared Code)</h2>
          <p class="sub">No login required. Both phones enter the same private code to sync in real time.</p>
        </div>
        <span class="badge">${syncStatus === 'live' ? '● Connected' : syncStatus === 'syncing' ? 'Syncing…' : 'Local only'}</span>
      </div>

      <div class="row-wrap">
        <input id="sync-code-input" type="text" class="input" style="max-width:240px;font-family:ui-monospace,monospace;" placeholder="e.g., duo-7k9m-2p4x" value="${escapeHtml(challengeCode)}" />
        <button id="btn-join-code" class="btn btn-primary" style="background:${escapeHtml(u2.color)};">Connect Code</button>
        <button id="btn-create-code" class="btn">Generate &amp; Create New</button>
      </div>

      ${challengeCode ? `
        <div class="row-wrap" style="padding-top:4px;">
          <button id="btn-copy-invite" class="btn">Copy Partner Invite Link</button>
          <button id="btn-refresh-cloud" class="btn">Refresh from Cloud</button>
          <button id="btn-disconnect" class="btn">Disconnect</button>
        </div>
        <p class="sub">Send the invite link to your partner once—opening it connects their phone automatically.</p>
      ` : ''}
    </section>

    <!-- Google Health Sync -->
    <section class="card stack-md">
      <div class="row-between">
        <div>
          <h3>Google Health</h3>
          <p class="sub">Direct read-only sync for steps &amp; weight (${escapeHtml(state.users[state.activeUserId].name)}).</p>
        </div>
        <span id="gh-status-badge" class="badge">Checking…</span>
      </div>
      <div class="row-wrap">
        <button id="btn-gh-connect" class="btn btn-primary" style="background:var(--crema);" ${challengeCode ? '' : 'disabled style="opacity:0.5;"'}>Connect Google Health</button>
        <button id="btn-gh-sync" class="btn hidden">Sync Last 14 Days</button>
      </div>
    </section>


    <!-- Challenge Setup -->
    <section class="card stack-md">
      <h3>Challenge Setup</h3>
      <div class="grid-form-3">
        <label class="field"><span>Start Date</span><input id="cfg-start" type="date" class="input" value="${state.startDate}" /></label>
        <label class="field"><span>Target Weight Loss (kg)</span><input id="cfg-target" type="number" step="0.5" min="1" class="input tabular-nums" value="${state.targetLossKg}" /></label>
        <label class="field"><span>Duration (weeks)</span><input id="cfg-weeks" type="number" min="4" max="24" class="input tabular-nums" value="${state.durationWeeks}" /></label>
      </div>
    </section>

    <!-- Profiles -->
    <section class="grid-2">
      ${[['p1', u1], ['p2', u2]].map(([id, u]) => `
        <div class="card stack-sm">
          <div class="row-between">
            <h3>${escapeHtml(u.name)}</h3>
            <label class="row-wrap" style="font-size:12px;color:var(--muted);">Accent <input data-user="${id}" data-field="color" type="color" class="color-picker" value="${escapeHtml(u.color)}" /></label>
          </div>
          <label class="field"><span>Name</span><input data-user="${id}" data-field="name" type="text" class="input" value="${escapeHtml(u.name)}" /></label>
          <div class="grid-2" style="grid-template-columns:1fr 1fr;gap:8px;">
            <label class="field"><span>Start Weight (kg)</span><input data-user="${id}" data-field="startWeight" type="number" step="0.1" class="input tabular-nums" value="${u.startWeight}" /></label>
            <label class="field"><span>Height (cm)</span><input data-user="${id}" data-field="heightCm" type="number" step="1" min="100" max="240" class="input tabular-nums" value="${u.heightCm || (id === 'p1' ? 165 : 178)}" /></label>
          </div>
          <label class="field"><span>Step Goal</span><input data-user="${id}" data-field="stepGoal" type="number" step="500" class="input tabular-nums" value="${u.stepGoal || 8000}" /></label>
          <div class="grid-2" style="grid-template-columns:1fr 1fr;gap:8px;">
            <label class="field"><span>Daily Calories</span><input data-user="${id}" data-field="targetCalories" type="number" step="50" class="input tabular-nums" value="${u.targetCalories || ''}" /></label>
            <label class="field"><span>Daily Protein (g)</span><input data-user="${id}" data-field="targetProtein" type="number" step="5" class="input tabular-nums" value="${u.targetProtein || ''}" /></label>
          </div>
        </div>
      `).join('')}
    </section>

    <!-- Backup -->
    <section class="card stack-sm">
      <h3>Backup &amp; Data</h3>
      <p class="sub">Export/import JSON backups anytime, restore sample data, or clear logs.</p>
      <div class="row-wrap">
        <button id="btn-export" class="btn">Export JSON Backup</button>
        <label class="btn">Import JSON Backup<input id="input-import" type="file" accept=".json" class="hidden" /></label>
        <button id="btn-restore-sample" class="btn">Restore Sample Data</button>
        <button id="btn-clear-data" class="btn btn-primary" style="background:#B57A4E;">Reset / Clear Logs</button>
      </div>
    </section>
  `;

  // Sync handlers
  root.querySelector('#btn-join-code').onclick = async () => {
    const val = root.querySelector('#sync-code-input').value;
    const ok = await connectCloud(val, { createIfMissing: false });
    if (ok) showToast(`Connected to ${challengeCode}`);
  };
  root.querySelector('#btn-create-code').onclick = async () => {
    const newCode = generateCode();
    root.querySelector('#sync-code-input').value = newCode;
    const ok = await connectCloud(newCode, { createIfMissing: true });
    if (ok) showToast(`Created live challenge: ${newCode}`);
  };
  const copyInv = root.querySelector('#btn-copy-invite');
  if (copyInv) copyInv.onclick = () => { navigator.clipboard?.writeText(inviteUrl); showToast('Invite link copied!'); };
  const refCloud = root.querySelector('#btn-refresh-cloud');
  if (refCloud) refCloud.onclick = async () => { await pullCloudData(); renderAll(); showToast('Synced from cloud'); };
  const disc = root.querySelector('#btn-disconnect');
  if (disc) disc.onclick = () => {
    challengeCode = '';
    localStorage.removeItem(CODE_KEY);
    if (syncChannel) { try { syncChannel.unsubscribe(); } catch (_) {} syncChannel = null; }
    setSyncStatus('local', 'Local');
    renderSettings(root);
    showToast('Disconnected (local mode)');
  };

  // Google Health API (Direct OAuth Sync) handlers
  const ghBadge = root.querySelector('#gh-status-badge');
  const ghConnectBtn = root.querySelector('#btn-gh-connect');
  const ghSyncBtn = root.querySelector('#btn-gh-sync');
  if (ghBadge && challengeCode) {
    fetch(`${GOOGLE_HEALTH_SYNC_URL}?action=status&code=${encodeURIComponent(challengeCode)}&player=${encodeURIComponent(state.activeUserId)}`)
      .then(r => r.json())
      .then(s => {
        if (!s.configured) ghBadge.textContent = 'Needs OAuth Keys';
        else if (s.connected) {
          ghBadge.textContent = '● Connected';
          if (ghSyncBtn) ghSyncBtn.classList.remove('hidden');
        } else {
          ghBadge.textContent = 'Ready to connect';
        }
      })
      .catch(() => { ghBadge.textContent = 'Unavailable'; });
  } else if (ghBadge) {
    ghBadge.textContent = 'Link code first';
  }
  if (ghConnectBtn) ghConnectBtn.onclick = async () => {
    if (!challengeCode) return;
    try {
      const res = await fetch(`${GOOGLE_HEALTH_SYNC_URL}?action=auth-url&code=${encodeURIComponent(challengeCode)}&player=${encodeURIComponent(state.activeUserId)}`);
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || 'OAuth not configured yet.');
      window.location.href = data.url;
    } catch (err) {
      showToast(err.message || 'Configure OAuth Client ID & Secret in Supabase first');
    }
  };
  if (ghSyncBtn) ghSyncBtn.onclick = async () => {
    if (!challengeCode) return;
    try {
      ghSyncBtn.textContent = 'Syncing…';
      const res = await fetch(GOOGLE_HEALTH_SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: challengeCode, player: state.activeUserId, days: 14 })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sync failed.');
      await pullCloudData();
      renderAll();
      showToast(`Synced ${data.updatedCount || 0} day(s) from Google Health!`);
    } catch (err) {
      showToast(err.message || 'Google Health sync failed');
      ghSyncBtn.textContent = 'Sync Last 14 Days';
    }
  };

  // Config & profiles
  root.querySelector('#cfg-start').onchange = (e) => { if (e.target.value) { state.startDate = e.target.value; saveLocalState(); pushChallengeConfig(); renderChrome(); showToast('Updated start date'); } };
  root.querySelector('#cfg-target').onchange = (e) => { const v = parseFloat(e.target.value); if (v > 0) { state.targetLossKg = v; saveLocalState(); pushChallengeConfig(); showToast('Updated target'); } };
  root.querySelector('#cfg-weeks').onchange = (e) => { const v = parseInt(e.target.value, 10); if (v >= 4 && v <= 24) { state.durationWeeks = v; saveLocalState(); pushChallengeConfig(); showToast('Updated duration'); } };
  root.querySelectorAll('[data-user]').forEach(el => el.onchange = (e) => {
    const id = el.dataset.user, f = el.dataset.field;
    let val = e.target.value;
    if (['startWeight', 'heightCm', 'stepGoal', 'targetCalories', 'targetProtein'].includes(f)) val = val === '' ? '' : Number(val);
    state.users[id][f] = val;
    saveLocalState();
    pushChallengeConfig();
    renderChrome();
    showToast(`Saved ${state.users[id].name}`);
  });

  // Backup
  root.querySelector('#btn-export').onclick = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `9-week-recomp-backup-${todayStr()}.json`; a.click();
    URL.revokeObjectURL(url);
    showToast('Exported JSON backup');
  };
  root.querySelector('#input-import').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed.users || !parsed.logs) throw new Error();
        state = parsed;
        saveLocalState();
        if (challengeCode) { await pushChallengeConfig(); await pushAllLogs(); }
        renderAll();
        showToast('Backup restored!');
      } catch { showToast('Invalid JSON backup'); }
    };
    reader.readAsText(file);
  };
  root.querySelector('#btn-restore-sample').onclick = async () => {
    state = createSampleState();
    saveLocalState();
    if (challengeCode) { await pushChallengeConfig(); await pushAllLogs(); }
    renderAll();
    showToast('Restored 10-day sample data');
  };
  root.querySelector('#btn-clear-data').onclick = async () => {
    if (!confirm('Clear all daily logs, weigh-ins, and meals for both partners?')) return;
    state.logs = { p1: {}, p2: {} };
    state.startDate = todayStr();
    selectedDate = todayStr();
    saveLocalState();
    if (challengeCode) {
      const client = getSupabase(challengeCode);
      if (client) await client.from('daily_logs').delete().eq('challenge_code', challengeCode);
      await pushChallengeConfig();
    }
    renderAll();
    showToast('Cleared all logs');
  };
}

function renderAll() {
  renderChrome();
  const root = document.getElementById('app');
  if (activeTab !== 'dashboard' && cleanupHeroParallax) {
    cleanupHeroParallax();
    cleanupHeroParallax = null;
  }
  if (activeTab === 'dashboard') renderDashboard(root);
  else if (activeTab === 'checkin') renderCheckin(root);
  else if (activeTab === 'plan') renderPlan(root);
  else renderSettings(root);
}

function showLaunchSplash() {
  const dayNum = Math.min(TOTAL_DAYS, Math.max(1, diffDays(state.startDate, todayStr()) + 1));
  const daysLeft = Math.max(0, TOTAL_DAYS - dayNum);
  const progressPct = Math.round((dayNum / TOTAL_DAYS) * 100);
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const startCount = daysLeft > 9 ? 9 : 0;
  const initialCount = reduced ? daysLeft : startCount;
  const unitLabel = (n) => (n === 1 ? 'DAY' : 'DAYS');

  const overlay = document.createElement('div');
  overlay.className = 'splash-overlay';
  overlay.setAttribute('aria-label', 'RECOMP 9W loading screen');
  overlay.innerHTML = `
    <div class="splash-logo-wrap">
      <img class="splash-logo-img" src="./assets/logo-anim.gif" alt="RECOMP 9W logo" />
      <div class="splash-logo-fallback" style="display:none;" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#090605" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 12h4l3-7 4 14 3-7h4"/>
        </svg>
      </div>
    </div>
    <div class="splash-count tabular-nums" id="splash-count">${initialCount} ${unitLabel(initialCount)} LEFT</div>
    <div class="splash-progress-wrap">
      <div class="splash-progress-track">
        <div class="splash-progress-fill" id="splash-progress-fill" style="width:${reduced ? progressPct : 0}%;"></div>
      </div>
      <div class="splash-progress-meta">
        <span>D${dayNum} / ${TOTAL_DAYS}</span>
        <span>D${TOTAL_DAYS} / ${TOTAL_DAYS}</span>
      </div>
    </div>
  `;

  const img = overlay.querySelector('.splash-logo-img');
  const fallback = overlay.querySelector('.splash-logo-fallback');
  if (img && fallback) {
    img.onerror = () => {
      img.style.display = 'none';
      fallback.style.display = 'flex';
    };
  }

  document.body.appendChild(overlay);

  const countEl = overlay.querySelector('#splash-count');
  const fillEl = overlay.querySelector('#splash-progress-fill');
  let rafId = null;

  if (!reduced && countEl) {
    const durationMs = 1150;
    const t0 = performance.now();
    requestAnimationFrame(() => {
      if (fillEl) fillEl.style.width = `${progressPct}%`;
    });
    const step = (now) => {
      const t = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3); // smooth ease-out cubic
      const val = Math.round(startCount + (daysLeft - startCount) * eased);
      countEl.textContent = `${val} ${unitLabel(val)} LEFT`;
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        rafId = null;
      }
    };
    rafId = requestAnimationFrame(step);
  }

  const holdMs = reduced ? 600 : 1950;
  setTimeout(() => {
    if (rafId) cancelAnimationFrame(rafId);
    overlay.classList.add('exit');
    setTimeout(() => overlay.remove(), reduced ? 220 : 520);
  }, holdMs);
}

// Initial render + launch splash + auto-connect if code is stored or in URL
showLaunchSplash();
renderAll();
const _ghResult = new URLSearchParams(window.location.search).get('google_health');
if (_ghResult === 'connected') showToast('Google Health connected & synced!');
else if (_ghResult === 'error') showToast('Google Health connection failed — try again');
if (challengeCode) {
  connectCloud(challengeCode, { createIfMissing: false });
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && challengeCode) {
    autoSyncGoogleHealth();
  }
});
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  });
}
