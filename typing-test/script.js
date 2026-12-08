import { signInAnonymously } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { addDoc, collection } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { candidateAuth, candidateDb } from './firebase-config.js';
import { downloadBrandedReport } from '../pdf-report.js';

const PASSING_WPM = 35;
const REVIEW_WPM = 20;
const MAX_TEST_DURATION_MS = 3 * 60 * 1000;
const displayTextEl = document.getElementById('displayText');
const displayText = displayTextEl.textContent.trim();
const typingShell = document.getElementById('typingShell');
const typingInput = document.getElementById('typingInput');
const typingOverlay = document.getElementById('typingOverlay');
const timeEl = document.getElementById('time');
const wpmEl = document.getElementById('wpm');
const accuracyEl = document.getElementById('accuracy');
const historyList = document.getElementById('historyList');
const resultModal = document.getElementById('resultModal');
const resultCard = document.getElementById('resultCard');
const resultCardTitle = document.getElementById('resultCardTitle');
const finalResultTitle = document.getElementById('finalResultTitle');
const finalScore = document.getElementById('finalScore');
const finalScoreCircle = document.getElementById('finalScoreCircle');
const resultSaveMessage = document.getElementById('resultSaveMessage');
const resultActionBtn = document.getElementById('resultActionBtn');
const resultThreshold = document.getElementById('resultThreshold');
const retakeBtn = document.getElementById('retakeBtn');
let startTime = 0;
let timer = null;
let completed = false;
let typedText = '';
let candidateAuthPromise;
const wordBounds = getWordBoundaries(displayText);

for (const eventName of ['paste', 'copy', 'cut', 'drop']) {
  typingInput.addEventListener(eventName, event => event.preventDefault());
}

typingShell.addEventListener('click', () => {
  if (!completed) typingInput.focus();
});

document.addEventListener('keydown', event => {
  if (completed || event.ctrlKey || event.altKey || event.metaKey) return;
  const active = document.activeElement;
  if (active === typingInput || active instanceof HTMLButtonElement || active instanceof HTMLInputElement) return;
  typingInput.focus();
});

function getElapsedMs() {
  return startTime ? Math.min(Date.now() - startTime, MAX_TEST_DURATION_MS) : 0;
}

function formatDuration(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
}

function updateTimeAndStats() {
  const elapsed = getElapsedMs();
  timeEl.textContent = formatDuration(elapsed);
  calculateStats();
  if (elapsed >= MAX_TEST_DURATION_MS) finishTest();
}

function calculateStats() {
  const correct = countCorrectCharacters();
  const accuracy = typedText.length ? Math.round((correct / typedText.length) * 100) : 0;
  accuracyEl.textContent = `${accuracy}%`;
  if (!startTime) {
    wpmEl.textContent = '0';
    return;
  }
  const elapsedMs = getElapsedMs();
  if (elapsedMs < 1000) {
    wpmEl.textContent = '0';
    return;
  }
  const words = typedText.trim().split(/\s+/).filter(Boolean).length;
  const minutes = elapsedMs / 60000;
  wpmEl.textContent = String(minutes > 0 ? Math.min(1000, Math.round(words / minutes)) : 0);
}

function countCorrectCharacters() {
  let correct = 0;
  const length = Math.min(typedText.length, displayText.length);
  for (let index = 0; index < length; index += 1) {
    if (typedText[index] === displayText[index]) correct += 1;
  }
  return correct;
}

function keepCursorAtEnd() {
  if (typingInput.selectionStart !== typingInput.value.length || typingInput.selectionEnd !== typingInput.value.length) {
    typingInput.setSelectionRange(typingInput.value.length, typingInput.value.length);
  }
  requestAnimationFrame(() => {
    typingInput.scrollTop = typingInput.scrollHeight;
    typingOverlay.scrollTop = typingInput.scrollTop;
    typingOverlay.scrollLeft = typingInput.scrollLeft;
  });
}

