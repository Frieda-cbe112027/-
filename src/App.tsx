import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { SAMPLE_EXPENSES, SAMPLE_TOOLKIT, SAMPLE_TRIP } from './data/sampleTrip';
import {
  DayPlan,
  ExpenseRecord,
  HiddenGem,
  ItineraryStop,
  ReplanReason,
  TripPlan,
  TripPlanInput,
  TripToolkit,
} from './types/travel';
import {
  deleteExpenseFromCloud,
  deleteTripFromCloud,
  fetchTripExpenses,
  fetchTripToolkit,
  fetchUserTrips,
  loadLocalExpenses,
  loadLocalToolkits,
  loadLocalTrips,
  saveExpenseToCloud,
  saveLocalExpenses,
  saveLocalToolkits,
  saveLocalTrips,
  saveTripToCloud,
  saveTripToolkitToCloud,
  syncUserProfile,
  updateTripInCloud,
} from './services/tripStorage';
import { AppSection, TopBar } from './components/TopBar';
import { TripPlannerForm } from './components/TripPlannerForm';
import { ItineraryView } from './components/ItineraryView';
import { SpotDirectory } from './components/SpotDirectory';
import { ExpenseTracker } from './components/ExpenseTracker';
import { TravelToolkit } from './components/TravelToolkit';
import { ErrorBoundary } from './components/ErrorBoundary';

