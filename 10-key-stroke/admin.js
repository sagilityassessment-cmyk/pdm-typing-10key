import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { collection, doc, onSnapshot, writeBatch } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { adminAuth, adminDb } from './firebase-config.js';
import { downloadBrandedReport } from '../pdf-report.js';

const PASSING_SPM = 135;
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

if (page !== 'ten-key-dashboard') {
  const form = document.getElementById('adminLoginForm');
  const email = document.getElementById('adminEmail');
  const password = document.getElementById('adminPassword');
  const button = document.getElementById('loginButton');
  const message = document.getElementById('loginMessage');

  form.addEventListener('submit', async event => {
    event.preventDefault();
    button.disabled = true;
    message.hidden = true;
    try {
      await signInWithEmailAndPassword(adminAuth, email.value.trim(), password.value);
      window.location.replace('dashboard.html');
    } catch (error) {
      console.error('10-key administrator sign-in failed:', error);
      showMessage(message, getSignInError(error));
      button.disabled = false;
    }
  });

  document.getElementById('resetPasswordButton').addEventListener('click', async () => {
    if (!email.value.trim()) {
      showMessage(message, 'Enter your email address first, then choose password reset.');
      email.focus();
      return;
    }
    try {
      await sendPasswordResetEmail(adminAuth, email.value.trim());
      showMessage(message, 'Password reset email sent. Check your inbox.', true);
    } catch (error) {
      console.error('10-key administrator password reset failed:', error);
      showMessage(message, 'Unable to send a password reset email. Check the email address and try again.');
    }
  });

  onAuthStateChanged(adminAuth, user => {
    if (user && !user.isAnonymous) window.location.replace('dashboard.html');
  }, error => {
    console.error('Unable to verify 10-key administrator sign-in:', error);
    showMessage(message, 'Unable to verify your sign-in. Refresh the page and try again.');
  });
} else {
  const dashboard = document.getElementById('dashboard');
  const loading = document.getElementById('dashboardLoading');
  const message = document.getElementById('dashboardMessage');
  const rows = document.getElementById('resultsRows');
  const search = document.getElementById('searchResults');
  const resultFilter = document.getElementById('resultFilter');
  const dateFilter = document.getElementById('dateFilter');
  const locationFilter = document.getElementById('locationFilter');
  const selectAllButton = document.getElementById('selectAllResults');
  const deleteButton = document.getElementById('deleteSelectedResults');
  const modal = document.getElementById('resultModal');
  const closeButton = document.getElementById('closeReportButton');
  const downloadButton = document.getElementById('downloadReportButton');
  let allResults = [];
  const selectedResults = new Set();
  let visibleResults = [];
  let visibleCheckboxes = [];
  let deletingResults = false;
  let activeResult = null;
  let modalOpener = null;

  function isPassed(result) {
    return result.spm >= PASSING_SPM;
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

  function formatDigits(value) {
    return String(value || '').replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  function updateSummary() {
    document.getElementById('totalResults').textContent = String(allResults.length);
    document.getElementById('passedResults').textContent = String(allResults.filter(isPassed).length);
    document.getElementById('belowResults').textContent = String(allResults.filter(result => !isPassed(result)).length);
  }

  function updateLocationOptions() {
    const selected = locationFilter.value;
    const locations = [...new Set(allResults.map(result => result.location).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right));
    locationFilter.replaceChildren(new Option('All locations', ''));
    locations.forEach(location => locationFilter.add(new Option(location, location)));
    if (locations.includes(selected)) locationFilter.value = selected;
  }

  function openReport(result, opener) {
    activeResult = result;
    modalOpener = opener;
    const outcome = isPassed(result) ? 'Passed' : 'Below requirement';
    document.getElementById('detailName').textContent = result.name || '—';
    document.getElementById('detailEmail').textContent = result.email || '—';
    document.getElementById('detailLocation').textContent = result.location || '—';
    document.getElementById('detailSeat').textContent = result.seatNumber || '—';
    document.getElementById('detailDate').textContent = formatDate(result.date);
    document.getElementById('detailDuration').textContent = formatDuration(result.durationMs);
    document.getElementById('detailSpm').textContent = String(result.spm);
    document.getElementById('detailAccuracy').textContent = `${result.accuracy}%`;
    document.getElementById('detailOutcome').textContent = outcome;
    document.getElementById('detailPrompt').textContent = result.numericPrompt || 'Not recorded';
    document.getElementById('detailResponse').textContent = result.numericResponse
      ? formatDigits(result.numericResponse)
      : '(No digits entered)';
    modal.hidden = false;
    document.body.classList.add('report-open');
    closeButton.focus();
  }

  function closeReport() {
    modal.hidden = true;
    document.body.classList.remove('report-open');
    activeResult = null;
    if (modalOpener) modalOpener.focus();
    modalOpener = null;
  }

  function renderResults() {
    const query = search.value.trim().toLocaleLowerCase();
    const selectedOutcome = resultFilter.value;
    const selectedDate = dateFilter.value;
    const selectedLocation = locationFilter.value;
    const filtered = allResults.filter(result => {
      const outcome = isPassed(result) ? 'passed' : 'below';
      const searchable = `${result.name} ${result.email} ${result.seatNumber}`.toLocaleLowerCase();
      return (!query || searchable.includes(query))
        && (!selectedOutcome || outcome === selectedOutcome)
        && (!selectedDate || result.date === selectedDate)
        && (!selectedLocation || result.location === selectedLocation);
    });

    rows.replaceChildren();
    selectedResults.clear();
    visibleResults = filtered;
    visibleCheckboxes = [];
    selectAllButton.textContent = 'Select All';
    selectAllButton.disabled = deletingResults || filtered.length === 0;
    deleteButton.disabled = true;
    filtered.forEach((result, index) => {
      const row = rows.insertRow();
      const selectionCell = row.insertCell();
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'result-select';
      checkbox.disabled = deletingResults;
      checkbox.setAttribute('aria-label', `Select 10-key result for ${result.name || 'candidate'}`);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) selectedResults.add(result.id);
        else selectedResults.delete(result.id);
        deleteButton.disabled = deletingResults || selectedResults.size === 0;
        selectAllButton.textContent = visibleCheckboxes.length > 0 && visibleCheckboxes.every(item => item.checked)
          ? 'Deselect All'
          : 'Select All';
      });
      visibleCheckboxes.push(checkbox);
      selectionCell.appendChild(checkbox);
      const outcome = isPassed(result);
      const values = [
        String(index + 1),
        result.name || '—',
        result.email || '—',
        result.location || '—',
        result.seatNumber || '—',
        formatDate(result.date),
        result.time || '—',
        String(result.spm),
        `${result.accuracy}%`,
        outcome ? 'Passed' : 'Below requirement'
      ];
      values.forEach((value, cellIndex) => {
        const cell = row.insertCell();
        cell.textContent = value;
        if (cellIndex === values.length - 1) cell.className = outcome ? 'outcome-passed' : 'outcome-below';
      });
      const detailsCell = row.insertCell();
      const viewButton = document.createElement('button');
      viewButton.type = 'button';
      viewButton.className = 'view-button';
      viewButton.textContent = 'View result';
      viewButton.setAttribute('aria-label', `View 10-key result for ${result.name || 'candidate'}`);
      viewButton.addEventListener('click', () => openReport(result, viewButton));
      detailsCell.appendChild(viewButton);
    });

    const noResults = allResults.length === 0;
    document.getElementById('emptyState').hidden = !noResults;
    document.getElementById('filterEmptyState').hidden = noResults || filtered.length > 0;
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
    if (!window.confirm(`Delete ${selectedIds.length} selected 10-key result${selectedIds.length === 1 ? '' : 's'}? This cannot be undone.`)) return;
    deletingResults = true;
    visibleCheckboxes.forEach(checkbox => { checkbox.disabled = true; });
    deleteButton.disabled = true;
    selectAllButton.disabled = true;
    let deletedCount = 0;
    try {
      for (let start = 0; start < selectedIds.length; start += 450) {
        const batchIds = selectedIds.slice(start, start + 450);
        const batch = writeBatch(adminDb);
        batchIds.forEach(id => batch.delete(doc(adminDb, 'tenKeyResults', id)));
        await batch.commit();
        deletedCount += batchIds.length;
      }
    } catch (error) {
      deletingResults = false;
      console.error('Unable to delete selected 10-key results from Firebase:', error);
      const detail = deletedCount
        ? `${deletedCount} result${deletedCount === 1 ? ' was' : 's were'} deleted before the error. `
        : '';
      const failureMessage = error && error.code === 'permission-denied'
        ? 'Firestore denied this delete. Verify your admin sign-in and publish the updated tenKeyResults delete rule from Assessment/typing-test/firestore.rules, then retry.'
        : 'Unable to delete all selected 10-key results. Check administrator permissions and try again.';
      showMessage(message, `${detail}${failureMessage}`);
      renderResults();
      return;
    }

    deletingResults = false;
    const deletedIds = new Set(selectedIds);
    allResults = allResults.filter(result => !deletedIds.has(result.id));
    updateSummary();
    renderResults();
  });

  function listenForResults() {
    return onSnapshot(collection(adminDb, 'tenKeyResults'), snapshot => {
      allResults = snapshot.docs.map(document => {
        const data = document.data();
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
          spm: Number.isFinite(data.spm) ? data.spm : 0,
          accuracy: Number.isFinite(data.accuracy) ? data.accuracy : 0,
          numericPrompt: typeof data.numericPrompt === 'string' ? data.numericPrompt : '',
          numericResponse: typeof data.numericResponse === 'string' ? data.numericResponse : '',
          durationMs: typeof data.durationMs === 'number' ? data.durationMs : null
        };
      }).sort((left, right) => (right.completedAt || right.finishedAt) - (left.completedAt || left.finishedAt));
      updateSummary();
      updateLocationOptions();
      renderResults();
      loading.hidden = true;
    }, error => {
      console.error('Unable to load 10-key results:', error);
      loading.hidden = true;
      showMessage(message, 'Could not load Firebase results. Confirm Firestore is enabled and its rules allow signed-in admins to read tenKeyResults.');
    });
  }

  async function downloadPdf(result) {
    const passed = isPassed(result);
    await downloadBrandedReport({
      assessmentTitle: '10-Key SPM Typing Test',
      candidate: {
        name: result.name,
        email: result.email,
        location: result.location,
        seatNumber: result.seatNumber,
        date: result.date,
        duration: formatDuration(result.durationMs)
      },
      metrics: [
        { label: 'Keystroke speed', value: `${result.spm} SPM`, note: `Passing requirement: ${PASSING_SPM} SPM` },
        { label: 'Accuracy', value: `${result.accuracy}%`, note: 'Correct digit accuracy' },
        { label: 'Outcome', value: passed ? 'Passed' : 'Below requirement', kind: 'outcome' }
      ],
      sections: [{
        title: '10-Key Number Entry',
        blocks: [
          { label: 'Number sequence', text: result.numericPrompt || 'Not recorded' },
          { label: 'Candidate entered', text: formatDigits(result.numericResponse) || '(No digits entered)' }
        ]
      }],
      passed,
      fileName: `10-Key-Result-${result.name || 'candidate'}-${result.date || 'result'}`
    });
  }

  [search, resultFilter, dateFilter, locationFilter].forEach(input => {
    input.addEventListener('input', renderResults);
    input.addEventListener('change', renderResults);
  });
  closeButton.addEventListener('click', closeReport);
  modal.addEventListener('click', event => {
    if (event.target === modal) closeReport();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modal.hidden) closeReport();
  });
  downloadButton.addEventListener('click', async () => {
    if (!activeResult) return;
    try {
      await downloadPdf(activeResult);
    } catch (error) {
      console.error('Unable to generate 10-key result PDF:', error);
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
    console.error('Unable to verify 10-key dashboard access:', error);
    loading.hidden = true;
    showMessage(message, 'Unable to verify administrator access. Refresh the page and try again.');
  });

  document.getElementById('signOutButton').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await signOut(adminAuth);
      window.location.replace('admin-login.html');
    } catch (error) {
      console.error('10-key dashboard sign-out failed:', error);
      showMessage(message, 'Unable to sign out. Check your connection and try again.');
      button.disabled = false;
    }
  });
}
