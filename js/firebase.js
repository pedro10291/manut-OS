/* =======================================================
   SISTEMA OS v2 — Firebase Configuration
   ======================================================= */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getDatabase }   from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';
import { getAuth }       from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { getStorage }    from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-storage.js';

const firebaseConfig = {
  apiKey: "AIzaSyD7EnD41aHuZAtgJ9f0f3Q6rSavTF513jM",
  authDomain: "systemos-4856f.firebaseapp.com",
  projectId: "systemos-4856f",
  storageBucket: "systemos-4856f.firebasestorage.app",
  messagingSenderId: "743786505424",
  appId: "1:743786505424:web:f804882cb1ce277dacaad5"
};

const app      = initializeApp(firebaseConfig);
const database = getDatabase(app);
const auth     = getAuth(app);
const storage  = getStorage(app);

export { app, database, auth, storage };