typingInput.addEventListener('mousedown', () => {
  if (typingInput.selectionStart < typingInput.value.length || typingInput.selectionEnd < typingInput.value.length) {
    typingInput.setSelectionRange(typingInput.value.length, typingInput.value.length);
  }
});
typingInput.addEventListener('select', keepCursorAtEnd);
typingInput.addEventListener('click', keepCursorAtEnd);
typingInput.addEventListener('scroll', () => {
  typingOverlay.scrollTop = typingInput.scrollTop;
  typingOverlay.scrollLeft = typingInput.scrollLeft;
});

typingInput.addEventListener('input', () => {
  if (completed) return;
  if (!startTime) {
    startTime = Date.now();
    timer = setInterval(updateTimeAndStats, 1000);
  }
  const caret = typingInput.selectionStart;
  if (caret !== typingInput.value.length) {
    typingInput.value = typingInput.value.slice(0, caret);
    typingInput.setSelectionRange(typingInput.value.length, typingInput.value.length);
  }
  typedText = typingInput.value;
  renderOverlay();
  renderDisplayFollowingCaret();
  calculateStats();
  keepCursorAtEnd();
  if (typedText.length >= displayText.length) finishTest();
});

function renderOverlay() {
  let html = '';
  let caretAdded = false;
  const renderCharacter = index => {
    const character = index < typedText.length ? typedText[index] : displayText[index];
    const className = index >= typedText.length
      ? 'untyped'
      : character === displayText[index] ? 'correct' : 'incorrect';
    return `<span class="${className}">${escapeHtml(character)}</span>`;
  };
  for (const { start, end, nextStart } of wordBounds) {
    html += '<span class="typing-word">';
    for (let index = start; index < end; index += 1) {
      if (index === typedText.length) {
        html += '<span class="typing-caret" aria-hidden="true"></span>';
        caretAdded = true;
      }
      html += renderCharacter(index);
    }
    html += '</span>';
    for (let index = end; index < nextStart; index += 1) {
      if (index === typedText.length) {
        html += '<span class="typing-caret" aria-hidden="true"></span>';
        caretAdded = true;
      }
      html += renderCharacter(index);
    }
  }
  if (!caretAdded && typedText.length >= displayText.length) html += '<span class="typing-caret" aria-hidden="true"></span>';
  typingOverlay.innerHTML = html;
}

function renderDisplayFollowingCaret() {
  const position = typedText.length;
  if (position >= displayText.length) {
    displayTextEl.textContent = displayText;
    return;
  }
  let currentWord = 0;
  for (let index = 0; index < wordBounds.length; index += 1) {
    const { start, end } = wordBounds[index];
    if (position < end || (position >= start && position < end)) {
      currentWord = index;
      break;
    }
    if (index === wordBounds.length - 1) currentWord = index;
  }
  displayTextEl.innerHTML = wordBounds.map((word, index) => {
    const text = `${escapeHtml(displayText.slice(word.start, word.end))}${escapeHtml(displayText.slice(word.end, word.nextStart))}`;
    return index === currentWord ? `<span class="current">${text}</span>` : text;
  }).join('');
}

function getOutcome(score) {
  if (score >= PASSING_WPM) return { value: 'passed', label: 'Passed' };
  if (score >= REVIEW_WPM) return { value: 'review', label: 'For checking' };
  return { value: 'failed', label: 'Retake required' };
}

