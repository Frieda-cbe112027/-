import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { SAMPLE_EXPENSES, SAMPLE_TRIP } from './data/sampleTrip';
import { ExpenseRecord, TripPlan, TripPlanInput } from './types/travel';
import {
  deleteExpenseFromCloud,
  deleteTripFromCloud,
  fetchTripExpenses,
  fetchUserTrips,
  loadLocalExpenses,
  loadLocalTrips,
  saveExpenseToCloud,
  saveLocalExpenses,
  saveLocalTrips,
  saveTripToCloud,
  syncUserProfile,
} from './services/tripStorage';
import { AppSection, TopBar } from './components/TopBar';
import { TripPlannerForm } from './components/TripPlannerForm';
import { ItineraryView } from './components/ItineraryView';
import { SpotDirectory } from './components/SpotDirectory';
import { ExpenseTracker } from './components/ExpenseTracker';
import { ErrorBoundary } from './components/ErrorBoundary';

function TravelWorkspace() {
  const [activeSection, setActiveSection] = useState<AppSection>('planner');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  const [trips, setTrips] = useState<TripPlan[]>(() => {
    const local = loadLocalTrips();
    return local.length > 0 ? local : [SAMPLE_TRIP];
  });
  const [activeTripId, setActiveTripId] = useState<string>(() => {
    const local = loadLocalTrips();
    return local.length > 0 ? local[0].id : SAMPLE_TRIP.id;
  });

  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() => {
    const local = loadLocalExpenses();
    return local.length > 0 ? local : SAMPLE_EXPENSES;
  });

  const [isGenerating, setIsGenerating] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Persist locally whenever unauthenticated
  useEffect(() => {
    if (!user) {
      saveLocalTrips(trips);
    }
  }, [trips, user]);

  useEffect(() => {
    if (!user) {
      saveLocalExpenses(expenses);
    }
  }, [expenses, user]);

  // Listen to Firebase Auth readiness and load user trips
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        try {
          await syncUserProfile(nextUser);
          const cloudTrips = await fetchUserTrips(nextUser.uid);
          if (cloudTrips.length > 0) {
            setTrips(cloudTrips);
            setActiveTripId(cloudTrips[0].id);
            const firstExpenses = await fetchTripExpenses(nextUser.uid, cloudTrips[0].id);
            setExpenses(firstExpenses);
          } else {
            // Seed sample trip once to cloud if user has zero trips yet
            const savedSample = await saveTripToCloud(nextUser.uid, SAMPLE_TRIP);
            const savedExps: ExpenseRecord[] = [];
            for (const exp of SAMPLE_EXPENSES) {
              const saved = await saveExpenseToCloud(nextUser.uid, {
                ...exp,
                tripId: savedSample.id,
              });
              savedExps.push(saved);
            }
            setTrips([savedSample]);
            setActiveTripId(savedSample.id);
            setExpenses(savedExps);
          }
        } catch (err) {
          console.error('Cloud sync failed:', err);
          setNotice('雲端資料同步時發生問題，目前顯示本機快取資料。');
        }
      }
    });

    return () => unsubscribe();
  }, []);

  // Load expenses from cloud when switching active trip while signed in
  useEffect(() => {
    if (!authReady || !user || !activeTripId) return;
    let cancelled = false;

    fetchTripExpenses(user.uid, activeTripId)
      .then((list) => {
        if (!cancelled) {
          setExpenses((prev) => {
            const others = prev.filter((e) => e.tripId !== activeTripId);
            return [...list, ...others];
          });
        }
      })
      .catch((err) => {
        console.error('Failed to load trip expenses:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user, activeTripId]);

  const activeTrip = useMemo(
    () => trips.find((t) => t.id === activeTripId) || trips[0] || SAMPLE_TRIP,
    [trips, activeTripId]
  );

  const activeTripExpenses = useMemo(
    () => expenses.filter((e) => e.tripId === activeTrip.id),
    [expenses, activeTrip.id]
  );

  const handleSignIn = async () => {
    setAuthLoading(true);
    setNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '登入失敗';
      setNotice(`Google 登入未完成：${msg}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthLoading(true);
    try {
      await signOut(auth);
      const localTrips = loadLocalTrips();
      const localExpenses = loadLocalExpenses();
      setTrips(localTrips.length > 0 ? localTrips : [SAMPLE_TRIP]);
      setActiveTripId(localTrips.length > 0 ? localTrips[0].id : SAMPLE_TRIP.id);
      setExpenses(localExpenses.length > 0 ? localExpenses : SAMPLE_EXPENSES);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGeneratePlan = async (input: TripPlanInput) => {
    setIsGenerating(true);
    setPlanError(null);
    setNotice(null);

    try {
      const res = await fetch('/api/plan-trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI 行程規劃失敗，請稍後再試。');
      }

      let createdPlan: TripPlan = data.plan;
      if (user) {
        createdPlan = await saveTripToCloud(user.uid, createdPlan);
      }

      setTrips((prev) => [createdPlan, ...prev]);
      setActiveTripId(createdPlan.id);
      setActiveSection('itinerary');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      setPlanError(err instanceof Error ? err.message : '規劃行程時發生錯誤。');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSelectTrip = (tripId: string) => {
    setActiveTripId(tripId);
    if (activeSection === 'planner') {
      setActiveSection('itinerary');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleDeleteTrip = async (tripId: string) => {
    if (trips.length <= 1) return;
    if (user) {
      await deleteTripFromCloud(user.uid, tripId);
    }
    setTrips((prev) => {
      const next = prev.filter((t) => t.id !== tripId);
      if (activeTripId === tripId && next.length > 0) {
        setActiveTripId(next[0].id);
      }
      return next;
    });
    setExpenses((prev) => prev.filter((e) => e.tripId !== tripId));
  };

  const handleAddExpense = async (expense: ExpenseRecord) => {
    let saved = expense;
    if (user) {
      saved = await saveExpenseToCloud(user.uid, expense);
    }
    setExpenses((prev) => [saved, ...prev]);
  };

  const handleDeleteExpense = async (expenseId: string) => {
    if (user) {
      await deleteExpenseFromCloud(user.uid, activeTrip.id, expenseId);
    }
    setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF8F3] text-[#241B15]">
      <TopBar
        activeSection={activeSection}
        onNavigate={(section) => {
          setActiveSection(section);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        user={user}
        authLoading={authLoading}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-8 py-8 sm:py-10">
        {notice && (
          <div className="no-print mb-6 px-4 py-3 rounded-xl bg-[#FDF1E8] border border-[#E6C5AE] text-xs text-[#9C4212] flex items-center justify-between gap-4">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="font-medium underline cursor-pointer shrink-0"
            >
              關閉
            </button>
          </div>
        )}

        {activeSection === 'planner' && (
          <TripPlannerForm
            onGeneratePlan={handleGeneratePlan}
            isGenerating={isGenerating}
            error={planError}
            savedTrips={trips}
            activeTripId={activeTrip.id}
            onSelectTrip={handleSelectTrip}
            onDeleteTrip={handleDeleteTrip}
          />
        )}

        {activeSection === 'itinerary' && (
          <ItineraryView
            plan={activeTrip}
            expenses={activeTripExpenses}
            onGoToDirectory={() => {
              setActiveSection('directory');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onGoToExpenses={() => {
              setActiveSection('expenses');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {activeSection === 'directory' && <SpotDirectory plan={activeTrip} />}

        {activeSection === 'expenses' && (
          <ExpenseTracker
            trips={trips}
            activeTrip={activeTrip}
            onSelectTrip={(id) => setActiveTripId(id)}
            expenses={expenses}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        )}
      </main>

      <footer className="no-print border-t border-[#E5DCCF] bg-[#FBF8F3] py-6">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B584C]">
          <span>SolisVoyage 暖途行旅 · 智慧路線規劃與旅途消費工作坊</span>
          <span>
            {user
              ? `雲端帳號已連線（${user.email || user.displayName}）`
              : '目前使用本機暫存，登入 Google 帳號即可跨裝置雲端同步'}
          </span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TravelWorkspace />
    </ErrorBoundary>
  );
}
