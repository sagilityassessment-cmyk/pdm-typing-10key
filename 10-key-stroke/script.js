import { signInAnonymously } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { addDoc, collection } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { candidateAuth, candidateDb } from './firebase-config.js';
import { downloadBrandedReport } from '../pdf-report.js';

const PASSING_SPM = 135;
const MAX_DURATION_MS = 3 * 60 * 1000;
const PROMPT_STORAGE_KEY = 'tenKeyLastPrompt';
const displayTextEl = document.getElementById('displayText');
const typingShell = document.getElementById('typingShell');
const typingOverlay = document.getElementById('typingOverlay');
const input = document.getElementById('digitInput');
const timeEl = document.getElementById('time');
const spmEl = document.getElementById('spm');
const accuracyEl = document.getElementById('accuracy');
const historyRows = document.getElementById('historyRows');
const viewHistoryButton = document.getElementById('viewHistoryButton');
const historyModal = document.getElementById('historyModal');
const closeHistoryButton = document.getElementById('closeHistoryButton');
const resultTitle = document.getElementById('resultTitle');
const resultTime = document.getElementById('resultTime');
const resultSpm = document.getElementById('resultSpm');
const resultAccuracy = document.getElementById('resultAccuracy');
const resultModal = document.getElementById('resultModal');
const saveMessage = document.getElementById('saveMessage');
let targetDigits = '';
let prompt = '';
let wordBounds = [];
let lastTargetDigits = '';
let startTime = 0;
let timer = null;
let completed = false;
let typedText = '';
let candidateAuthPromise;
let latestResult = null;

function generateTargetDigits() {
  return Array.from({ length: 160 }, () => {
    const firstDigit = String(Math.floor(Math.random() * 9) + 1);
    const remainingDigits = Array.from({ length: 4 }, () => String(Math.floor(Math.random() * 10))).join('');
    return firstDigit + remainingDigits;
  }).join('');
}

function chooseNewSequence() {
  let previousDigits = lastTargetDigits;
  if (!previousDigits) {
    try {
      previousDigits = sessionStorage.getItem(PROMPT_STORAGE_KEY) || '';
    } catch (error) {
      console.error('Unable to read the previous 10-key sequence:', error);
    }
  }
  targetDigits = generateTargetDigits();
  while (targetDigits === previousDigits) targetDigits = generateTargetDigits();
  lastTargetDigits = targetDigits;
  prompt = formatDigitGroups(targetDigits);
  try {
    sessionStorage.setItem(PROMPT_STORAGE_KEY, targetDigits);
  } catch (error) {
    console.error('Unable to save the current 10-key sequence:', error);
  }
  displayTextEl.textContent = prompt;
  wordBounds = getWordBoundaries(prompt);
}

chooseNewSequence();

for (const eventName of ['paste', 'copy', 'cut', 'drop']) {
  input.addEventListener(eventName, event => event.preventDefault());
}
input.addEventListener('beforeinput', event => {
  if (event.inputType === 'insertFromPaste' || event.inputType === 'insertFromDrop') event.preventDefault();
});
typingShell.addEventListener('click', () => {
  if (!completed) input.focus();
});
document.addEventListener('keydown', event => {
  if (completed || event.ctrlKey || event.altKey || event.metaKey) return;
  const active = document.activeElement;
  if (active === input || active instanceof HTMLButtonElement || active instanceof HTMLInputElement) return;
  input.focus();
});

function formatDigitGroups(value) {
  return String(value || '').replace(/\D/g, '').replace(/(\d{5})(?=\d)/g, '$1 ');
}

function typedDigits() {
  return input.value.replace(/\D/g, '').slice(0, targetDigits.length);
}

function getElapsedMs() {
  return startTime ? Math.min(Date.now() - startTime, MAX_DURATION_MS) : 0;
}

function formatDuration(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
}

