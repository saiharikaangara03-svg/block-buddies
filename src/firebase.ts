// Firebase connection settings for the "block-buddies" project.
//
// These values are safe to have in public code: they say WHICH project to talk
// to (like a street address). What anyone is allowed to do is decided by
// firestore.rules (the lock on the door).

import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore/lite';

const firebaseConfig = {
  apiKey: 'AIzaSyCMKwGZa5Zq8iiL6-XqS1liZJs-OzBZ0tc',
  authDomain: 'block-buddies-1be86.firebaseapp.com',
  projectId: 'block-buddies-1be86',
  storageBucket: 'block-buddies-1be86.firebasestorage.app',
  messagingSenderId: '462220605148',
  appId: '1:462220605148:web:287a1d07359ef3d05a2619',
};

const app = initializeApp(firebaseConfig);

// "lite" Firestore: just simple reads and writes, no live syncing.
// It's much smaller to download, which matters on a tablet over mobile data.
export const db = getFirestore(app);