function recomputeTripCost(days: DayPlan[], baseTotal: TripPlan['totalEstimatedCost']) {
  const transport = days.reduce((s, d) => s + (d.dailyEstimatedCost?.transport || 0), 0);
  const food = days.reduce((s, d) => s + (d.dailyEstimatedCost?.food || 0), 0);
  const attractions = days.reduce((s, d) => s + (d.dailyEstimatedCost?.attractions || 0), 0);
  const shopping = days.reduce((s, d) => s + (d.dailyEstimatedCost?.shopping || 0), 0);
  const accommodation = days.reduce(
    (s, d) => s + (d.dailyEstimatedCost?.accommodation || 0),
    0
  );
  const sum = transport + food + attractions + shopping + accommodation;
  return sum > 0
    ? { transport, food, attractions, shopping, accommodation, grandTotal: sum }
    : baseTotal;
}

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

  const [toolkits, setToolkits] = useState<Record<string, TripToolkit>>(() => {
    const local = loadLocalToolkits();
    if (Object.keys(local).length > 0) return local;
    return { [SAMPLE_TRIP.id]: SAMPLE_TOOLKIT };
  });

  const [isGenerating, setIsGenerating] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  useEffect(() => {
    if (!user) {
      saveLocalToolkits(toolkits);
    }
  }, [toolkits, user]);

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
            const [firstExpenses, firstToolkit] = await Promise.all([
              fetchTripExpenses(nextUser.uid, cloudTrips[0].id),
              fetchTripToolkit(nextUser.uid, cloudTrips[0].id),
            ]);
            setExpenses(firstExpenses);
            if (firstToolkit) {
              setToolkits((prev) => ({ ...prev, [cloudTrips[0].id]: firstToolkit }));
            }
          } else {
            const savedSample = await saveTripToCloud(nextUser.uid, SAMPLE_TRIP);
            const savedExps: ExpenseRecord[] = [];
            for (const exp of SAMPLE_EXPENSES) {
              const saved = await saveExpenseToCloud(nextUser.uid, {
                ...exp,
                tripId: savedSample.id,
              });
              savedExps.push(saved);
            }
            await saveTripToolkitToCloud(nextUser.uid, {
              ...SAMPLE_TOOLKIT,
              tripId: savedSample.id,
            });
            setTrips([savedSample]);
            setActiveTripId(savedSample.id);
            setExpenses(savedExps);
            setToolkits((prev) => ({
              ...prev,
              [savedSample.id]: { ...SAMPLE_TOOLKIT, tripId: savedSample.id },
            }));
          }
        } catch (err) {
          console.error('Cloud sync failed:', err);
          setNotice('雲端資料同步時發生問題，目前顯示本機快取資料。');
        }
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !user || !activeTripId) return;
    let cancelled = false;

    Promise.all([
      fetchTripExpenses(user.uid, activeTripId),
      fetchTripToolkit(user.uid, activeTripId),
    ])
      .then(([list, tk]) => {
        if (cancelled) return;
        setExpenses((prev) => {
          const others = prev.filter((e) => e.tripId !== activeTripId);
          return [...list, ...others];
        });
        if (tk) {
          setToolkits((prev) => ({ ...prev, [activeTripId]: tk }));
        }
      })
      .catch((err) => {
        console.error('Failed to load trip details:', err);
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

  const activeToolkit = useMemo<TripToolkit>(() => {
    return (
      toolkits[activeTrip.id] || {
        tripId: activeTrip.id,
        checkedPackingIds: [],
        customPackingItems: [],
        updatedAt: new Date().toISOString(),
      }
    );
  }, [toolkits, activeTrip.id]);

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
      const localToolkits = loadLocalToolkits();
      setTrips(localTrips.length > 0 ? localTrips : [SAMPLE_TRIP]);
      setActiveTripId(localTrips.length > 0 ? localTrips[0].id : SAMPLE_TRIP.id);
      setExpenses(localExpenses.length > 0 ? localExpenses : SAMPLE_EXPENSES);
      setToolkits(
        Object.keys(localToolkits).length > 0
          ? localToolkits
          : { [SAMPLE_TRIP.id]: SAMPLE_TOOLKIT }
      );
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

  const handleReplanDay = async (
    dayNumber: number,
    reason: ReplanReason,
    targetStopName?: string,
    customNote?: string
  ) => {
    const previousDay = activeTrip.days.find((d) => d.dayNumber === dayNumber);
    if (!previousDay) {
      throw new Error('找不到該日行程。');
    }

    const res = await fetch('/api/replan-day', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plan: activeTrip,
        dayNumber,
        reason,
        targetStopName,
        customNote,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || '即時調整失敗');
    }

    const updatedDay: DayPlan = data.day;
    const nextDays = activeTrip.days.map((d) =>
      d.dayNumber === dayNumber ? updatedDay : d
    );
    const nextTrip: TripPlan = {
      ...activeTrip,
      days: nextDays,
      totalEstimatedCost: recomputeTripCost(nextDays, activeTrip.totalEstimatedCost),
    };

    if (user) {
      await updateTripInCloud(user.uid, nextTrip);
    }
    setTrips((prev) => prev.map((t) => (t.id === nextTrip.id ? nextTrip : t)));

    return {
      adjustmentSummary: data.adjustmentSummary || '已重新安排當日行程。',
      previousDay,
    };
  };

  const handleRestoreDay = async (dayNumber: number, prevDay: DayPlan) => {
    const nextDays = activeTrip.days.map((d) =>
      d.dayNumber === dayNumber ? prevDay : d
    );
    const nextTrip: TripPlan = {
      ...activeTrip,
      days: nextDays,
      totalEstimatedCost: recomputeTripCost(nextDays, activeTrip.totalEstimatedCost),
    };
    if (user) {
      await updateTripInCloud(user.uid, nextTrip);
    }
    setTrips((prev) => prev.map((t) => (t.id === nextTrip.id ? nextTrip : t)));
  };

  const handleUpdateToolkit = async (next: TripToolkit) => {
    setToolkits((prev) => ({ ...prev, [next.tripId]: next }));
    if (user) {
      await saveTripToolkitToCloud(user.uid, next);
    }
  };

  const handleAddGemToDay = async (gem: HiddenGem, dayNumber: number) => {
    const newStop: ItineraryStop = {
      id: `stop_gem_${Date.now()}`,
      timeSlot: gem.bestTime || '彈性時段',
      name: gem.name,
      category: gem.category || 'attraction',
      description: gem.whySpecial,
      address: gem.address,
      openingHours: gem.openingHours,
      rating: gem.rating,
      reviewCountLabel: '在地秘境精選',
      popularityLabel: gem.crowdLevel,
      popularityScore: 76,
      estimatedCost: gem.estimatedCost,
      transitFromPrev: gem.transitTip,
      transitDuration: '彈性移動',
      transitCost: 0,
      highlightTip: `${gem.vibe} · ${gem.whySpecial}`,
    };

    const nextDays = activeTrip.days.map((d) => {
      if (d.dayNumber !== dayNumber) return d;
      const addedCost = Number(gem.estimatedCost) || 0;
      const isFood = gem.category === 'restaurant' || gem.category === 'snack';
      return {
        ...d,
        routeSummary: `${d.routeSummary} → ${gem.name}`,
        stops: [...d.stops, newStop],
        dailyEstimatedCost: {
          ...d.dailyEstimatedCost,
          food: d.dailyEstimatedCost.food + (isFood ? addedCost : 0),
          attractions: d.dailyEstimatedCost.attractions + (!isFood ? addedCost : 0),
          total: d.dailyEstimatedCost.total + addedCost,
        },
      };
    });

    const nextTrip: TripPlan = {
      ...activeTrip,
      days: nextDays,
      totalEstimatedCost: recomputeTripCost(nextDays, activeTrip.totalEstimatedCost),
    };
    if (user) {
      await updateTripInCloud(user.uid, nextTrip);
    }
    setTrips((prev) => prev.map((t) => (t.id === nextTrip.id ? nextTrip : t)));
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
            onGoToToolkit={() => {
              setActiveSection('toolkit');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onReplanDay={handleReplanDay}
            onRestoreDay={handleRestoreDay}
          />
        )}

        {activeSection === 'directory' && <SpotDirectory plan={activeTrip} />}

        {activeSection === 'toolkit' && (
          <TravelToolkit
            plan={activeTrip}
            toolkit={activeToolkit}
            onUpdateToolkit={handleUpdateToolkit}
            onAddGemToDay={handleAddGemToDay}
          />
        )}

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