function getCorrectCount(value) {
  let correct = 0;
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] === targetDigits[index]) correct += 1;
  }
  return correct;
}

function calculateStats() {
  const value = typedDigits();
  const correct = getCorrectCount(value);
  const elapsed = getElapsedMs();
  const minutes = elapsed / 60000;
  const spm = elapsed >= 1000 && minutes > 0 ? Math.min(1000, Math.round(correct / minutes)) : 0;
  const accuracy = value.length ? Math.round((correct / value.length) * 100) : 0;
  timeEl.textContent = formatDuration(elapsed);
  spmEl.textContent = String(spm);
  accuracyEl.textContent = `${accuracy}%`;
}

function updateTimer() {
  calculateStats();
  if (getElapsedMs() >= MAX_DURATION_MS) finishTest();
}

function renderOverlay() {
  let html = '';
  let caretAdded = false;
  const caret = '<span class="typing-caret" aria-hidden="true"></span>';
  for (const { start, end, nextStart } of wordBounds) {
    html += '<span class="typing-word">';
    for (let index = start; index < end; index += 1) {
      if (index === typedText.length) {
        html += caret;
        caretAdded = true;
      }
      const character = index < typedText.length ? typedText[index] : prompt[index];
      const className = index >= typedText.length
        ? 'untyped'
        : character === prompt[index] ? 'correct' : 'incorrect';
      html += `<span class="${className}">${escapeHtml(character)}</span>`;
    }
    html += '</span>';
    for (let index = end; index < nextStart; index += 1) {
      if (index === typedText.length) {
        html += caret;
        caretAdded = true;
      }
      const character = index < typedText.length ? typedText[index] : prompt[index];
      const className = index >= typedText.length
        ? 'untyped'
        : character === prompt[index] ? 'correct' : 'incorrect';
      html += `<span class="${className}">${escapeHtml(character)}</span>`;
    }
  }
  if (!caretAdded && typedText.length >= prompt.length) html += caret;
  typingOverlay.innerHTML = html;
}

function scrollToInput() {
  requestAnimationFrame(() => {
    input.scrollTop = input.scrollHeight;
    typingOverlay.scrollTop = input.scrollTop;
    typingOverlay.scrollLeft = input.scrollLeft;
  });
}

function keepCursorAtEnd() {
  if (input.selectionStart !== input.value.length || input.selectionEnd !== input.value.length) {
    input.setSelectionRange(input.value.length, input.value.length);
  }
  scrollToInput();
}

input.addEventListener('mousedown', () => {
  if (input.selectionStart < input.value.length || input.selectionEnd < input.value.length) {
    input.setSelectionRange(input.value.length, input.value.length);
  }
  scrollToInput();
});
input.addEventListener('select', keepCursorAtEnd);
input.addEventListener('click', keepCursorAtEnd);
input.addEventListener('scroll', () => {
  typingOverlay.scrollTop = input.scrollTop;
  typingOverlay.scrollLeft = input.scrollLeft;
});

input.addEventListener('input', () => {
  if (completed) return;
  const value = typedDigits();
  input.value = formatDigitGroups(value);
  input.setSelectionRange(input.value.length, input.value.length);
  typedText = input.value;
  if (!startTime && value.length) {
    startTime = Date.now();
    timer = setInterval(updateTimer, 250);
  }
  renderOverlay();
  calculateStats();
  keepCursorAtEnd();
  if (value.length >= targetDigits.length) finishTest();
});

