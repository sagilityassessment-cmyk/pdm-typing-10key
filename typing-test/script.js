import { signInAnonymously } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { addDoc, collection } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { candidateAuth, candidateDb } from './firebase-config.js';
import { downloadBrandedReport } from '../pdf-report.js';

const PASSING_WPM = 35;
const REVIEW_WPM = 20;
const MAX_TEST_DURATION_MS = 3 * 60 * 1000;
const PASSAGE_STORAGE_KEY = 'typingTestLastPassage';
const PROSE_PASSAGES = [
  "When a patient calls to schedule an appointment, the care coordinator should confirm the patient's name, date of birth, preferred clinic, and reason for the visit. Before ending the call, repeat the appointment date and time, explain any preparation instructions, and ask whether the patient needs help with transportation or language support. If the requested time is unavailable, offer another suitable opening and confirm the patient's preferred contact method. Record any special needs in the correct field, protect the patient's personal information, and close the conversation by summarizing the agreed next steps. If the patient later requests a change, confirm the new details and update the schedule promptly. Thank the caller and make sure all instructions are clear before closing. Listen for details that may affect the appointment, such as a mobility concern, preferred language, or request for an accessible room. Enter notes in the approved scheduling system and share them only with staff who need the information. If the patient is unsure about the location, provide clear directions and confirm the clinic address. Give the patient time to ask questions, then restate the date, arrival time, and preparation steps in a calm, helpful manner.",
  "A helpful contact center representative listens carefully, verifies the caller's identity, and records the concern in clear notes. If a patient asks about a prescription refill, send the request to the care team and explain the expected response time without making promises about clinical decisions. Confirm the pharmacy on file and ask whether the patient has enough medication until the care team responds. If the question requires medical advice, transfer it to qualified staff. Before ending the call, repeat the plan, provide a case reference when available, and document who will follow up. Use a calm tone, avoid unfamiliar abbreviations, and share only information needed to resolve the request. Record the outcome before moving to the next call. Confirm whether the caller would like a text or phone update, and verify that the contact information is current. If a refill request cannot be completed during the call, explain that the care team will review it and how the patient can follow up if the expected time passes. Do not interpret dosage instructions or recommend a treatment change. Keep notes factual, use the correct queue, and make sure the request reaches the staff member responsible for the next action.",
  "Accurate insurance details help prevent delays in care. Ask the patient to confirm the member ID, group number, and current mailing address, then explain that coverage depends on the plan. For questions about benefits or claim status, direct the caller to the appropriate billing specialist and document the follow-up. If a claim is still being reviewed, explain where the patient can check for updates and which documents may be needed. Never promise that a service will be covered until the insurer confirms eligibility. Thank the patient and summarize the next step before ending the call. If information is missing, explain how to provide it securely. Use plain language, confirm the caller knows whom to contact, and document the explanation. When a patient requests an estimate, explain that a billing specialist can review the plan and answer detailed questions. Gather the dates and service information needed for that review, then confirm the best way to send an update. Do not ask the caller to share sensitive information over an unsecured channel. Summarize what was submitted, note any reference number, and give the patient a clear expectation for the next contact. Accurate documentation helps the billing team respond without asking the patient to repeat the same details.",
  "After a clinic visit, a patient may call with questions about a referral. Confirm the specialist's name, phone number, and location, then check whether the referral has been approved. Protect private health information, share only verified details, and tell the patient how to contact the clinic if the specialist's office has not called. When a status is unavailable, explain that the care team will review the request and arrange a follow-up. Confirm the best callback number and a convenient time, record the details accurately, and avoid sharing information with anyone who has not been authorized by the patient. For a message, include the date, time, callback number, and reason in the secure record. Review the details before submitting the update. Tell the patient whether the referral is waiting for review, has been sent, or needs more information, using only the verified status. If a document is missing, explain which office can provide it and how to submit it safely. Avoid promising an appointment date until the specialist confirms availability. Close by repeating the contact plan, documenting the conversation, and thanking the caller for allowing the clinic to assist.",
  "During a busy call, remain calm and use clear, respectful language. Acknowledge the patient's concern, summarize the issue, and confirm the next step before transferring the call. If the caller reports an urgent symptom, follow the clinic's escalation procedure instead of offering a diagnosis. Explain who will take over the call and what information will be shared, then stay on the line until the transfer is complete when possible. For non-urgent requests, set a reasonable expectation for a response, record the caller's preferred contact method, and close by confirming that the patient understands the plan. Speak at a steady pace and give the caller time to ask questions. Record the final agreement so the next representative can assist efficiently. Before disconnecting, confirm that the caller has the correct clinic phone number and knows when to expect a response. If the call needs escalation, follow the approved procedure and share a concise summary with the next representative. Keep a professional tone if the caller is frustrated, and do not interrupt while they explain the issue. Accurate notes, clear expectations, and a courteous closing help the patient feel heard and reduce repeated calls about the same concern."
];
const displayTextEl = document.getElementById('displayText');
const typingShell = document.getElementById('typingShell');
const typingInput = document.getElementById('typingInput');
const typingOverlay = document.getElementById('typingOverlay');
const timeEl = document.getElementById('time');
const wpmEl = document.getElementById('wpm');
const accuracyEl = document.getElementById('accuracy');
const historyList = document.getElementById('historyList');
const viewHistoryBtn = document.getElementById('viewHistoryBtn');
const historyModal = document.getElementById('historyModal');
const closeHistoryBtn = document.getElementById('closeHistoryBtn');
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
let displayText = '';
let wordBounds = [];
let lastPassage = '';