function showFinalResult() {
  const wpm = Number(wpmEl.textContent);
  const outcome = getOutcome(wpm);
  resultModal.classList.toggle('is-passed', outcome.value === 'passed');
  resultModal.classList.toggle('is-review', outcome.value === 'review');
  resultModal.classList.toggle('is-failed', outcome.value === 'failed');
  resultCard.classList.toggle('is-review', outcome.value === 'review');
  resultCardTitle.textContent = outcome.label;
  finalResultTitle.textContent = outcome.label;
  finalScore.textContent = String(wpm);
  resultThreshold.textContent = `Passing requirement: ${PASSING_WPM} WPM`;
  resultActionBtn.textContent = outcome.value === 'failed' ? 'Retake' : 'Back';
  resultSaveMessage.textContent = '';
  resultSaveMessage.hidden = true;
  resultModal.hidden = false;
  document.body.classList.add('result-modal-open');
  const availableWidth = finalScoreCircle.clientWidth - 32;
  finalScore.style.fontSize = `${Math.min(102, availableWidth / (finalScore.textContent.length * 0.62))}px`;
  resultModal.focus();
}

function saveHistory(item) {
  const history = JSON.parse(localStorage.getItem('typingHistory') || '[]');
  history.push(item);
  localStorage.setItem('typingHistory', JSON.stringify(history));
}

