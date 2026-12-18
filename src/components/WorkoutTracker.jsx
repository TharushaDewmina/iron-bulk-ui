import { useState, useEffect, useMemo } from 'react';
import {
  Dumbbell,
  Plus,
  Trash2,
  TrendingUp,
  Calendar,
  Layers,
  CheckCircle2,
  Search,
  Filter,
  RotateCcw,
  Activity,
  BookmarkPlus,
  Zap,
  X,
  Trophy,
  Copy,
  BarChart3,
  ArrowUp,
  ArrowDown,
  Download,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';

const SPLIT_OPTIONS = [
  { value: 'UPPER', label: 'Upper' },
  { value: 'LOWER', label: 'Lower' },
  { value: 'PUSH', label: 'Push' },
  { value: 'PULL', label: 'Pull' },
  { value: 'LEGS', label: 'Legs' },
  { value: 'FULL_BODY', label: 'Full Body' },
];

const DEFAULT_ROUTINE_PRESETS = [
  {
    id: 'preset-upper',
    name: 'Upper Power / Hypertrophy',
    splitType: 'UPPER',
    sets: [
      { exerciseName: 'Incline Press', weightKg: '', reps: '8', isDropSet: false },
      { exerciseName: 'Chest-Supported T-Bar Row', weightKg: '', reps: '10', isDropSet: false },
      { exerciseName: 'Barbell Overhead Press', weightKg: '', reps: '8', isDropSet: false },
      { exerciseName: 'Dumbbell Lateral Raise', weightKg: '', reps: '14', isDropSet: false },
      { exerciseName: 'EZ Bar Curl', weightKg: '', reps: '10', isDropSet: false },
      { exerciseName: 'EZ Bar Skull Crusher', weightKg: '', reps: '10', isDropSet: false },
    ],
  },
  {
    id: 'preset-push',
    name: 'Push Focus',
    splitType: 'PUSH',
    sets: [
      { exerciseName: 'Incline Press', weightKg: '', reps: '8', isDropSet: false },
      { exerciseName: 'Dumbbell Fly', weightKg: '', reps: '12', isDropSet: false },
      { exerciseName: 'Barbell Overhead Press', weightKg: '', reps: '8', isDropSet: false },
      { exerciseName: 'Dumbbell Lateral Raise', weightKg: '', reps: '15', isDropSet: false },
      { exerciseName: 'Pole Tricep Pushdown', weightKg: '', reps: '12', isDropSet: false },
    ],
  },
  {
    id: 'preset-pull',
    name: 'Pull & Rear Delts',
    splitType: 'PULL',
    sets: [
      { exerciseName: 'Chest-Supported T-Bar Row', weightKg: '', reps: '10', isDropSet: false },
      { exerciseName: 'Cable Face Pull', weightKg: '', reps: '15', isDropSet: false },
      { exerciseName: 'EZ Bar Curl', weightKg: '', reps: '10', isDropSet: false },
      { exerciseName: 'Incline Dumbbell Curl', weightKg: '', reps: '12', isDropSet: false },
      { exerciseName: 'Forearm Wrist Curls', weightKg: '', reps: '15', isDropSet: false },
    ],
  },
  {
    id: 'preset-lower',
    name: 'Lower & Core',
    splitType: 'LOWER',
    sets: [
      { exerciseName: 'Barbell Squat', weightKg: '', reps: '8', isDropSet: false },
      { exerciseName: 'Romanian Deadlift', weightKg: '', reps: '10', isDropSet: false },
      { exerciseName: 'Leg Extension', weightKg: '', reps: '12', isDropSet: false },
      { exerciseName: 'Lying Leg Raises', weightKg: '', reps: '15', isDropSet: false },
    ],
  },
];

const normalizeExerciseKey = (name) => (name || '').trim().replace(/\s+/g, ' ').toLowerCase();

const calcEstimated1RM = (weightKg, reps) => {
  const w = Number(weightKg) || 0;
  const r = Number(reps) || 0;
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return Math.round(w * 10) / 10;
  return Math.round(w * (1 + r / 30) * 10) / 10;
};

const getTodayLocal = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now - offset).toISOString().split('T')[0];
};

const parseLocalDateStartMs = (dateStr) => {
  if (!dateStr) return NaN;
  const [y, m, d] = String(dateStr).split('T')[0].split('-').map(Number);
  if (!y || !m || !d) return NaN;
  return new Date(y, m - 1, d).getTime();
};

