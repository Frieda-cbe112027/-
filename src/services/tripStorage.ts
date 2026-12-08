import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { ExpenseRecord, TripPlan } from '../types/travel';

const LOCAL_TRIPS_KEY = 'solisvoyage_trips_v1';
const LOCAL_EXPENSES_KEY = 'solisvoyage_expenses_v1';

// Blueprint-synchronized string length guards
export const MAX_ID_LEN = 128;
export const MAX_TITLE_LEN = 160;
export const MAX_DEST_LEN = 120;
export const MAX_SUMMARY_LEN = 1000;
export const MAX_NOTE_LEN = 300;

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, MAX_ID_LEN);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function normalizeTimestamp(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val) {
    return val;
  }
  return new Date().toISOString();
}

export function loadLocalTrips(): TripPlan[] {
  try {
    const raw = localStorage.getItem(LOCAL_TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalTrips(trips: TripPlan[]): void {
  try {
    localStorage.setItem(LOCAL_TRIPS_KEY, JSON.stringify(trips.slice(0, 25)));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadLocalExpenses(): ExpenseRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_EXPENSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalExpenses(expenses: ExpenseRecord[]): void {
  try {
    localStorage.setItem(LOCAL_EXPENSES_KEY, JSON.stringify(expenses.slice(0, 200)));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: clampStr(user.displayName || '旅人', 100),
        email: clampStr(user.email || '', 200),
        photoURL: clampStr(user.photoURL || '', 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: clampStr(user.displayName || '旅人', 100),
        email: clampStr(user.email || '', 200),
        photoURL: clampStr(user.photoURL || '', 500),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserTrips(uid: string): Promise<TripPlan[]> {
  const path = `users/${uid}/trips`;
  try {
    const q = query(
      collection(db, 'users', uid, 'trips'),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<TripPlan, 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: normalizeTimestamp(data.createdAt),
        updatedAt: data.updatedAt ? normalizeTimestamp(data.updatedAt) : undefined,
      };
    });
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveTripToCloud(uid: string, trip: TripPlan): Promise<TripPlan> {
  const tripId = sanitizeId(trip.id, 'trip');
  const path = `users/${uid}/trips/${tripId}`;
  const currentUid = auth.currentUser?.uid || uid;

  const payload = {
    ownerId: currentUid,
    id: tripId,
    title: clampStr(trip.title, MAX_TITLE_LEN),
    destination: clampStr(trip.destination, MAX_DEST_LEN),
    currency: clampStr(trip.currency, 8),
    totalBudget: Number(trip.totalBudget) || 0,
    startDate: clampStr(trip.startDate, 20),
    daysCount: Math.min(Math.max(Number(trip.daysCount) || 1, 1), 14),
    travelers: Math.min(Math.max(Number(trip.travelers) || 1, 1), 20),
    pace: trip.pace || 'balanced',
    preferences: (trip.preferences || []).slice(0, 15).map((p) => clampStr(p, 40)),
    summary: clampStr(trip.summary, MAX_SUMMARY_LEN),
    bestSeasonTip: clampStr(trip.bestSeasonTip, MAX_SUMMARY_LEN),
    totalEstimatedCost: trip.totalEstimatedCost,
    transportGuide: trip.transportGuide,
    accommodations: (trip.accommodations || []).slice(0, 5),
    days: (trip.days || []).slice(0, 14),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'trips', tripId), payload);
    return {
      ...trip,
      id: tripId,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTripFromCloud(uid: string, tripId: string): Promise<void> {
  const safeId = sanitizeId(tripId, 'trip');
  const path = `users/${uid}/trips/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'trips', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchTripExpenses(uid: string, tripId: string): Promise<ExpenseRecord[]> {
  const safeTripId = sanitizeId(tripId, 'trip');
  const path = `users/${uid}/trips/${safeTripId}/expenses`;
  try {
    const q = query(
      collection(db, 'users', uid, 'trips', safeTripId, 'expenses'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<ExpenseRecord, 'createdAt'>),
        id: d.id,
        tripId: safeTripId,
        createdAt: normalizeTimestamp(data.createdAt),
      };
    });
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveExpenseToCloud(
  uid: string,
  expense: ExpenseRecord
): Promise<ExpenseRecord> {
  const safeTripId = sanitizeId(expense.tripId, 'trip');
  const safeExpenseId = sanitizeId(expense.id, 'exp');
  const path = `users/${uid}/trips/${safeTripId}/expenses/${safeExpenseId}`;
  const currentUid = auth.currentUser?.uid || uid;

  const payload = {
    ownerId: currentUid,
    tripId: safeTripId,
    id: safeExpenseId,
    title: clampStr(expense.title, MAX_TITLE_LEN),
    amount: Number(expense.amount) || 0,
    currency: clampStr(expense.currency, 8),
    exchangeRateToTrip: Number(expense.exchangeRateToTrip) || 1,
    convertedAmount: Number(expense.convertedAmount) || 0,
    category: expense.category,
    dayNumber: Math.min(Math.max(Number(expense.dayNumber) || 1, 1), 14),
    date: clampStr(expense.date, 20),
    paymentMethod: expense.paymentMethod || 'cash',
    note: clampStr(expense.note, MAX_NOTE_LEN),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'trips', safeTripId, 'expenses', safeExpenseId), payload);
    return {
      ...expense,
      id: safeExpenseId,
      tripId: safeTripId,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteExpenseFromCloud(
  uid: string,
  tripId: string,
  expenseId: string
): Promise<void> {
  const safeTripId = sanitizeId(tripId, 'trip');
  const safeExpenseId = sanitizeId(expenseId, 'exp');
  const path = `users/${uid}/trips/${safeTripId}/expenses/${safeExpenseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'trips', safeTripId, 'expenses', safeExpenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