function formatHistoryDate(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[2]}/${match[3]}/${match[1]}` : value || '—';
}

function prependHistoryItem(item) {
  const row = document.createElement('tr');
  ['', item.name, item.location || '—', item.seatNumber || '—', formatHistoryDate(item.date), item.time, item.wpm, `${item.accuracy}%`]
    .forEach(value => {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.appendChild(cell);
    });
  historyList.insertBefore(row, historyList.firstChild);
  [...historyList.rows].forEach((historyRow, index) => {
    historyRow.cells[0].textContent = String(index + 1);
  });
}

function loadHistory() {
  historyList.replaceChildren();
  const history = JSON.parse(localStorage.getItem('typingHistory') || '[]');
  const name = localStorage.getItem('fullName');
  const date = localStorage.getItem('date');
  history.filter(item => item.name === name && item.date === date).reverse().forEach(prependHistoryItem);
}

async function saveSharedResult(item) {
  if (!candidateAuthPromise) {
    candidateAuthPromise = candidateAuth.authStateReady().then(() => (
      candidateAuth.currentUser || signInAnonymously(candidateAuth).then(credential => credential.user)
    ));
  }
  await candidateAuthPromise;
  await addDoc(collection(candidateDb, 'typingResults'), {
    name: item.name,
    email: item.email,
    location: item.location,
    seatNumber: item.seatNumber,
    date: item.date,
    finishedAt: item.finishedAt,
    finishedTime: item.time,
    time: item.time,
    score: item.wpm,
    accuracy: item.accuracy,
    prosePrompt: item.prompt,
    proseResponse: item.response,
    durationMs: item.durationMs,
    completedAt: Date.now()
  });
}

function finishTest() {
  if (completed) return;
  completed = true;
  clearInterval(timer);
  typingInput.readOnly = true;
  typingShell.classList.add('locked');
  const durationMs = getElapsedMs();
  const item = {
    name: localStorage.getItem('fullName') || '',
    email: localStorage.getItem('email') || '',
    location: localStorage.getItem('location') || '',
    seatNumber: String(localStorage.getItem('seatNumber') || ''),
    date: localStorage.getItem('date') || '',
    finishedAt: Date.now(),
    time: formatDuration(durationMs),
    wpm: Number(wpmEl.textContent) || 0,
    accuracy: Number.parseInt(accuracyEl.textContent, 10) || 0,
    prompt: displayText,
    response: typedText,
    durationMs
  };
  document.getElementById('rTime').textContent = item.time;
  document.getElementById('rWpm').textContent = String(item.wpm);
  document.getElementById('rAcc').textContent = `${item.accuracy}%`;
  document.getElementById('downloadBtn').classList.remove('hidden');
  showFinalResult();
  try {
    saveHistory(item);
    prependHistoryItem(item);
  } catch (error) {
    console.error('Unable to save typing history on this device:', error);
    resultSaveMessage.textContent = 'Your score is shown, but could not be saved to this device.';
    resultSaveMessage.hidden = false;
  }
  saveSharedResult(item).catch(error => {
    console.error('Unable to sync prose typing result:', error);
    resultSaveMessage.textContent = 'Your score is shown, but could not sync. Check your connection and try again.';
    resultSaveMessage.hidden = false;
  });
}

function resetTest() {
  clearInterval(timer);
  timer = null;
  startTime = 0;
  completed = false;
  typedText = '';
  typingInput.value = '';
  typingInput.readOnly = false;
  typingShell.classList.remove('locked');
  displayTextEl.textContent = displayText;
  renderOverlay();
  timeEl.textContent = '0s';
  wpmEl.textContent = '0';
  accuracyEl.textContent = '0%';
  document.getElementById('rTime').textContent = '0s';
  document.getElementById('rWpm').textContent = '0';
  document.getElementById('rAcc').textContent = '0%';
  document.getElementById('downloadBtn').classList.add('hidden');
  resultModal.hidden = true;
  resultModal.classList.remove('is-passed', 'is-review', 'is-failed');
  resultCard.classList.remove('is-review');
  resultCardTitle.textContent = 'Test Finished!';
  resultSaveMessage.hidden = true;
  finalScore.style.fontSize = '';
  resultThreshold.textContent = `Passing requirement: ${PASSING_WPM} WPM`;
  document.body.classList.remove('result-modal-open');
  typingInput.focus();
}

async function downloadResult() {
  const score = Number(wpmEl.textContent) || 0;
  const name = localStorage.getItem('fullName') || 'candidate';
  const date = localStorage.getItem('date') || 'result';
  try {
    await downloadBrandedReport({
      assessmentTitle: 'Prose Typing Test',
      candidate: {
        name,
        email: localStorage.getItem('email'),
        location: localStorage.getItem('location'),
        seatNumber: localStorage.getItem('seatNumber'),
        date,
        duration: document.getElementById('rTime').textContent
      },
      metrics: [
        { label: 'Typing speed', value: `${score} WPM`, note: `Passing requirement: ${PASSING_WPM} WPM` },
        { label: 'Accuracy', value: accuracyEl.textContent, note: 'Correct character accuracy' },
        { label: 'Outcome', value: getOutcome(score).label, kind: 'outcome', status: getOutcome(score).value }
      ],
      sections: [{
        title: 'Prose Typing',
        blocks: [
          { label: 'Passage', text: displayText },
          { label: 'Candidate typed', text: typedText || '(No text entered)' }
        ]
      }],
      passed: score >= PASSING_WPM,
      fileName: `Prose-Typing-Result-${name}-${date}`
    });
  } catch (error) {
    console.error('Unable to generate prose typing PDF:', error);
    resultSaveMessage.textContent = error.message || 'Unable to create the PDF. Try again or check the browser download settings.';
    resultSaveMessage.hidden = false;
  }
}

retakeBtn.addEventListener('click', resetTest);
resultActionBtn.addEventListener('click', () => {
  if (!resultModal.classList.contains('is-failed')) {
    resultModal.hidden = true;
    document.body.classList.remove('result-modal-open');
    retakeBtn.focus();
    return;
  }
  resetTest();
});
document.getElementById('newApplicantBtn').addEventListener('click', () => {
  for (const key of ['fullName', 'email', 'location', 'seatNumber', 'date']) localStorage.removeItem(key);
  window.location.assign('login.html');
});
document.getElementById('downloadBtn').addEventListener('click', downloadResult);

function getWordBoundaries(text) {
  const bounds = [];
  let index = 0;
  while (index < text.length) {
    while (index < text.length && /\s/.test(text[index])) index += 1;
    const start = index;
    while (index < text.length && !/\s/.test(text[index])) index += 1;
    const end = index;
    let nextStart = index;
    while (nextStart < text.length && /\s/.test(text[nextStart])) nextStart += 1;
    if (start < end) bounds.push({ start, end, nextStart });
  }
  return bounds;
}

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

renderOverlay();
loadHistory();
typingInput.focus();