export default function WorkoutTracker() {
  const [workoutDate, setWorkoutDate] = useState(getTodayLocal);
  const [splitType, setSplitType] = useState('UPPER');
  const [notes, setNotes] = useState('');

  const [sets, setSets] = useState([
    { exerciseName: '', setNumber: 1, weightKg: '', reps: '', isDropSet: false },
  ]);

  const [workouts, setWorkouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [presetNotice, setPresetNotice] = useState('');

  const [customPresets, setCustomPresets] = useState(() => {
    try {
      const saved = localStorage.getItem('ironbulk_workout_presets');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [splitFilter, setSplitFilter] = useState('ALL');
  const [exerciseQuery, setExerciseQuery] = useState('');
  const [selectedExerciseKey, setSelectedExerciseKey] = useState('');
  const [consistencyDays, setConsistencyDays] = useState(7);

  const fetchWorkouts = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await axiosClient.get('/workouts');
      setWorkouts(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load workout logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkouts();
  }, []);

  const consistencySummary = useMemo(() => {
    const todayStr = getTodayLocal();
    const endMs = parseLocalDateStartMs(todayStr);
    const dayMs = 24 * 60 * 60 * 1000;
    const startMs = endMs - (consistencyDays - 1) * dayMs;

    const inWindow = workouts.filter((w) => {
      const wMs = parseLocalDateStartMs(w.workoutDate);
      return !Number.isNaN(wMs) && wMs >= startMs && wMs <= endMs;
    });

    const totalSets = inWindow.reduce((sum, w) => sum + (w.sets?.length || 0), 0);
    const totalVolume = inWindow.reduce((sum, w) => sum + (Number(w.totalVolumeKg) || 0), 0);
    const avgSessionVolume =
      inWindow.length > 0 ? Math.round((totalVolume / inWindow.length) * 10) / 10 : 0;

    const splitBreakdown = SPLIT_OPTIONS.map((opt) => {
      const matching = inWindow.filter((w) => w.splitType === opt.value);
      const sessions = matching.length;
      const setsCount = matching.reduce((sum, w) => sum + (w.sets?.length || 0), 0);
      const volumeKg = matching.reduce((sum, w) => sum + (Number(w.totalVolumeKg) || 0), 0);
      const sharePct =
        inWindow.length > 0 ? Math.round((sessions / inWindow.length) * 100) : 0;

      return {
        value: opt.value,
        label: opt.label,
        sessions,
        setsCount,
        volumeKg,
        sharePct,
      };
    });

    const activeSplitsCount = splitBreakdown.filter((s) => s.sessions > 0).length;

    return {
      sessionsCount: inWindow.length,
      totalSets,
      totalVolume,
      avgSessionVolume,
      activeSplitsCount,
      splitBreakdown,
    };
  }, [workouts, consistencyDays]);

  const exerciseBaselines = useMemo(() => {
    const map = new Map();

    workouts.forEach((workout) => {
      workout.sets?.forEach((s) => {
        const key = normalizeExerciseKey(s.exerciseName);
        if (!key) return;

        const w = Number(s.weightKg) || 0;
        const r = Number(s.reps) || 0;
        const e1rm = calcEstimated1RM(w, r);

        if (!map.has(key)) {
          map.set(key, {
            latestWeight: w > 0 ? String(s.weightKg) : null,
            peakWeight: w,
            peak1RM: e1rm,
          });
        } else {
          const current = map.get(key);
          if (!current.latestWeight && w > 0) {
            current.latestWeight = String(s.weightKg);
          }
          if (w > current.peakWeight) current.peakWeight = w;
          if (e1rm > current.peak1RM) current.peak1RM = e1rm;
        }
      });
    });

    return map;
  }, [workouts]);

  const allPresets = [...DEFAULT_ROUTINE_PRESETS, ...customPresets];

  const handleLoadPreset = (preset) => {
    setError('');
    setSplitType(preset.splitType);

    const hydratedSets = (preset.sets || []).map((s, idx) => {
      const key = normalizeExerciseKey(s.exerciseName);
      const historicalWeight = exerciseBaselines.get(key)?.latestWeight;
      return {
        exerciseName: s.exerciseName,
        setNumber: idx + 1,
        weightKg: historicalWeight ?? (s.weightKg !== '' ? String(s.weightKg) : ''),
        reps: s.reps !== '' ? String(s.reps) : '',
        isDropSet: Boolean(s.isDropSet),
      };
    });

    setSets(
      hydratedSets.length > 0
        ? hydratedSets
        : [{ exerciseName: '', setNumber: 1, weightKg: '', reps: '', isDropSet: false }]
    );
    setPresetNotice(
      `Loaded "${preset.name}" (${hydratedSets.length} sets) with last-used weights where available.`
    );
  };

  const handleRepeatSession = (workout) => {
    setError('');
    setWorkoutDate(getTodayLocal());
    setSplitType(workout.splitType || 'UPPER');
    setNotes(workout.notes || '');

    const duplicatedSets = (workout.sets || []).map((s, idx) => ({
      exerciseName: s.exerciseName || '',
      setNumber: s.setNumber != null ? Number(s.setNumber) : idx + 1,
      weightKg: s.weightKg != null ? String(s.weightKg) : '',
      reps: s.reps != null ? String(s.reps) : '',
      isDropSet: Boolean(s.isDropSet),
    }));

    setSets(
      duplicatedSets.length > 0
        ? duplicatedSets
        : [{ exerciseName: '', setNumber: 1, weightKg: '', reps: '', isDropSet: false }]
    );
    setPresetNotice(
      `Repeated ${workout.splitType} session from ${workout.workoutDate} (${duplicatedSets.length} sets) into today's draft.`
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveCustomPreset = () => {
    const validSets = sets
      .filter((s) => s.exerciseName.trim() !== '')
      .map((s) => ({
        exerciseName: s.exerciseName.trim(),
        weightKg: s.weightKg !== '' ? String(s.weightKg) : '',
        reps: s.reps !== '' ? String(s.reps) : '',
        isDropSet: Boolean(s.isDropSet),
      }));

    if (validSets.length === 0) {
      setError('Add at least one named exercise set before saving a custom routine preset.');
      return;
    }

    setError('');
    const splitLabel = SPLIT_OPTIONS.find((opt) => opt.value === splitType)?.label || splitType;
    const newPreset = {
      id: `custom-routine-${Date.now()}`,
      name: `${splitLabel} Custom (${validSets.length} sets)`,
      splitType,
      sets: validSets,
      isCustom: true,
    };

    const updated = [...customPresets, newPreset];
    setCustomPresets(updated);
    localStorage.setItem('ironbulk_workout_presets', JSON.stringify(updated));
    setPresetNotice(`Saved "${newPreset.name}" to routine presets.`);
  };

  const handleDeleteCustomPreset = (e, presetId) => {
    e.stopPropagation();
    const updated = customPresets.filter((p) => p.id !== presetId);
    setCustomPresets(updated);
    localStorage.setItem('ironbulk_workout_presets', JSON.stringify(updated));
  };

  const availableExercises = useMemo(() => {
    const map = new Map();

    workouts.forEach((workout) => {
      workout.sets?.forEach((s) => {
        const cleanLabel = (s.exerciseName || '').trim().replace(/\s+/g, ' ');
        const key = normalizeExerciseKey(cleanLabel);
        if (!key) return;

        if (!map.has(key)) {
          map.set(key, { key, label: cleanLabel, sessionCount: 0 });
        }
      });
    });

    map.forEach((entry, key) => {
      const count = workouts.filter((w) =>
        w.sets?.some((s) => normalizeExerciseKey(s.exerciseName) === key)
      ).length;
      entry.sessionCount = count;
    });

    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [workouts]);

  useEffect(() => {
    if (availableExercises.length === 0) {
      setSelectedExerciseKey('');
      return;
    }
    const stillExists = availableExercises.some((ex) => ex.key === selectedExerciseKey);
    if (!stillExists) {
      setSelectedExerciseKey(availableExercises[0].key);
    }
  }, [availableExercises, selectedExerciseKey]);

  const exerciseProgression = useMemo(() => {
    if (!selectedExerciseKey) {
      return {
        label: '',
        topWeightKg: 0,
        best1RMKg: 0,
        bestSetVolumeKg: 0,
        totalLiftVolumeKg: 0,
        entries: [],
      };
    }

    const matchedExercise = availableExercises.find((ex) => ex.key === selectedExerciseKey);
    const label = matchedExercise?.label || selectedExerciseKey;

    const sessionsWithLift = workouts
      .map((workout) => {
        const matchingSets = (workout.sets || []).filter(
          (s) => normalizeExerciseKey(s.exerciseName) === selectedExerciseKey
        );
        if (matchingSets.length === 0) return null;

        const liftVolumeKg = matchingSets.reduce(
          (sum, s) => sum + (Number(s.weightKg) || 0) * (Number(s.reps) || 0),
          0
        );
        const topWeightKg = matchingSets.reduce(
          (max, s) => Math.max(max, Number(s.weightKg) || 0),
          0
        );
        const sessionBest1RM = matchingSets.reduce(
          (max, s) => Math.max(max, calcEstimated1RM(s.weightKg, s.reps)),
          0
        );
        const bestSet = matchingSets.reduce((best, s) => {
          const vol = (Number(s.weightKg) || 0) * (Number(s.reps) || 0);
          const bestVol = best ? (Number(best.weightKg) || 0) * (Number(best.reps) || 0) : -1;
          return vol > bestVol ? s : best;
        }, null);

        return {
          workoutId: workout.id,
          workoutDate: workout.workoutDate,
          splitType: workout.splitType,
          sets: matchingSets,
          liftVolumeKg,
          topWeightKg,
          sessionBest1RM,
          bestSet,
        };
      })
      .filter(Boolean);

    let topWeightKg = 0;
    let best1RMKg = 0;
    let bestSetVolumeKg = 0;
    let totalLiftVolumeKg = 0;

    sessionsWithLift.forEach((item) => {
      totalLiftVolumeKg += item.liftVolumeKg;
      if (item.topWeightKg > topWeightKg) topWeightKg = item.topWeightKg;
      if (item.sessionBest1RM > best1RMKg) best1RMKg = item.sessionBest1RM;
      const itemBestVol = item.bestSet
        ? (Number(item.bestSet.weightKg) || 0) * (Number(item.bestSet.reps) || 0)
        : 0;
      if (itemBestVol > bestSetVolumeKg) bestSetVolumeKg = itemBestVol;
    });

    const entries = sessionsWithLift.map((item, idx) => {
      const olderEntry = sessionsWithLift[idx + 1];
      const volumeDelta = olderEntry ? item.liftVolumeKg - olderEntry.liftVolumeKg : null;
      const weightDelta = olderEntry ? item.topWeightKg - olderEntry.topWeightKg : null;

      const olderSessions = sessionsWithLift.slice(idx + 1);
      const priorMaxWeight = olderSessions.reduce(
        (max, s) => Math.max(max, s.topWeightKg),
        0
      );
      const priorMax1RM = olderSessions.reduce(
        (max, s) => Math.max(max, s.sessionBest1RM),
        0
      );

      const enrichedSets = item.sets.map((s) => {
        const w = Number(s.weightKg) || 0;
        const e1rm = calcEstimated1RM(w, s.reps);
        const isWeightPR = olderSessions.length > 0 && w > priorMaxWeight && w > 0;
        const is1RMPR = olderSessions.length > 0 && e1rm > priorMax1RM && e1rm > 0;
        return {
          ...s,
          e1rm,
          isPR: isWeightPR || is1RMPR,
        };
      });

      return {
        ...item,
        sets: enrichedSets,
        volumeDelta,
        weightDelta,
        hasSessionPR: enrichedSets.some((s) => s.isPR),
      };
    });

    return {
      label,
      topWeightKg,
      best1RMKg,
      bestSetVolumeKg,
      totalLiftVolumeKg,
      entries,
    };
  }, [workouts, availableExercises, selectedExerciseKey]);

  const handleAddSetRow = () => {
    setPresetNotice('');
    const lastSet = sets[sets.length - 1];
    setSets([
      ...sets,
      {
        exerciseName: lastSet?.exerciseName || '',
        setNumber: lastSet ? Number(lastSet.setNumber) + 1 : 1,
        weightKg: lastSet?.weightKg || '',
        reps: '',
        isDropSet: false,
      },
    ]);
  };

  const handleDuplicateSetRow = (index) => {
    setPresetNotice('');
    const source = sets[index];
    if (!source) return;
    const next = [...sets];
    next.splice(index + 1, 0, { ...source });
    setSets(next.map((s, idx) => ({ ...s, setNumber: idx + 1 })));
  };

  const handleMoveSetRow = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sets.length) return;
    setPresetNotice('');
    const next = [...sets];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    setSets(next.map((s, idx) => ({ ...s, setNumber: idx + 1 })));
  };

  const handleRemoveSetRow = (index) => {
    if (sets.length === 1) return;
    setSets(sets.filter((_, idx) => idx !== index));
  };

  const handleSetChange = (index, field, value) => {
    setPresetNotice('');
    const updated = sets.map((set, idx) =>
      idx === index ? { ...set, [field]: value } : set
    );
    setSets(updated);
  };

  const liveSessionVolume = sets.reduce((sum, s) => {
    const w = Number(s.weightKg) || 0;
    const r = Number(s.reps) || 0;
    return sum + w * r;
  }, 0);

  const previousSameSplit = workouts.find((w) => w.splitType === splitType);
  const volumeDiff = previousSameSplit
    ? liveSessionVolume - (previousSameSplit.totalVolumeKg || 0)
    : null;

  const filteredWorkouts = useMemo(() => {
    const query = exerciseQuery.trim().toLowerCase();

    return workouts.filter((workout) => {
      const matchesSplit = splitFilter === 'ALL' || workout.splitType === splitFilter;
      if (!matchesSplit) return false;

      if (!query) return true;

      const matchesExercise = workout.sets?.some((s) =>
        s.exerciseName?.toLowerCase().includes(query)
      );
      const matchesNotes = workout.notes?.toLowerCase().includes(query);

      return matchesExercise || matchesNotes;
    });
  }, [workouts, splitFilter, exerciseQuery]);

  const filteredMetrics = useMemo(() => {
    const totalVolume = filteredWorkouts.reduce(
      (sum, w) => sum + (Number(w.totalVolumeKg) || 0),
      0
    );
    const totalSetsCount = filteredWorkouts.reduce(
      (sum, w) => sum + (w.sets?.length || 0),
      0
    );
    return {
      sessionsCount: filteredWorkouts.length,
      totalSetsCount,
      totalVolume,
    };
  }, [filteredWorkouts]);

  const hasActiveFilters = splitFilter !== 'ALL' || exerciseQuery.trim() !== '';

  const resetFilters = () => {
    setSplitFilter('ALL');
    setExerciseQuery('');
  };

  const handleExportWorkoutsCsv = () => {
    const headers = [
      'workoutDate',
      'splitType',
      'exerciseName',
      'setNumber',
      'weightKg',
      'reps',
      'isDropSet',
      'estimated1RM',
      'notes',
    ];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = [];

    filteredWorkouts.forEach((workout) => {
      (workout.sets || []).forEach((s) => {
        rows.push([
          workout.workoutDate,
          workout.splitType,
          s.exerciseName,
          s.setNumber,
          s.weightKg,
          s.reps,
          Boolean(s.isDropSet),
          calcEstimated1RM(s.weightKg, s.reps),
          workout.notes || '',
        ]);
      });
    });

    const csv = [headers.join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ironbulk-workouts-${getTodayLocal()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveWorkout = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setPresetNotice('');

    try {
      await axiosClient.post('/workouts', {
        splitType,
        workoutDate,
        notes: notes.trim() || null,
        sets: sets.map((s) => ({
          exerciseName: s.exerciseName.trim(),
          setNumber: Number(s.setNumber),
          weightKg: Number(s.weightKg),
          reps: Number(s.reps),
          isDropSet: Boolean(s.isDropSet),
        })),
      });

      setNotes('');
      setSets([
        { exerciseName: '', setNumber: 1, weightKg: '', reps: '', isDropSet: false },
      ]);
      await fetchWorkouts();
    } catch (err) {
      const apiError = err.response?.data;
      if (apiError?.validationErrors) {
        const [field, msg] = Object.entries(apiError.validationErrors)[0];
        setError(`${field}: ${msg}`);
      } else {
        setError(apiError?.message || 'Failed to save workout session');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteWorkout = async (id) => {
    try {
      await axiosClient.delete(`/workouts/${id}`);
      await fetchWorkouts();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete workout');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Workout &amp; Progressive Overload</h2>
          <p className="text-xs text-zinc-400">
            Log working sets, drop sets, estimated 1RMs, and track total tonnage per split
          </p>
        </div>

        <div className="flex items-center gap-3 bg-zinc-900 border border-zinc-800 px-4 py-2.5 rounded-2xl">
          <TrendingUp className="w-5 h-5 text-amber-500" />
          <div>
            <p className="text-[11px] uppercase text-zinc-400">Draft Session Volume</p>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white">
                {liveSessionVolume.toLocaleString()} kg
              </span>
              {previousSameSplit && liveSessionVolume > 0 && (
                <span
                  className={`text-[11px] font-medium px-1.5 py-0.5 rounded ${
                    volumeDiff >= 0
                      ? 'bg-emerald-500/10 text-emerald-400'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {volumeDiff >= 0 ? `+${volumeDiff.toFixed(1)} kg` : `${volumeDiff.toFixed(1)} kg`} vs last {splitType}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-400">
          {error}
        </div>
      )}

      {presetNotice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-400">
          {presetNotice}
        </div>
      )}

      <form
        onSubmit={handleSaveWorkout}
        className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-amber-500" />
            Log Training Session
          </h3>
          {previousSameSplit && (
            <span className="text-xs text-zinc-400">
              Last {splitType} baseline:{' '}
              <strong className="text-zinc-200">{previousSameSplit.totalVolumeKg} kg</strong>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] text-zinc-400 uppercase mb-1">Split Type</label>
            <select
              value={splitType}
              onChange={(e) => setSplitType(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
            >
              {SPLIT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 uppercase mb-1">Workout Date</label>
            <input
              type="date"
              required
              value={workoutDate}
              onChange={(e) => setWorkoutDate(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 uppercase mb-1">Session Notes (Opt)</label>
            <input
              type="text"
              placeholder="e.g. Strong chest pump, gym session"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        <div className="space-y-2 p-3 rounded-xl bg-zinc-950/80 border border-zinc-800/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-400">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>Quick-Load Routine Presets (Auto-Fills Last Logged Weights)</span>
            </div>
            <button
              type="button"
              onClick={handleSaveCustomPreset}
              className="flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 transition cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-amber-500" />
              <span>Save Draft as Preset</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {allPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleLoadPreset(preset)}
                className="group flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-amber-500/50 text-xs text-zinc-200 transition cursor-pointer"
              >
                <span className="font-medium">{preset.name}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-950 text-amber-400 font-semibold">
                  {preset.splitType}
                </span>
                <span className="text-zinc-500">({preset.sets?.length || 0} sets)</span>
                {preset.isCustom && (
                  <span
                    onClick={(e) => handleDeleteCustomPreset(e, preset.id)}
                    title="Remove custom preset"
                    className="ml-0.5 p-0.5 rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-400"
                  >
                    <X className="w-3 h-3" />
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-300 uppercase tracking-wider">
              Working Sets ({sets.length})
            </span>
            <button
              type="button"
              onClick={handleAddSetRow}
              className="flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-amber-400 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Set
            </button>
          </div>

          <div className="space-y-2.5">
            {sets.map((set, index) => {
              const w = Number(set.weightKg) || 0;
              const r = Number(set.reps) || 0;
              const e1rm = calcEstimated1RM(w, r);
              const baseline = exerciseBaselines.get(normalizeExerciseKey(set.exerciseName));
              const isNewPR =
                w > 0 &&
                r > 0 &&
                baseline &&
                (w > baseline.peakWeight || e1rm > baseline.peak1RM);

              return (
                <div
                  key={index}
                  className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-zinc-950 border border-zinc-800/80"
                >
                  <div className="col-span-12 sm:col-span-3">
                    <input
                      type="text"
                      required
                      placeholder="Exercise (e.g. Incline Press)"
                      value={set.exerciseName}
                      onChange={(e) => handleSetChange(index, 'exerciseName', e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="col-span-3 sm:col-span-1">
                    <input
                      type="number"
                      min="1"
                      required
                      title="Set Number"
                      placeholder="Set #"
                      value={set.setNumber}
                      onChange={(e) => handleSetChange(index, 'setNumber', e.target.value)}
                      className="w-full px-2 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="col-span-3 sm:col-span-2">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      required
                      placeholder="Kg"
                      value={set.weightKg}
                      onChange={(e) => handleSetChange(index, 'weightKg', e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="col-span-3 sm:col-span-2">
                    <input
                      type="number"
                      min="1"
                      required
                      placeholder="Reps"
                      value={set.reps}
                      onChange={(e) => handleSetChange(index, 'reps', e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="col-span-3 sm:col-span-2 text-xs text-zinc-400">
                    {e1rm > 0 ? (
                      <div className="flex flex-wrap items-center gap-1">
                        <span>
                          1RM: <strong className="text-zinc-200">{e1rm}kg</strong>
                        </span>
                        {isNewPR && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                            PR
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] text-zinc-600">— 1RM</span>
                    )}
                  </div>

                  <div className="col-span-12 sm:col-span-2 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => handleMoveSetRow(index, -1)}
                      disabled={index === 0}
                      title="Move set up"
                      className="p-1 text-zinc-500 hover:text-white disabled:opacity-30 transition cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveSetRow(index, 1)}
                      disabled={index === sets.length - 1}
                      title="Move set down"
                      className="p-1 text-zinc-500 hover:text-white disabled:opacity-30 transition cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateSetRow(index)}
                      title="Duplicate set"
                      className="p-1 text-zinc-500 hover:text-amber-300 transition cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <label className="flex items-center gap-1 text-[11px] text-zinc-400 cursor-pointer select-none ml-0.5">
                      <input
                        type="checkbox"
                        checked={set.isDropSet}
                        onChange={(e) => handleSetChange(index, 'isDropSet', e.target.checked)}
                        className="accent-amber-500 rounded"
                      />
                      Drop
                    </label>

                    {sets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSetRow(index)}
                        title="Remove set"
                        className="p-1 text-zinc-500 hover:text-red-400 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full sm:w-auto px-5 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{submitting ? 'Saving Workout...' : 'Save Workout Session'}</span>
        </button>
      </form>

      {/* Weekly Training Consistency & Split Balance Card */}
      <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-amber-500" />
              {consistencyDays}-Day Consistency &amp; Split Balance
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Recent session frequency, volume balance, and split distribution (click a split to filter)
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {[7, 14].map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setConsistencyDays(days)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  consistencyDays === days
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800'
                }`}
              >
                {days} Days
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <p className="text-[10px] uppercase text-zinc-500">Sessions ({consistencyDays}d)</p>
            <p className="text-base font-bold text-white mt-0.5">
              {consistencySummary.sessionsCount}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {consistencySummary.activeSplitsCount} active {consistencySummary.activeSplitsCount === 1 ? 'split' : 'splits'}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <p className="text-[10px] uppercase text-zinc-500">Working Sets</p>
            <p className="text-base font-bold text-emerald-400 mt-0.5">
              {consistencySummary.totalSets}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">Logged in window</p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <p className="text-[10px] uppercase text-zinc-500">Window Tonnage</p>
            <p className="text-base font-bold text-amber-400 mt-0.5">
              {consistencySummary.totalVolume.toLocaleString()} kg
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">Combined lift volume</p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <p className="text-[10px] uppercase text-zinc-500">Avg Session Tonnage</p>
            <p className="text-base font-bold text-white mt-0.5">
              {consistencySummary.avgSessionVolume.toLocaleString()} kg
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">Per logged session</p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {consistencySummary.splitBreakdown.map((split) => {
            const isSelected = splitFilter === split.value;
            return (
              <button
                key={split.value}
                type="button"
                onClick={() => setSplitFilter(isSelected ? 'ALL' : split.value)}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  isSelected
                    ? 'bg-amber-500/15 border-amber-500/60'
                    : 'bg-zinc-950 border-zinc-800/80 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-white">{split.label}</span>
                  <span className="text-[10px] font-semibold text-amber-400">
                    {split.sharePct}%
                  </span>
                </div>
                <p className="text-sm font-bold text-zinc-200 mt-1">
                  {split.sessions} {split.sessions === 1 ? 'sess' : 'sess'}
                </p>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  {split.setsCount} sets • {split.volumeKg.toLocaleString()} kg
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Exercise-Specific Progression Tracker */}
      <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-500" />
              Exercise Progression Tracker
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Track top load, estimated 1RM, best set volume, and session-by-session progression per lift
            </p>
          </div>

          {availableExercises.length > 0 && (
            <select
              value={selectedExerciseKey}
              onChange={(e) => setSelectedExerciseKey(e.target.value)}
              className="px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-amber-500"
            >
              {availableExercises.map((ex) => (
                <option key={ex.key} value={ex.key}>
                  {ex.label} ({ex.sessionCount} {ex.sessionCount === 1 ? 'session' : 'sessions'})
                </option>
              ))}
            </select>
          )}
        </div>

        {loading ? (
          <p className="text-sm text-zinc-400">Loading lift telemetry...</p>
        ) : availableExercises.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Log at least one workout set to start tracking exercise-specific progression.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
                <p className="text-[10px] uppercase text-zinc-500">All-Time Top Weight</p>
                <p className="text-base font-bold text-white mt-0.5">
                  {exerciseProgression.topWeightKg} kg
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
                <p className="text-[10px] uppercase text-zinc-500">Best Est. 1RM</p>
                <p className="text-base font-bold text-amber-300 mt-0.5">
                  {exerciseProgression.best1RMKg} kg
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
                <p className="text-[10px] uppercase text-zinc-500">Best Single-Set Volume</p>
                <p className="text-base font-bold text-emerald-400 mt-0.5">
                  {exerciseProgression.bestSetVolumeKg.toLocaleString()} kg
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
                <p className="text-[10px] uppercase text-zinc-500">
                  Total {exerciseProgression.label} Tonnage
                </p>
                <p className="text-base font-bold text-amber-400 mt-0.5">
                  {exerciseProgression.totalLiftVolumeKg.toLocaleString()} kg
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {exerciseProgression.entries.map((entry) => (
                <div
                  key={`${entry.workoutId}-${entry.workoutDate}`}
                  className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-white">{entry.workoutDate}</span>
                      <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-bold text-amber-400">
                        {entry.splitType}
                      </span>
                      {entry.hasSessionPR && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[10px] font-bold">
                          <Trophy className="w-3 h-3" />
                          PR SET
                        </span>
                      )}
                      <span className="text-xs text-zinc-400">
                        Lift Volume:{' '}
                        <strong className="text-zinc-200">
                          {entry.liftVolumeKg.toLocaleString()} kg
                        </strong>
                      </span>
                      {entry.volumeDelta !== null && (
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                            entry.volumeDelta >= 0
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : 'bg-red-500/10 text-red-400'
                          }`}
                        >
                          {entry.volumeDelta >= 0
                            ? `+${entry.volumeDelta.toFixed(1)} kg vol`
                            : `${entry.volumeDelta.toFixed(1)} kg vol`}
                        </span>
                      )}
                      {entry.weightDelta !== null && entry.weightDelta !== 0 && (
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                            entry.weightDelta > 0
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {entry.weightDelta > 0
                            ? `+${entry.weightDelta} kg top load`
                            : `${entry.weightDelta} kg top load`}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {entry.sets.map((s) => (
                        <span
                          key={s.id}
                          className={`px-2.5 py-1 rounded-lg bg-zinc-900 border text-xs text-zinc-200 ${
                            s.isPR ? 'border-amber-500/60' : 'border-zinc-800'
                          }`}
                        >
                          S{s.setNumber}: <strong>{s.weightKg}kg × {s.reps}</strong>
                          <span className="ml-1.5 text-[11px] text-zinc-400">
                            (~{s.e1rm}kg 1RM)
                          </span>
                          {s.isPR && (
                            <span className="ml-1.5 text-[10px] text-amber-300 font-bold">PR</span>
                          )}
                          {s.isDropSet && (
                            <span className="ml-1 text-[10px] text-amber-400 font-semibold">
                              DROP
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Workout History, Filters & Volume Comparison */}
      <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
            <Layers className="w-4 h-4 text-amber-500" />
            Logged Sessions ({filteredWorkouts.length}
            {hasActiveFilters ? ` of ${workouts.length}` : ''})
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter by exercise or note..."
                value={exerciseQuery}
                onChange={(e) => setExerciseQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <button
              type="button"
              onClick={handleExportWorkoutsCsv}
              disabled={filteredWorkouts.length === 0}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 disabled:opacity-40 border border-zinc-800 text-xs text-zinc-200 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-amber-500" />
              <span>CSV</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title="Reset filters"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 text-[11px] uppercase text-zinc-500 mr-1">
            <Filter className="w-3 h-3 text-amber-500" />
            Split:
          </span>
          <button
            type="button"
            onClick={() => setSplitFilter('ALL')}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
              splitFilter === 'ALL'
                ? 'bg-amber-500 text-zinc-950 font-semibold'
                : 'bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800'
            }`}
          >
            All
          </button>
          {SPLIT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setSplitFilter(opt.value)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                splitFilter === opt.value
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : 'bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {!loading && workouts.length > 0 && (
          <div className="grid grid-cols-3 gap-3 p-3 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <div>
              <p className="text-[10px] uppercase text-zinc-500">Matching Sessions</p>
              <p className="text-sm font-bold text-white">{filteredMetrics.sessionsCount}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-zinc-500">Total Working Sets</p>
              <p className="text-sm font-bold text-white">{filteredMetrics.totalSetsCount}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-zinc-500">Combined Tonnage</p>
              <p className="text-sm font-bold text-amber-400">
                {filteredMetrics.totalVolume.toLocaleString()} kg
              </p>
            </div>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-zinc-400">Loading workout history...</p>
        ) : filteredWorkouts.length === 0 ? (
          <p className="text-sm text-zinc-500">
            {workouts.length === 0
              ? 'No workouts logged yet. Log your first session above to start tracking progressive overload!'
              : 'No logged sessions match your current split or exercise filter.'}
          </p>
        ) : (
          <div className="space-y-3">
            {filteredWorkouts.map((workout) => {
              const fullIdx = workouts.findIndex((w) => w.id === workout.id);
              const olderSameSplit = workouts
                .slice(fullIdx + 1)
                .find((w) => w.splitType === workout.splitType);
              const overloadDelta = olderSameSplit
                ? (workout.totalVolumeKg || 0) - (olderSameSplit.totalVolumeKg || 0)
                : null;

              return (
                <div
                  key={workout.id}
                  className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-400 text-xs font-bold tracking-wide">
                        {workout.splitType}
                      </span>
                      <span className="text-xs text-zinc-400 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {workout.workoutDate}
                      </span>
                      <span className="text-xs font-semibold text-white">
                        Total Volume: {(workout.totalVolumeKg || 0).toLocaleString()} kg
                      </span>
                      {overloadDelta !== null && (
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                            overloadDelta >= 0
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : 'bg-red-500/10 text-red-400'
                          }`}
                        >
                          {overloadDelta >= 0
                            ? `+${overloadDelta.toFixed(1)} kg overload`
                            : `${overloadDelta.toFixed(1)} kg`}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleRepeatSession(workout)}
                        title="Repeat this session into today's draft"
                        className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:text-amber-300 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-amber-500" />
                        <span>Repeat</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteWorkout(workout.id)}
                        title="Delete workout session"
                        className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {workout.notes && <p className="text-xs text-zinc-400 italic">{workout.notes}</p>}

                  {workout.sets && workout.sets.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {workout.sets.map((s) => {
                        const e1rm = calcEstimated1RM(s.weightKg, s.reps);
                        return (
                          <span
                            key={s.id}
                            className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-200"
                          >
                            <strong>{s.exerciseName}</strong> · S{s.setNumber}: {s.weightKg}kg × {s.reps}
                            {e1rm > 0 && (
                              <span className="ml-1.5 text-[11px] text-zinc-400">
                                (~{e1rm}kg 1RM)
                              </span>
                            )}
                            {s.isDropSet && (
                              <span className="ml-1 text-[10px] text-amber-400 font-semibold">
                                DROP
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}