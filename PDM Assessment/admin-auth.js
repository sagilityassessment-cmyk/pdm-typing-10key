import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { adminAuth as auth } from '../firebase-config.js';
const page = document.body.dataset.page;

function showAuthMessage(element, message, success = false) {
  element.textContent = message;
  element.className = success ? 'login-message login-message-success' : 'login-message';
  element.hidden = false;
}

function loginErrorMessage(error) {
  if (error.code === 'auth/invalid-credential' || error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password') {
    return 'Email or password is incorrect.';
  }
  if (error.code === 'auth/too-many-requests') return 'Too many sign-in attempts. Try again later.';
  if (error.code === 'auth/unauthorized-domain') return 'This site is not authorized in Firebase. Add its domain in Firebase Authentication settings.';
  return 'Unable to sign in. Check your connection and try again.';
}

if (page === 'admin-login') {
  const form = document.getElementById('loginForm');
  const emailField = document.getElementById('loginEmail');
  const passwordField = document.getElementById('loginPassword');
  const loginButton = document.getElementById('loginButton');
  const message = document.getElementById('loginMessage');

  form.addEventListener('submit', async event => {
    event.preventDefault();
    loginButton.disabled = true;
    message.hidden = true;
    try {
      await signInWithEmailAndPassword(auth, emailField.value.trim(), passwordField.value);
      window.location.replace('index.html');
    } catch (error) {
      console.error('PDM admin sign-in failed:', error);
      showAuthMessage(message, loginErrorMessage(error));
      loginButton.disabled = false;
    }
  });

  document.getElementById('resetPassword').addEventListener('click', async () => {
    const email = emailField.value.trim();
    if (!email) {
      showAuthMessage(message, 'Enter your email address first, then choose password reset.');
      emailField.focus();
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      showAuthMessage(message, 'Password reset email sent. Check your inbox.', true);
    } catch (error) {
      console.error('PDM admin password reset failed:', error);
      showAuthMessage(message, 'Unable to send a password reset email. Check the email address and try again.');
    }
  });

  onAuthStateChanged(auth, user => {
    if (user && !user.isAnonymous) window.location.replace('index.html');
  }, error => {
    console.error('Unable to verify PDM admin sign-in:', error);
    showAuthMessage(message, 'Unable to verify your sign-in. Refresh the page and try again.');
  });
}

if (page === 'results') {
  const dashboard = document.getElementById('adminDashboard');
  const loading = document.getElementById('authLoading');
  const message = document.getElementById('authMessage');
  const adminEmail = document.getElementById('adminEmail');
  const logoutButton = document.getElementById('adminLogout');

  onAuthStateChanged(auth, user => {
    if (!user || user.isAnonymous) {
      window.location.replace('login.html');
      return;
    }
    adminEmail.textContent = user.email || 'Administrator';
    loading.hidden = true;
    dashboard.hidden = false;
    document.dispatchEvent(new Event('pdm-admin-authenticated'));
  }, error => {
    console.error('Unable to verify PDM admin sign-in:', error);
    loading.hidden = true;
    message.textContent = 'Unable to verify administrator access. Refresh the page and try again.';
    message.hidden = false;
  });

  logoutButton.addEventListener('click', async () => {
    logoutButton.disabled = true;
    try {
      await signOut(auth);
      window.location.replace('login.html');
    } catch (error) {
      console.error('PDM admin sign-out failed:', error);
      message.textContent = 'Unable to sign out. Check your connection and try again.';
      message.hidden = false;
      logoutButton.disabled = false;
    }
  });
}
