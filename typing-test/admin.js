import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { collection, doc, onSnapshot, writeBatch } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { adminAuth, adminDb } from './firebase-config.js';
import { downloadBrandedReport } from '../pdf-report.js';

const PASSING_WPM = 35;
const REVIEW_WPM = 20;
const page = document.body.dataset.page;

function showMessage(element, text, success = false) {
  element.textContent = text;
  element.classList.toggle('success', success);
  element.hidden = false;
}

function getSignInError(error) {
  if (['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password'].includes(error.code)) {
    return 'Email or password is incorrect.';
  }
  if (error.code === 'auth/too-many-requests') return 'Too many sign-in attempts. Try again later.';
  if (error.code === 'auth/unauthorized-domain') return 'This site is not authorized in Firebase Authentication settings.';
  if (error.code === 'auth/network-request-failed') return 'Unable to reach Firebase. Check your internet connection and try again.';
  return 'Unable to sign in. Check your connection and try again.';
}

if (page !== 'typing-dashboard') {
  const form = document.getElementById('adminLoginForm');
  const email = document.getElementById('adminEmailInput');
  const password = document.getElementById('adminPasswordInput');
  const button = document.getElementById('adminLoginButton');
  const message = document.getElementById('adminLoginMessage');

  form.addEventListener('submit', async event => {
    event.preventDefault();
    button.disabled = true;
    message.hidden = true;
    try {
      await signInWithEmailAndPassword(adminAuth, email.value.trim(), password.value);
      window.location.replace('dashboard.html');
    } catch (error) {
      console.error('Prose typing administrator sign-in failed:', error);
      showMessage(message, getSignInError(error));
      button.disabled = false;
    }
  });

  document.getElementById('resetAdminPassword').addEventListener('click', async () => {
    if (!email.value.trim()) {
      showMessage(message, 'Enter your email address first, then choose password reset.');
      email.focus();
      return;
    }
    try {
      await sendPasswordResetEmail(adminAuth, email.value.trim());
      showMessage(message, 'Password reset email sent. Check your inbox.', true);
    } catch (error) {
      console.error('Prose typing password reset failed:', error);
      showMessage(message, 'Unable to send a password reset email. Check the email address and try again.');
    }
  });

  onAuthStateChanged(adminAuth, user => {
    if (user && !user.isAnonymous) window.location.replace('dashboard.html');
  }, error => {
    console.error('Unable to verify prose typing administrator sign-in:', error);
    showMessage(message, 'Unable to verify your sign-in. Refresh the page and try again.');
  });
} else {
  const dashboard = document.getElementById('typingDashboard');
  const loading = document.getElementById('dashboardLoading');
  const message = document.getElementById('dashboardMessage');
  const resultsBody = document.getElementById('typingResultsBody');
  const search = document.getElementById('typingSearch');
  const resultFilter = document.getElementById('typingResultFilter');
  const dateFilter = document.getElementById('typingDateFilter');
  const locationFilter = document.getElementById('typingLocationFilter');
  const selectAllButton = document.getElementById('selectAllResults');
  const deleteButton = document.getElementById('deleteSelectedResults');
  const modal = document.getElementById('typingResultModal');
  const closeButton = document.getElementById('closeTypingResult');
  const downloadButton = document.getElementById('downloadTypingResult');
  let allResults = [];
  const selectedResults = new Set();
  let visibleResults = [];
  let visibleCheckboxes = [];
  let deletingResults = false;
  let activeResult = null;
  let modalOpener = null;

  function getOutcome(score) {
    if (score >= PASSING_WPM) return { value: 'passed', label: 'Passed' };
    if (score >= REVIEW_WPM) return { value: 'review', label: 'For checking' };
    return { value: 'failed', label: 'Retake required' };
  }

  function formatDate(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[2]}/${match[3]}/${match[1]}` : value || '—';
  }

  function formatDuration(milliseconds) {
    if (!Number.isFinite(milliseconds)) return '—';
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    return minutes ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
  }

  function openResult(result, opener) {
    activeResult = result;
    modalOpener = opener;
    document.getElementById('detailCandidate').textContent = result.name || '—';
    document.getElementById('detailEmail').textContent = result.email || '—';
    document.getElementById('detailLocation').textContent = result.location || '—';
    document.getElementById('detailSeat').textContent = result.seatNumber || '—';
    document.getElementById('detailDate').textContent = formatDate(result.date);
    document.getElementById('detailDuration').textContent = formatDuration(result.durationMs);
    document.getElementById('detailWpm').textContent = String(result.score);
    document.getElementById('detailAccuracy').textContent = `${result.accuracy}%`;
    document.getElementById('detailOutcome').textContent = getOutcome(result.score).label;
    document.getElementById('transcriptUnavailable').hidden = result.hasTranscript;
    document.getElementById('detailProsePrompt').textContent = result.prosePrompt || 'Not recorded';
    document.getElementById('detailProseResponse').textContent = result.proseResponse
      || (result.hasTranscript ? '(No text entered)' : 'Not available');
    modal.hidden = false;
    document.body.classList.add('typing-result-open');
    closeButton.focus();
  }

  function closeResult() {
    modal.hidden = true;
    document.body.classList.remove('typing-result-open');
    activeResult = null;
    if (modalOpener) modalOpener.focus();
    modalOpener = null;
  }

  async function downloadPdf(result) {
    const outcome = getOutcome(result.score);
    await downloadBrandedReport({
      assessmentTitle: 'Prose Typing Test',
      candidate: {
        name: result.name,
        email: result.email,
        location: result.location,
        seatNumber: result.seatNumber,
        date: result.date,
        duration: formatDuration(result.durationMs)
      },
      metrics: [
        { label: 'Typing speed', value: `${result.score} WPM`, note: `Passing requirement: ${PASSING_WPM} WPM` },
        { label: 'Accuracy', value: `${result.accuracy}%`, note: 'Correct character accuracy' },
        { label: 'Outcome', value: outcome.label, kind: 'outcome', status: outcome.value }
      ],
      sections: [{
        title: 'Prose Typing',
        blocks: [
          { label: 'Passage', text: result.prosePrompt || 'Not recorded' },
          {
            label: 'Candidate typed',
            text: result.proseResponse || (result.hasTranscript ? '(No text entered)' : 'Not available for this older attempt.')
          }
        ]
      }],
      passed: outcome.value === 'passed',
      fileName: `Prose-Typing-Result-${result.name || 'candidate'}-${result.date || 'result'}`
    });
  }

  function updateSummary() {
    document.getElementById('typingTotal').textContent = String(allResults.length);
    document.getElementById('typingPassed').textContent = String(allResults.filter(item => getOutcome(item.score).value === 'passed').length);
    document.getElementById('typingReview').textContent = String(allResults.filter(item => getOutcome(item.score).value === 'review').length);
  }

  function updateLocationOptions() {
    const selected = locationFilter.value;
    const locations = [...new Set(allResults.map(item => item.location).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right));
    locationFilter.replaceChildren(new Option('All locations', ''));
    locations.forEach(location => locationFilter.add(new Option(location, location)));
    if (locations.includes(selected)) locationFilter.value = selected;
  }

  function renderResults() {
    const query = search.value.trim().toLocaleLowerCase();
    const selectedOutcome = resultFilter.value;
    const selectedDate = dateFilter.value;
    const selectedLocation = locationFilter.value;
    const filtered = allResults.filter(item => {
      const outcome = getOutcome(item.score).value;
      const searchable = `${item.name} ${item.email} ${item.seatNumber}`.toLocaleLowerCase();
      return (!query || searchable.includes(query))
        && (!selectedOutcome || outcome === selectedOutcome)
        && (!selectedDate || item.date === selectedDate)
        && (!selectedLocation || item.location === selectedLocation);
    });

    resultsBody.replaceChildren();
    selectedResults.clear();
    visibleResults = filtered;
    visibleCheckboxes = [];
    selectAllButton.textContent = 'Select All';
    selectAllButton.disabled = deletingResults || filtered.length === 0;
    deleteButton.disabled = true;
    filtered.forEach((item, index) => {
      const row = resultsBody.insertRow();
      const selectionCell = row.insertCell();
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'result-select';
      checkbox.disabled = deletingResults;
      checkbox.setAttribute('aria-label', `Select prose typing result for ${item.name || 'candidate'}`);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) selectedResults.add(item.id);
        else selectedResults.delete(item.id);
        deleteButton.disabled = deletingResults || selectedResults.size === 0;
        selectAllButton.textContent = visibleCheckboxes.length > 0 && visibleCheckboxes.every(entry => entry.checked)
          ? 'Deselect All'
          : 'Select All';
      });
      visibleCheckboxes.push(checkbox);
      selectionCell.appendChild(checkbox);
      const outcome = getOutcome(item.score);
      const values = [
        String(index + 1),
        item.name || '—',
        item.email || '—',
        item.location || '—',
        item.seatNumber || '—',
        formatDate(item.date),
        item.time || '—',
        String(item.score),
        `${item.accuracy}%`,
        outcome.label
      ];
      values.forEach((value, cellIndex) => {
        const cell = row.insertCell();
        cell.textContent = value;
        if (cellIndex === values.length - 1) cell.className = `typing-outcome typing-outcome-${outcome.value}`;
      });
      const detailsCell = row.insertCell();
      const viewButton = document.createElement('button');
      viewButton.type = 'button';
      viewButton.className = 'typing-view-result';
      viewButton.textContent = 'View result';
      viewButton.setAttribute('aria-label', `View prose typing result for ${item.name || 'candidate'}`);
      viewButton.addEventListener('click', () => openResult(item, viewButton));
      detailsCell.appendChild(viewButton);
    });
    const noResults = allResults.length === 0;
    document.getElementById('typingEmptyState').hidden = !noResults;
    document.getElementById('typingFilterEmptyState').hidden = noResults || filtered.length > 0;
  }

  selectAllButton.addEventListener('click', () => {
    if (deletingResults) return;
    const shouldSelectAll = visibleCheckboxes.some(checkbox => !checkbox.checked);
    visibleCheckboxes.forEach((checkbox, index) => {
      checkbox.checked = shouldSelectAll;
      if (shouldSelectAll) selectedResults.add(visibleResults[index].id);
      else selectedResults.delete(visibleResults[index].id);
    });
    deleteButton.disabled = selectedResults.size === 0;
    selectAllButton.textContent = shouldSelectAll ? 'Deselect All' : 'Select All';
  });

  deleteButton.addEventListener('click', async () => {
    if (deletingResults) return;
    const selectedIds = [...selectedResults];
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected prose typing result${selectedIds.length === 1 ? '' : 's'}? This cannot be undone.`)) return;
    deletingResults = true;
    visibleCheckboxes.forEach(checkbox => { checkbox.disabled = true; });
    deleteButton.disabled = true;
    selectAllButton.disabled = true;
    let deletedCount = 0;
    try {
      for (let start = 0; start < selectedIds.length; start += 450) {
        const batchIds = selectedIds.slice(start, start + 450);
        const batch = writeBatch(adminDb);
        batchIds.forEach(id => batch.delete(doc(adminDb, 'typingResults', id)));
        await batch.commit();
        deletedCount += batchIds.length;
      }
    } catch (error) {
      deletingResults = false;
      console.error('Unable to delete selected prose typing results from Firebase:', error);
      const detail = deletedCount
        ? `${deletedCount} result${deletedCount === 1 ? ' was' : 's were'} deleted before the error. `
        : '';
      showMessage(message, `${detail}Unable to delete all selected results. Check administrator permissions and try again.`);
      renderResults();
      return;
    }

    deletingResults = false;
    const deletedIds = new Set(selectedIds);
    allResults = allResults.filter(item => !deletedIds.has(item.id));
    updateSummary();
    renderResults();
  });

  function listenForResults() {
    return onSnapshot(collection(adminDb, 'typingResults'), snapshot => {
      allResults = snapshot.docs.map(document => {
        const data = document.data();
        const score = typeof data.score === 'number' ? data.score : Number(data.wpm) || 0;
        return {
          id: document.id,
          name: typeof data.name === 'string' ? data.name : '',
          email: typeof data.email === 'string' ? data.email : '',
          location: typeof data.location === 'string' ? data.location : '',
          seatNumber: typeof data.seatNumber === 'string' ? data.seatNumber : '',
          date: typeof data.date === 'string' ? data.date : '',
          finishedAt: Number(data.finishedAt) || 0,
          completedAt: Number(data.completedAt) || 0,
          time: typeof data.finishedTime === 'string' ? data.finishedTime : (typeof data.time === 'string' ? data.time : ''),
          score,
          accuracy: Number(data.accuracy) || 0,
          prosePrompt: typeof data.prosePrompt === 'string' ? data.prosePrompt : '',
          proseResponse: typeof data.proseResponse === 'string' ? data.proseResponse : '',
          durationMs: typeof data.durationMs === 'number'
            ? data.durationMs
            : (typeof data.proseDurationMs === 'number' ? data.proseDurationMs : null),
          hasTranscript: typeof data.prosePrompt === 'string' && typeof data.proseResponse === 'string'
        };
      }).sort((left, right) => (right.completedAt || right.finishedAt) - (left.completedAt || left.finishedAt));
      updateSummary();
      updateLocationOptions();
      renderResults();
      loading.hidden = true;
    }, error => {
      console.error('Unable to load prose typing results:', error);
      loading.hidden = true;
      showMessage(message, 'Could not load Firebase results. Confirm Firestore is enabled and its rules allow signed-in admins to read typingResults.');
    });
  }

  [search, resultFilter, dateFilter, locationFilter].forEach(input => {
    input.addEventListener('input', renderResults);
    input.addEventListener('change', renderResults);
  });
  closeButton.addEventListener('click', closeResult);
  modal.addEventListener('click', event => {
    if (event.target === modal) closeResult();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modal.hidden) closeResult();
  });
  downloadButton.addEventListener('click', async () => {
    if (!activeResult) return;
    try {
      await downloadPdf(activeResult);
    } catch (error) {
      console.error('Unable to generate prose typing PDF:', error);
      showMessage(message, error.message || 'Unable to create the PDF. Try again or check the browser download settings.');
    }
  });

  onAuthStateChanged(adminAuth, user => {
    if (!user || user.isAnonymous) {
      window.location.replace('admin-login.html');
      return;
    }
    document.getElementById('signedInAdmin').textContent = user.email || 'Administrator';
    dashboard.hidden = false;
    loading.textContent = 'Loading shared results...';
    listenForResults();
  }, error => {
    console.error('Unable to verify prose typing dashboard access:', error);
    loading.hidden = true;
    showMessage(message, 'Unable to verify administrator access. Refresh the page and try again.');
  });

  document.getElementById('adminSignOut').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await signOut(adminAuth);
      window.location.replace('admin-login.html');
    } catch (error) {
      console.error('Prose typing dashboard sign-out failed:', error);
      showMessage(message, 'Unable to sign out. Check your connection and try again.');
      button.disabled = false;
    }
  });
}
