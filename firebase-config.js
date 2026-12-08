import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyBiCA2woutpS1T6yucpWrICou7cTk-YbAk',
  authDomain: 'pdm-assessment-and-typing.firebaseapp.com',
  projectId: 'pdm-assessment-and-typing',
  storageBucket: 'pdm-assessment-and-typing.firebasestorage.app',
  messagingSenderId: '233746241242',
  appId: '1:233746241242:web:84286dfcda35b9ad2777e3',
  measurementId: 'G-VQVS9Q30ZQ'
};

const adminApp = initializeApp(firebaseConfig);
const candidateApp = initializeApp(firebaseConfig, 'assessment-candidates');

export const adminAuth = getAuth(adminApp);
export const adminDb = getFirestore(adminApp);
export const candidateAuth = getAuth(candidateApp);
export const candidateDb = getFirestore(candidateApp);