function chooseNewPassage() {
  let previousPassage = lastPassage;
  if (!previousPassage) {
    try {
      previousPassage = sessionStorage.getItem(PASSAGE_STORAGE_KEY) || '';
    } catch (error) {
      console.error('Unable to read the previous typing passage:', error);
    }
  }
  const choices = PROSE_PASSAGES.filter(passage => passage !== previousPassage);
  displayText = choices[Math.floor(Math.random() * choices.length)];
  lastPassage = displayText;
  try {
    sessionStorage.setItem(PASSAGE_STORAGE_KEY, displayText);
  } catch (error) {
    console.error('Unable to save the current typing passage:', error);
  }
  displayTextEl.textContent = displayText;
  wordBounds = getWordBoundaries(displayText);
}

chooseNewPassage();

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

function getCandidateHistory() {
  const history = JSON.parse(localStorage.getItem('typingHistory') || '[]');
  const name = localStorage.getItem('fullName');
  const date = localStorage.getItem('date');
  return history.filter(item => item.name === name && item.date === date);
}

function loadHistory() {
  historyList.replaceChildren();
  getCandidateHistory().reverse().forEach(prependHistoryItem);
}

function showLatestHistoryResult() {
  const history = getCandidateHistory();
  const latest = history[history.length - 1];
  if (!latest) return;
  resultCardTitle.textContent = 'Test Finished!';
  document.getElementById('rTime').textContent = latest.time;
  document.getElementById('rWpm').textContent = String(latest.wpm);
  document.getElementById('rAcc').textContent = `${latest.accuracy}%`;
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
  chooseNewPassage();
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
      assessmentTitle: 'WPM Typing Test',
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
        title: 'WPM Typing Test',
        blocks: [
          { label: 'Passage', text: displayText },
          { label: 'Candidate typed', text: typedText || '(No text entered)' }
        ]
      }],
      passed: score >= PASSING_WPM,
      fileName: `WPM-Typing-Result-${name}-${date}`
    });
  } catch (error) {
    console.error('Unable to generate prose typing PDF:', error);
    resultSaveMessage.textContent = error.message || 'Unable to create the PDF. Try again or check the browser download settings.';
    resultSaveMessage.hidden = false;
  }
}

retakeBtn.addEventListener('click', resetTest);
viewHistoryBtn.addEventListener('click', () => {
  showLatestHistoryResult();
  historyModal.showModal();
  closeHistoryBtn.focus();
});
closeHistoryBtn.addEventListener('click', () => historyModal.close());
historyModal.addEventListener('close', () => viewHistoryBtn.focus());
historyModal.addEventListener('click', event => {
  if (event.target === historyModal) historyModal.close();
});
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
