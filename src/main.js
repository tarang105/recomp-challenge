import { getSupabase, EDGE_FUNCTION_URL, GOOGLE_HEALTH_SYNC_URL } from './supabaseClient.js';

const STORAGE_KEY = 'recomp_duo_v2';
const CODE_KEY = 'recomp_duo_code_v2';
const TOTAL_DAYS = 63;
const WORKOUT_TAGS = ['Strength A', 'Strength B', 'Strength C', 'Run'];
const MEAL_KEYS = [
  { key: 'breakfast', label: 'Breakfast', placeholder: 'e.g., Greek yogurt & berries' },
  { key: 'lunch', label: 'Lunch', placeholder: 'e.g., Grilled chicken bowl' },
  { key: 'snack', label: 'Snack', placeholder: 'e.g., Protein shake & apple' },
  { key: 'dinner', label: 'Dinner', placeholder: 'e.g., Salmon, rice & broccoli' }
];
const HABITS = [
  { key: 'workout', label: 'Workout / Run', short: 'Train', desc: 'Unchecked = Rest day' },
  { key: 'protein', label: 'Hit Protein Target', short: 'Protein', desc: 'Stay on macro goal' },
  { key: 'calories', label: 'Stayed in Calorie Target', short: 'Calories', desc: 'Respect daily budget' },
  { key: 'steps', label: 'Daily Steps (8,000+)', short: 'Steps', desc: 'Move throughout the day' }
];
const PHASES = [
  { id: 1, title: 'Phase 1: Base & Adaptation', subtitle: 'Build consistency, lock in protein & daily steps', weeks: [1, 2, 3] },
  { id: 2, title: 'Phase 2: Overload & Conditioning', subtitle: 'Progressive strength overload & steady cardio pace', weeks: [4, 5, 6] },
  { id: 3, title: 'Phase 3: Peak & Consolidation', subtitle: 'Maintain intensity, refine nutrition & finish strong', weeks: [7, 8, 9] }
];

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
let chartMode = 'percent';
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
    return true;
  } catch (err) {
    console.error('Supabase connect error:', err);
    setSyncStatus('error', 'Offline');
    showToast('Could not connect — using local copy');
    return false;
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
function countHabitsDone(log) {
  return log?.habits ? HABITS.reduce((acc, h) => acc + (log.habits[h.key] ? 1 : 0), 0) : 0;
}
function isDayComplete(userId, dateStr) {
  return countHabitsDone(getLog(userId, dateStr)) === HABITS.length;
}
function getStreak(userId) {
  let d = todayStr();
  if (!isDayComplete(userId, d)) d = addDays(d, -1);
  let streak = 0;
  while (streak < TOTAL_DAYS && isDayComplete(userId, d)) { streak++; d = addDays(d, -1); }
  return streak;
}
function getLatestWeight(userId) {
  const dates = Object.keys(state.logs[userId] || {}).sort().reverse();
  for (const d of dates) {
    const w = state.logs[userId][d]?.weight;
    if (typeof w === 'number' && !Number.isNaN(w)) return { date: d, weight: w };
  }
  return null;
}
function getPreviousWeight(userId, beforeDateStr) {
  const dates = Object.keys(state.logs[userId] || {}).filter(d => d < beforeDateStr).sort().reverse();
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

  const stepVals = Object.values(state.logs[userId] || {})
    .map(l => Number(l?.stepCount))
    .filter(n => Number.isFinite(n) && n > 0);
  const stepsAvg = stepVals.length ? Math.round(stepVals.reduce((a, b) => a + b, 0) / stepVals.length) : null;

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
  const lastIdx = getLastLoggedDayIdx(userId);
  return Array.from({ length: TOTAL_DAYS }, (_, i) => {
    const date = addDays(state.startDate, i);
    const w = getLog(userId, date)?.weight;
    const valid = typeof w === 'number' && !Number.isNaN(w) ? w : null;
    raw.push(valid);
    const win = [];
    for (let j = Math.max(0, i - 6); j <= i; j++) if (raw[j] !== null) win.push(raw[j]);
    const avgW = (valid !== null || (i <= lastIdx && win.length)) ? win.reduce((a, b) => a + b, 0) / win.length : null;
    const rawLost = valid !== null ? +(u.startWeight - valid).toFixed(2) : null;
    const avgLost = avgW !== null ? +(u.startWeight - avgW).toFixed(2) : null;
    return {
      idx: i, day: i + 1, date, weight: valid,
      avgWeight: avgW !== null ? +avgW.toFixed(2) : null,
      rawLost, avgLost,
      rawPct: rawLost !== null && state.targetLossKg > 0 ? +((rawLost / state.targetLossKg) * 100).toFixed(1) : null,
      avgPct: avgLost !== null && state.targetLossKg > 0 ? +((avgLost / state.targetLossKg) * 100).toFixed(1) : null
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
  const s1 = buildSeries('p1');
  const s2 = buildSeries('p2');
  const u1 = state.users.p1;
  const u2 = state.users.p2;
  const isPct = chartMode === 'percent';
  const targetMax = isPct ? 100 : state.targetLossKg;

  let minVal = 0, maxVal = targetMax;
  [...s1, ...s2].forEach(pt => {
    const a = isPct ? pt.rawPct : pt.rawLost;
    const b = isPct ? pt.avgPct : pt.avgLost;
    if (a !== null) { minVal = Math.min(minVal, a); maxVal = Math.max(maxVal, a); }
    if (b !== null) { minVal = Math.min(minVal, b); maxVal = Math.max(maxVal, b); }
  });
  const pad = isPct ? 10 : 0.4;
  minVal = Math.floor((minVal - (minVal < 0 ? pad : 0)) * (isPct ? 0.1 : 2)) / (isPct ? 0.1 : 2);
  maxVal = Math.ceil((maxVal + pad) * (isPct ? 0.1 : 2)) / (isPct ? 0.1 : 2);
  if (maxVal <= minVal) maxVal = minVal + (isPct ? 100 : 5);

  const W = 640, H = 128, padL = 38, padR = 10, padT = 10, padB = 22;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const xOf = (i) => padL + (i / (TOTAL_DAYS - 1)) * plotW;
  const yOf = (v) => padT + (1 - (v - minVal) / (maxVal - minVal)) * plotH;

  let grid = '';
  for (let i = 0; i <= 2; i++) {
    const v = minVal + ((maxVal - minVal) / 2) * i;
    const y = yOf(v);
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(229,193,153,0.10)" stroke-width="1" />
      <text x="${padL - 6}" y="${y + 3}" text-anchor="end" fill="#9D8F84" font-size="10">${isPct ? `${Math.round(v)}%` : `${v.toFixed(1)}`}</text>`;
  }
  let xTicks = '';
  for (let w = 0; w <= 9; w += 3) {
    const i = Math.min(TOTAL_DAYS - 1, w === 0 ? 0 : w * 7 - 1);
    xTicks += `<text x="${xOf(i)}" y="${H - 6}" text-anchor="${w === 0 ? 'start' : w === 9 ? 'end' : 'middle'}" fill="#9D8F84" font-size="10">${w === 0 ? 'Start' : `W${w}`}</text>`;
  }
  const pathOf = (s) => s.reduce((d, p) => {
    const v = isPct ? p.avgPct : p.avgLost;
    return v === null ? d : `${d}${d ? 'L' : 'M'} ${xOf(p.idx).toFixed(1)} ${yOf(v).toFixed(1)} `;
  }, '');
  const dotsOf = (s, color) => s.map(p => {
    const v = isPct ? p.rawPct : p.rawLost;
    if (v === null) return '';
    return `<circle cx="${xOf(p.idx).toFixed(1)}" cy="${yOf(v).toFixed(1)}" r="${hoverDayIdx === p.idx ? 4.2 : 2.3}" fill="${escapeHtml(color)}" stroke="#110D0B" stroke-width="1" />`;
  }).join('');

  const p1Path = pathOf(s1), p2Path = pathOf(s2);
  const infoIdx = hoverDayIdx !== null ? hoverDayIdx : Math.max(getLastLoggedDayIdx('p1'), getLastLoggedDayIdx('p2'), 0);
  const d1 = s1[infoIdx], d2 = s2[infoIdx];

  container.innerHTML = `
    <div class="chart-scroll">
      <svg id="progress-svg" class="chart-svg" style="min-width:260px;" viewBox="0 0 ${W} ${H}" role="img" aria-label="Shared 9-week progress line graph">
        ${grid}${xTicks}
        <path d="M ${xOf(0)} ${yOf(0)} L ${xOf(TOTAL_DAYS - 1)} ${yOf(targetMax)}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.2" stroke-dasharray="4 4" />
        ${hoverDayIdx !== null ? `<line x1="${xOf(hoverDayIdx)}" y1="${padT}" x2="${xOf(hoverDayIdx)}" y2="${padT + plotH}" stroke="rgba(255,255,255,0.3)" stroke-width="1" stroke-dasharray="2 3" />` : ''}
        ${p1Path ? `<path d="${p1Path}" fill="none" stroke="${escapeHtml(u1.color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` : ''}
        ${p2Path ? `<path d="${p2Path}" fill="none" stroke="${escapeHtml(u2.color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` : ''}
        ${dotsOf(s1, u1.color)}${dotsOf(s2, u2.color)}
        <rect id="chart-hit" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent" />
      </svg>
    </div>
    <div class="row-between tabular-nums" style="font-size:11px;margin-top:4px;padding-top:5px;border-top:1px solid rgba(229,193,153,0.10);">
      <span style="color:var(--muted);">D${infoIdx + 1}</span>
      <div class="row-wrap" style="gap:10px;">
        <span class="row-wrap" style="gap:4px;">
          <span class="dot filled" style="width:7px;height:7px;background:${escapeHtml(u1.color)};"></span>
          <span>${escapeHtml(u1.name)}</span>
          <strong>${d1.avgLost !== null ? (isPct ? `${d1.avgPct}%` : `-${d1.avgLost}`) : '—'}</strong>
        </span>
        <span class="row-wrap" style="gap:4px;">
          <span class="dot filled" style="width:7px;height:7px;background:${escapeHtml(u2.color)};"></span>
          <span>${escapeHtml(u2.name)}</span>
          <strong>${d2.avgLost !== null ? (isPct ? `${d2.avgPct}%` : `-${d2.avgLost}`) : '—'}</strong>
        </span>
      </div>
    </div>
  `;

  const svg = container.querySelector('#progress-svg');
  const hit = container.querySelector('#chart-hit');
  const move = (clientX) => {
    const r = svg.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, (((clientX - r.left) / r.width) * W - padL) / plotW));
    const idx = Math.round(t * (TOTAL_DAYS - 1));
    if (idx !== hoverDayIdx) { hoverDayIdx = idx; renderProgressChart(container); }
  };
  hit.addEventListener('pointermove', (e) => move(e.clientX));
  hit.addEventListener('pointerdown', (e) => move(e.clientX));
  svg.addEventListener('pointerleave', () => { if (hoverDayIdx !== null) { hoverDayIdx = null; renderProgressChart(container); } });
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
  const heroImg = activeId === 'p1' ? './images/elisa.jpg?v=7' : './images/tarang.jpg?v=5';
  const goalPct = Math.max(0, Math.min(100, Math.round(activeM.pct)));
  const todayDone = countHabitsDone(activeM.todayLog);
  const todayPct = Math.round((todayDone / HABITS.length) * 100);
  const streakPct = Math.min(100, Math.round((activeM.streak / 14) * 100));

  // Build radial tick ring SVG for Streak HUD card
  const totalTicks = 28;
  const litTicks = Math.round((streakPct / 100) * totalTicks);
  const radialTicks = Array.from({ length: totalTicks }, (_, i) => {
    const angle = (i / totalTicks) * 360 - 90;
    const rad = (angle * Math.PI) / 180;
    const r1 = 22, r2 = i < litTicks ? 27 : 25.5;
    const x1 = 29 + r1 * Math.cos(rad), y1 = 29 + r1 * Math.sin(rad);
    const x2 = 29 + r2 * Math.cos(rad), y2 = 29 + r2 * Math.sin(rad);
    const stroke = i < litTicks ? '#E5C199' : 'rgba(229,193,153,0.18)';
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="${i < litTicks ? 1.7 : 1}" stroke-linecap="round" />`;
  }).join('');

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
    <!-- Coffee-Lit Silhouette Hero HUD -->
    <section class="hero-stage">
      <img class="hero-bg-img" src="${heroImg}" alt="${escapeHtml(activeUser.name)} silhouette" />
      <div class="hero-vignette"></div>

      <!-- Top Row: Compact Dot-Matrix Week Numeral + Goal Card -->
      <div class="hero-top-row">
        <div class="hero-week-badge">
          <span class="hero-week-num">${weekNum}</span>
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

          <div class="hud-card">
            <div class="hud-title"><span>Streak</span></div>
            <div class="hud-ring-wrap">
              <svg viewBox="0 0 58 58">${radialTicks}</svg>
              <span class="hud-val" style="font-size:18px;">${activeM.streak}</span>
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
          </div>
        </div>
        <div id="chart-mount"></div>
      </div>
    </section>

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
}

function renderCheckin(root) {
  const uid = state.activeUserId;
  const u = state.users[uid];
  const log = ensureLog(uid, selectedDate);
  const done = countHabitsDone(log);
  const circ = 2 * Math.PI * 24;
  const offset = circ * (1 - done / HABITS.length);
  const prevW = getPreviousWeight(uid, selectedDate);
  const curW = typeof log.weight === 'number' && !Number.isNaN(log.weight) ? log.weight : null;
  const dPrev = curW !== null && prevW ? +(curW - prevW.weight).toFixed(2) : null;
  const dStart = curW !== null ? +(curW - u.startWeight).toFixed(2) : null;
  const dayNum = diffDays(state.startDate, selectedDate) + 1;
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
          <text x="30" y="34" text-anchor="middle" fill="#FFFDFB" font-family="Doto, monospace" font-size="13" font-weight="700">${Math.round((done / HABITS.length) * 100)}%</text>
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
                  <p class="sub">${h.key === 'steps' && log.stepCount ? `${log.stepCount.toLocaleString()} steps synced/logged` : h.desc}</p>
                </div>
              </div>
              <span style="font-size:12px;font-weight:600;color:${checked ? escapeHtml(u.color) : 'var(--muted)'};">${checked ? 'Done' : 'Tap'}</span>
            </button>
            ${h.key === 'workout' ? `<div class="habit-tags">${WORKOUT_TAGS.map(t => `<button class="tag-btn ${log.habits.workoutTag === t ? 'active' : ''}" data-workout-tag="${t}" style="${log.habits.workoutTag === t ? `background:${escapeHtml(u.color)};` : ''}">${t}</button>`).join('')}</div>` : ''}
            ${h.key === 'steps' ? `<div class="habit-tags" style="align-items:center;"><input id="steps-input" type="number" inputmode="numeric" class="input tabular-nums" style="max-width:220px;background:var(--card);padding:6px 10px;" placeholder="Exact steps (optional)" value="${log.stepCount ?? ''}" /><span class="sub">goal: ${(u.stepGoal || 8000).toLocaleString()}</span></div>` : ''}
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
    const k = b.dataset.toggleHabit;
    log.habits[k] = !log.habits[k];
    if (k === 'workout' && !log.habits.workout) log.habits.workoutTag = '';
    persist();
    renderCheckin(root);
    if (isDayComplete(uid, selectedDate) && isDayComplete(partnerId, selectedDate)) showToast('Both partners completed today!');
  });
  root.querySelectorAll('[data-workout-tag]').forEach(b => b.onclick = () => {
    log.habits.workoutTag = b.dataset.workoutTag;
    log.habits.workout = true;
    persist();
    renderCheckin(root);
  });
  const si = root.querySelector('#steps-input');
  if (si) si.onchange = (e) => {
    const val = e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value)));
    log.stepCount = val;
    if (val !== null && val >= (u.stepGoal || 8000)) log.habits.steps = true;
    persist();
    renderCheckin(root);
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

    <!-- Google Health API (Direct OAuth Sync) -->
    <section class="card stack-md">
      <div class="row-between">
        <div>
          <h3>Google Health API (Direct Sync)</h3>
          <p class="sub">Read-only cloud sync for steps &amp; weight via Google OAuth 2.0. Tokens stay encrypted server-side.</p>
        </div>
        <span id="gh-status-badge" class="badge">Checking…</span>
      </div>
      <div class="row-wrap">
        <button id="btn-gh-connect" class="btn btn-primary" style="background:var(--crema);" ${challengeCode ? '' : 'disabled style="opacity:0.5;"'}>Connect Google Health</button>
        <button id="btn-gh-sync" class="btn" ${challengeCode ? '' : 'disabled style="opacity:0.5;"'}>Sync Last 14 Days</button>
      </div>
      <div class="stack-sm">
        <span class="sub">OAuth Redirect URI (paste into Google Cloud Console once)</span>
        <div class="row-wrap">
          <code class="code-box" style="flex:1;">${escapeHtml(GOOGLE_HEALTH_SYNC_URL)}?action=callback</code>
          <button id="btn-copy-gh-redirect" class="btn">Copy URI</button>
        </div>
      </div>
    </section>

    <!-- Automatic Health Sync (Edge Function Webhook) -->
    <section class="card stack-md">
      <div>
        <h3>Automated Health Sync (Edge Function)</h3>
        <p class="sub">Automatically push daily steps &amp; weight from <strong>Apple Health (iOS Shortcuts)</strong> or <strong>Google Health / Android</strong> via a free webhook.</p>
      </div>

      <div class="stack-sm">
        <span class="sub">Webhook URL (POST JSON)</span>
        <div class="row-wrap">
          <code class="code-box" style="flex:1;">${escapeHtml(EDGE_FUNCTION_URL)}</code>
          <button id="btn-copy-webhook" class="btn">Copy URL</button>
          ${challengeCode ? '<button id="btn-copy-code" class="btn">Copy Code</button>' : ''}
        </div>
      </div>

      <!-- Step-by-step Apple Health (iPhone) Guide -->
      <details class="guide-box" open>
        <summary>
          <span>Apple Health (iPhone) — 2-Min Shortcuts Setup</span>
          <span class="badge">Free · Built-in</span>
        </summary>
        <div class="guide-body">
          <ol class="step-list">
            <li>
              <span class="step-num">1</span>
              <span>Open Apple's built-in <strong>Shortcuts</strong> app → tap the <strong>Automation</strong> tab at the bottom → tap <strong>+</strong> → <strong>Time of Day</strong> (e.g. <span class="inline-code">21:00</span>, Daily, <strong>Run Immediately</strong>) → <strong>New Blank Automation</strong>.</span>
            </li>
            <li>
              <span class="step-num">2</span>
              <span>Add action <strong>Find Health Samples</strong> → Type: <strong>Steps</strong> → Start Date: <strong>is today</strong>. Then add <strong>Calculate Statistics</strong> → Operation: <strong>Sum</strong> (of the Health Samples).</span>
            </li>
            <li>
              <span class="step-num">3</span>
              <span>Add action <strong>Find Health Samples</strong> → Type: <strong>Weight</strong> → Sort by: <strong>Start Date</strong> → Order: <strong>Latest First</strong> → Limit: <strong>1</strong>.</span>
            </li>
            <li>
              <span class="step-num">4</span>
              <span>Add action <strong>Get Contents of URL</strong> → paste the <strong>Webhook URL</strong> above → tap the arrow to expand → set Method to <strong>POST</strong> → Request Body: <strong>JSON</strong>.</span>
            </li>
            <li>
              <span class="step-num">5</span>
              <span>Add 5 JSON fields:
                <div class="row-wrap" style="margin-top:6px;gap:6px;">
                  <span class="inline-code">code</span> = <span class="inline-code">${escapeHtml(challengeCode || 'YOUR_SHARED_CODE')}</span>
                  <span class="inline-code">player</span> = <span class="inline-code">${escapeHtml(state.activeUserId)}</span> (${escapeHtml(state.users[state.activeUserId].name)})
                  <span class="inline-code">steps</span> = <em>Sum</em> (Number)
                  <span class="inline-code">weight</span> = <em>Health Samples</em> (Number)
                  <span class="inline-code">source</span> = <span class="inline-code">apple_health</span>
                </div>
              </span>
            </li>
            <li>
              <span class="step-num">6</span>
              <span>Tap <strong>▶ Play</strong> once to test &amp; allow Health access when iOS prompts you. Done — it now syncs automatically every evening!</span>
            </li>
          </ol>
        </div>
      </details>

      <!-- Collapsible Android / Advanced Guide -->
      <details class="guide-box">
        <summary>
          <span>Android (Google Health) &amp; JSON Payload</span>
          <span class="badge">Tasker / CSV</span>
        </summary>
        <div class="guide-body">
          <p class="sub" style="margin-top:10px;">Use <strong>Tasker</strong> (with a Health Connect plugin) or <strong>HTTP Shortcuts</strong> to POST JSON to the Webhook URL above, or upload a CSV/JSON export below anytime.</p>
          <pre class="code-box">${escapeHtml(samplePayload)}</pre>
        </div>
      </details>

      <div class="row-wrap">
        <button id="btn-test-webhook" class="btn" ${challengeCode ? '' : 'disabled style="opacity:0.5;"'}>Send Test Sync to Webhook</button>
        ${!challengeCode ? '<span class="sub">Connect a shared code above first to test.</span>' : ''}
      </div>
    </section>

    <!-- Manual Health File Import -->
    <section class="card stack-md">
      <div>
        <h3>Import Health Export File</h3>
        <p class="sub">Supports <strong>Google Health Connect / Google Fit CSV &amp; JSON</strong> and <strong>Apple Health export.xml</strong> (parsed privately in your browser).</p>
      </div>
      <div class="row-wrap" style="align-items:flex-end;">
        <label class="field" style="min-width:160px;">
          <span>Import into profile</span>
          <select id="health-target-user" class="select">
            <option value="p1" ${state.activeUserId === 'p1' ? 'selected' : ''}>${escapeHtml(u1.name)}</option>
            <option value="p2" ${state.activeUserId === 'p2' ? 'selected' : ''}>${escapeHtml(u2.name)}</option>
          </select>
        </label>
        <label class="btn btn-primary" style="background:${escapeHtml(state.users[state.activeUserId].color)};">
          Upload CSV / JSON / XML
          <input id="health-file-input" type="file" accept=".csv,.json,.xml" class="hidden" />
        </label>
        <button id="health-demo-btn" class="btn">Try Sample CSV</button>
      </div>

      ${healthPreview ? `
        <div class="stat-box stack-sm">
          <div class="row-between">
            <strong>${escapeHtml(healthPreview.filename)} · ${escapeHtml(healthPreview.formatLabel)}</strong>
            <span class="badge">${healthPreview.weightDays} weights · ${healthPreview.stepDays} steps · ${healthPreview.workoutDays} workouts</span>
          </div>
          <div class="row-wrap">
            <button id="health-apply-btn" class="btn btn-primary" style="background:#E5C199;">Apply to Profile &amp; Sync</button>
            <button id="health-cancel-btn" class="btn">Cancel</button>
          </div>
        </div>
      ` : ''}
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

  root.querySelector('#btn-copy-webhook').onclick = () => { navigator.clipboard?.writeText(EDGE_FUNCTION_URL); showToast('Webhook URL copied!'); };
  const copyCodeBtn = root.querySelector('#btn-copy-code');
  if (copyCodeBtn) copyCodeBtn.onclick = () => { navigator.clipboard?.writeText(challengeCode); showToast('Shared code copied!'); };

  // Google Health API (Direct OAuth Sync) handlers
  const copyGhRedirect = root.querySelector('#btn-copy-gh-redirect');
  if (copyGhRedirect) copyGhRedirect.onclick = () => {
    navigator.clipboard?.writeText(`${GOOGLE_HEALTH_SYNC_URL}?action=callback`);
    showToast('Redirect URI copied!');
  };
  const ghBadge = root.querySelector('#gh-status-badge');
  if (ghBadge && challengeCode) {
    fetch(`${GOOGLE_HEALTH_SYNC_URL}?action=status&code=${encodeURIComponent(challengeCode)}&player=${encodeURIComponent(state.activeUserId)}`)
      .then(r => r.json())
      .then(s => {
        if (!s.configured) ghBadge.textContent = 'Needs OAuth Keys';
        else if (s.connected) ghBadge.textContent = '● Connected';
        else ghBadge.textContent = 'Ready to connect';
      })
      .catch(() => { ghBadge.textContent = 'Unavailable'; });
  } else if (ghBadge) {
    ghBadge.textContent = 'Link code first';
  }
  const ghConnectBtn = root.querySelector('#btn-gh-connect');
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
  const ghSyncBtn = root.querySelector('#btn-gh-sync');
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
  root.querySelector('#btn-test-webhook').onclick = async () => {
    if (!challengeCode) return;
    try {
      const res = await fetch(EDGE_FUNCTION_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: challengeCode,
          player: state.activeUserId,
          date: todayStr(),
          steps: 9123,
          source: 'test_webhook'
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Webhook error');
      await pullCloudData();
      renderAll();
      showToast('Test webhook synced 9,123 steps!');
    } catch (e) {
      showToast(e.message || 'Webhook test failed');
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

  // Health file import
  root.querySelector('#health-file-input').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try { healthPreview = parseHealthFile(file.name, String(reader.result || '')); renderSettings(root); }
      catch (err) { showToast(err.message || 'Could not parse file'); }
    };
    reader.readAsText(file);
  };
  root.querySelector('#health-demo-btn').onclick = () => {
    const csv = [
      'Date,Step count,Weight (kg),Activity',
      `${addDays(todayStr(), -2)},9412,82.9,Strength A`,
      `${addDays(todayStr(), -1)},11050,82.6,Run`,
      `${todayStr()},8840,82.5,Strength B`
    ].join('\n');
    healthPreview = parseHealthFile('google-health-sample.csv', csv);
    renderSettings(root);
  };
  const applyBtn = root.querySelector('#health-apply-btn');
  if (applyBtn) applyBtn.onclick = async () => {
    const target = root.querySelector('#health-target-user').value;
    const u = state.users[target];
    const touched = [];
    Object.entries(healthPreview.byDate).forEach(([d, rec]) => {
      const log = ensureLog(target, d);
      if (rec.weight !== undefined) log.weight = rec.weight;
      if (rec.steps !== undefined) { log.stepCount = rec.steps; if (rec.steps >= (u.stepGoal || 8000)) log.habits.steps = true; }
      if (rec.workout) { log.habits.workout = true; if (!log.habits.workoutTag) log.habits.workoutTag = rec.workout; }
      touched.push(d);
    });
    healthPreview = null;
    saveLocalState();
    for (const d of touched) await pushDailyLog(target, d);
    showToast(`Imported ${touched.length} day(s) for ${u.name}`);
    renderSettings(root);
  };
  const cancelBtn = root.querySelector('#health-cancel-btn');
  if (cancelBtn) cancelBtn.onclick = () => { healthPreview = null; renderSettings(root); };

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
  if (activeTab === 'dashboard') renderDashboard(root);
  else if (activeTab === 'checkin') renderCheckin(root);
  else if (activeTab === 'plan') renderPlan(root);
  else renderSettings(root);
}

// Initial render + auto-connect if code is stored or in URL
renderAll();
const _ghResult = new URLSearchParams(window.location.search).get('google_health');
if (_ghResult === 'connected') showToast('Google Health connected & synced!');
else if (_ghResult === 'error') showToast('Google Health connection failed — try again');
if (challengeCode) {
  connectCloud(challengeCode, { createIfMissing: false });
}
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  });
}