function formatDate(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[2]}/${match[3]}/${match[1]}` : value || '-';
}

function getCandidateHistory() {
  const name = localStorage.getItem('tenKeyFullName');
  const date = localStorage.getItem('tenKeyDate');
  return JSON.parse(localStorage.getItem('tenKeyHistory') || '[]')
    .filter(result => result.name === name && result.date === date);
}

function renderHistory() {
  const results = getCandidateHistory().reverse();
  historyRows.replaceChildren();
  results.forEach((result, index) => {
    const row = historyRows.insertRow();
    [
      String(index + 1),
      result.name || '-',
      result.location || '-',
      result.seatNumber || '-',
      formatDate(result.date),
      result.time || '-',
      String(result.spm),
      `${result.accuracy}%`
    ].forEach(value => {
      const cell = row.insertCell();
      cell.textContent = value;
    });
  });
}

function showLatestHistoryResult() {
  const results = getCandidateHistory();
  const latest = results[results.length - 1];
  if (!latest) return;
  resultTitle.textContent = latest.spm >= PASSING_SPM ? 'You passed!' : 'Retake required';
  resultTime.textContent = latest.time || '—';
  resultSpm.textContent = String(latest.spm);
  resultAccuracy.textContent = `${latest.accuracy}%`;
}

function saveLocalResult(result) {
  const results = JSON.parse(localStorage.getItem('tenKeyHistory') || '[]');
  results.push(result);
  localStorage.setItem('tenKeyHistory', JSON.stringify(results));
}

async function saveSharedResult(result) {
  if (!candidateAuthPromise) {
    candidateAuthPromise = candidateAuth.authStateReady().then(() => (
      candidateAuth.currentUser || signInAnonymously(candidateAuth).then(credential => credential.user)
    ));
  }
  await candidateAuthPromise;
  await addDoc(collection(candidateDb, 'tenKeyResults'), {
    name: result.name,
    email: result.email,
    location: result.location,
    seatNumber: result.seatNumber,
    date: result.date,
    finishedAt: result.finishedAt,
    finishedTime: result.time,
    time: result.time,
    spm: result.spm,
    accuracy: result.accuracy,
    numericPrompt: result.prompt,
    numericResponse: result.response,
    durationMs: result.durationMs,
    completedAt: Date.now()
  });
}

function showResult(result) {
  const passed = result.spm >= PASSING_SPM;
  const title = passed ? 'You passed!' : 'Retake required';
  document.getElementById('resultTitle').textContent = title;
  document.getElementById('resultSpm').textContent = String(result.spm);
  document.getElementById('resultAccuracy').textContent = `${result.accuracy}%`;
  document.getElementById('resultTime').textContent = result.time;
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalSpm').textContent = String(result.spm);
  document.getElementById('modalAccuracy').textContent = `Accuracy: ${result.accuracy}%`;
  document.getElementById('resultActionButton').textContent = passed ? 'Back' : 'Retake Test';
  resultModal.classList.toggle('is-passed', passed);
  resultModal.classList.toggle('is-failed', !passed);
  resultModal.hidden = false;
  document.body.classList.add('result-modal-open');
  resultModal.focus();
}

function finishTest() {
  if (completed) return;
  completed = true;
  clearInterval(timer);
  input.readOnly = true;
  typingShell.classList.add('locked');
  const response = typedDigits();
  const durationMs = getElapsedMs();
  const minutes = durationMs / 60000;
  const result = {
    name: localStorage.getItem('tenKeyFullName') || '',
    email: localStorage.getItem('tenKeyEmail') || '',
    location: localStorage.getItem('tenKeyLocation') || '',
    seatNumber: localStorage.getItem('tenKeySeatNumber') || '',
    date: localStorage.getItem('tenKeyDate') || '',
    finishedAt: Date.now(),
    time: formatDuration(durationMs),
    spm: durationMs >= 1000 && minutes > 0
      ? Math.min(1000, Math.round(getCorrectCount(response) / minutes))
      : 0,
    accuracy: response.length ? Math.round((getCorrectCount(response) / response.length) * 100) : 0,
    prompt,
    response,
    durationMs
  };
  latestResult = result;
  saveMessage.hidden = true;
  try {
    saveLocalResult(result);
    renderHistory();
  } catch (error) {
    console.error('Unable to save 10-key result on this device:', error);
    saveMessage.textContent = 'The score is shown, but could not be saved on this device.';
    saveMessage.hidden = false;
  }
  saveSharedResult(result).catch(error => {
    console.error('Unable to sync 10-key result:', error);
    saveMessage.textContent = 'The score is shown, but could not sync. Check the connection and try again.';
    saveMessage.hidden = false;
  });
  document.getElementById('downloadButton').classList.remove('hidden');
  showResult(result);
}

function resetTest() {
  clearInterval(timer);
  timer = null;
  startTime = 0;
  completed = false;
  latestResult = null;
  typedText = '';
  input.readOnly = false;
  input.value = '';
  typingShell.classList.remove('locked');
  chooseNewSequence();
  renderOverlay();
  calculateStats();
  document.getElementById('resultTitle').textContent = 'Test Finished!';
  document.getElementById('resultSpm').textContent = '0';
  document.getElementById('resultAccuracy').textContent = '0%';
  document.getElementById('resultTime').textContent = '0s';
  document.getElementById('downloadButton').classList.add('hidden');
  saveMessage.hidden = true;
  resultModal.hidden = true;
  resultModal.classList.remove('is-passed', 'is-failed');
  document.body.classList.remove('result-modal-open');
  input.focus();
}

async function downloadPdf() {
  if (!latestResult) return;
  const passed = latestResult.spm >= PASSING_SPM;
  await downloadBrandedReport({
    assessmentTitle: '10-Key SPM Typing Test',
    candidate: {
      name: latestResult.name,
      email: latestResult.email,
      location: latestResult.location,
      seatNumber: latestResult.seatNumber,
      date: latestResult.date,
      duration: latestResult.time
    },
    metrics: [
      { label: 'Keystroke speed', value: `${latestResult.spm} SPM`, note: `Passing requirement: ${PASSING_SPM} SPM` },
      { label: 'Accuracy', value: `${latestResult.accuracy}%`, note: 'Correct digit accuracy' },
      { label: 'Outcome', value: passed ? 'Passed' : 'Retake required', kind: 'outcome' }
    ],
    sections: [{
      title: '10-Key Number Entry',
      blocks: [
        { label: 'Number sequence', text: latestResult.prompt },
        { label: 'Candidate entered', text: formatDigitGroups(latestResult.response) || '(No digits entered)' }
      ]
    }],
    passed,
    fileName: `10-Key-Result-${latestResult.name || 'candidate'}-${latestResult.date || 'result'}`
  });
}

document.getElementById('retakeButton').addEventListener('click', resetTest);
viewHistoryButton.addEventListener('click', () => {
  showLatestHistoryResult();
  historyModal.showModal();
  closeHistoryButton.focus();
});
closeHistoryButton.addEventListener('click', () => historyModal.close());
historyModal.addEventListener('close', () => viewHistoryButton.focus());
historyModal.addEventListener('click', event => {
  if (event.target === historyModal) historyModal.close();
});
document.getElementById('newApplicantButton').addEventListener('click', () => {
  for (const key of ['tenKeyFullName', 'tenKeyEmail', 'tenKeyLocation', 'tenKeySeatNumber', 'tenKeyDate']) localStorage.removeItem(key);
  window.location.assign('login.html');
});
document.getElementById('resultActionButton').addEventListener('click', () => {
  const passed = resultModal.classList.contains('is-passed');
  if (passed) {
    resultModal.hidden = true;
    document.body.classList.remove('result-modal-open');
    input.focus();
  } else {
    resetTest();
  }
});
document.getElementById('downloadButton').addEventListener('click', async () => {
  try {
    await downloadPdf();
  } catch (error) {
    console.error('Unable to generate 10-key result PDF:', error);
    saveMessage.textContent = error.message || 'Unable to create the PDF. Try again or check the browser download settings.';
    saveMessage.hidden = false;
  }
});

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
renderHistory();
input.focus();
