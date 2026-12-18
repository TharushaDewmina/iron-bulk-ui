import { useState, useEffect, useMemo } from 'react';
import {
  Flame,
  Beef,
  Calendar,
  PlusCircle,
  Trash2,
  Zap,
  BookmarkPlus,
  X,
  TrendingUp,
  Scale,
  Gauge,
  Download,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';

const DEFAULT_PRESETS = [
  { id: 'rice', foodName: 'Cooked White Rice', grams: 300, calories: 390, proteinG: 8, carbsG: 84, fatsG: 1 },
  { id: 'chicken', foodName: 'Cooked Chicken Breast', grams: 150, calories: 248, proteinG: 46, carbsG: 0, fatsG: 5.4 },
  { id: 'dhal', foodName: 'Dhal Curry', grams: 150, calories: 175, proteinG: 9, carbsG: 24, fatsG: 4.5 },
  { id: 'eggs', foodName: 'Fried Eggs (2 Large)', grams: 110, calories: 195, proteinG: 12.6, carbsG: 1, fatsG: 15 },
  { id: 'oats', foodName: 'Oats + Samaposha Bowl', grams: 100, calories: 385, proteinG: 14, carbsG: 63, fatsG: 8 },
  { id: 'crackers', foodName: 'Cream Crackers + Butter', grams: 60, calories: 295, proteinG: 4.5, carbsG: 36, fatsG: 14.5 },
];

const PACE_TARGETS = [
  { kgPerWeek: 0.25, label: '+0.25 kg/wk (Lean)', impliedDailySurplus: 350 },
  { kgPerWeek: 0.35, label: '+0.35 kg/wk (Steady)', impliedDailySurplus: 500 },
  { kgPerWeek: 0.5, label: '+0.50 kg/wk (Fast)', impliedDailySurplus: 700 },
];

const formatLocalDate = (dateObj) => {
  const offset = dateObj.getTimezoneOffset() * 60000;
  return new Date(dateObj - offset).toISOString().split('T')[0];
};

const buildDateRangeEndingAt = (endDateStr, daysCount) => {
  const [y, m, d] = endDateStr.split('-').map(Number);
  const anchor = new Date(y, (m || 1) - 1, d || 1);
  const dates = [];
  for (let i = daysCount - 1; i >= 0; i -= 1) {
    const dt = new Date(anchor);
    dt.setDate(anchor.getDate() - i);
    dates.push(formatLocalDate(dt));
  }
  return dates;
};

export default function MacroDashboard() {
  const { user } = useAuth();

  const [selectedDate, setSelectedDate] = useState(() => formatLocalDate(new Date()));
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [presetNotice, setPresetNotice] = useState('');

  const [trendDays, setTrendDays] = useState(7);
  const [targetWeeklyGainKg, setTargetWeeklyGainKg] = useState(0.35);
  const [trendRows, setTrendRows] = useState([]);
  const [trendLoading, setTrendLoading] = useState(false);

  const [customPresets, setCustomPresets] = useState(() => {
    try {
      const saved = localStorage.getItem('ironbulk_custom_presets');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [activePresetBase, setActivePresetBase] = useState(null);

  const [mealForm, setMealForm] = useState({
    foodName: '',
    grams: '',
    calories: '',
    proteinG: '',
    carbsG: '',
    fatsG: '',
  });

  const fetchDailyMeals = async (date) => {
    setLoading(true);
    setError('');
    try {
      const { data } = await axiosClient.get(`/meals?date=${date}`);
      setSummary(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load daily macros');
    } finally {
      setLoading(false);
    }
  };

  const fetchTrendOverview = async (endDate, windowSize) => {
    setTrendLoading(true);
    try {
      const dates = buildDateRangeEndingAt(endDate, windowSize);
      const [mealResponses, weightsResponse] = await Promise.all([
        Promise.all(
          dates.map((d) =>
            axiosClient
              .get(`/meals?date=${d}`)
              .then((res) => ({ date: d, data: res.data }))
              .catch(() => ({ date: d, data: null }))
          )
        ),
        axiosClient.get('/weights').catch(() => ({ data: [] })),
      ]);

      const weightByDate = new Map();
      (weightsResponse.data || []).forEach((w) => {
        if (w?.logDate != null && w?.weightKg != null) {
          weightByDate.set(w.logDate, Number(w.weightKg));
        }
      });

      const merged = mealResponses.map(({ date, data }) => {
        const calories = Number(data?.totalCalories || 0);
        const proteinG = Number(data?.totalProteinG ?? data?.totalProtein ?? 0);
        const carbsG = Number(data?.totalCarbsG ?? data?.totalCarbs ?? 0);
        const fatsG = Number(data?.totalFatsG ?? data?.totalFats ?? 0);
        const mealsCount = data?.meals?.length || 0;
        const weightKg = weightByDate.has(date) ? weightByDate.get(date) : null;

        return {
          date,
          calories,
          proteinG,
          carbsG,
          fatsG,
          mealsCount,
          weightKg,
        };
      });

      setTrendRows(merged);
    } finally {
      setTrendLoading(false);
    }
  };

  useEffect(() => {
    fetchDailyMeals(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    fetchTrendOverview(selectedDate, trendDays);
  }, [selectedDate, trendDays]);

  const roundOne = (val) => Math.round(val * 10) / 10;

  const handleSelectPreset = (preset) => {
    setPresetNotice('');
    setActivePresetBase({
      grams: preset.grams,
      calories: preset.calories,
      proteinG: preset.proteinG,
      carbsG: preset.carbsG,
      fatsG: preset.fatsG,
    });
    setMealForm({
      foodName: preset.foodName,
      grams: String(preset.grams),
      calories: String(preset.calories),
      proteinG: String(preset.proteinG),
      carbsG: String(preset.carbsG),
      fatsG: String(preset.fatsG),
    });
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setPresetNotice('');

    if (name === 'grams' && activePresetBase && Number(value) > 0) {
      const ratio = Number(value) / activePresetBase.grams;
      setMealForm({
        ...mealForm,
        grams: value,
        calories: String(Math.round(activePresetBase.calories * ratio)),
        proteinG: String(roundOne(activePresetBase.proteinG * ratio)),
        carbsG: String(roundOne(activePresetBase.carbsG * ratio)),
        fatsG: String(roundOne(activePresetBase.fatsG * ratio)),
      });
      return;
    }

    if (name !== 'grams') {
      setActivePresetBase(null);
    }

    setMealForm({ ...mealForm, [name]: value });
  };

  const handleSaveCustomPreset = () => {
    if (!mealForm.foodName.trim() || !mealForm.grams || mealForm.calories === '' || mealForm.proteinG === '') {
      setError('Fill in Food Name, Grams, Calories, and Protein before saving a preset.');
      return;
    }

    setError('');
    const newPreset = {
      id: `custom-${Date.now()}`,
      foodName: mealForm.foodName.trim(),
      grams: Number(mealForm.grams),
      calories: Number(mealForm.calories),
      proteinG: Number(mealForm.proteinG),
      carbsG: Number(mealForm.carbsG || 0),
      fatsG: Number(mealForm.fatsG || 0),
      isCustom: true,
    };

    const updated = [...customPresets, newPreset];
    setCustomPresets(updated);
    localStorage.setItem('ironbulk_custom_presets', JSON.stringify(updated));
    setPresetNotice(`Saved "${newPreset.foodName}" (${newPreset.grams}g) to quick presets.`);
  };

  const handleDeleteCustomPreset = (e, presetId) => {
    e.stopPropagation();
    const updated = customPresets.filter((p) => p.id !== presetId);
    setCustomPresets(updated);
    localStorage.setItem('ironbulk_custom_presets', JSON.stringify(updated));
  };

  const handleAddMeal = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setPresetNotice('');

    try {
      await axiosClient.post('/meals', {
        logDate: selectedDate,
        foodName: mealForm.foodName,
        grams: Number(mealForm.grams),
        calories: Number(mealForm.calories),
        proteinG: Number(mealForm.proteinG),
        carbsG: Number(mealForm.carbsG || 0),
        fatsG: Number(mealForm.fatsG || 0),
      });

      setActivePresetBase(null);
      setMealForm({
        foodName: '',
        grams: '',
        calories: '',
        proteinG: '',
        carbsG: '',
        fatsG: '',
      });
      await Promise.all([
        fetchDailyMeals(selectedDate),
        fetchTrendOverview(selectedDate, trendDays),
      ]);
    } catch (err) {
      const apiError = err.response?.data;
      if (apiError?.validationErrors) {
        const [field, msg] = Object.entries(apiError.validationErrors)[0];
        setError(`${field}: ${msg}`);
      } else {
        setError(apiError?.message || 'Failed to log meal');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteMeal = async (mealId) => {
    try {
      await axiosClient.delete(`/meals/${mealId}`);
      await Promise.all([
        fetchDailyMeals(selectedDate),
        fetchTrendOverview(selectedDate, trendDays),
      ]);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete meal');
    }
  };

  const handleExportTrendsCsv = () => {
    const headers = ['date', 'calories', 'proteinG', 'carbsG', 'fatsG', 'mealsCount', 'weightKg'];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...trendRows.map((row) =>
        [
          row.date,
          row.calories,
          row.proteinG,
          row.carbsG,
          row.fatsG,
          row.mealsCount,
          row.weightKg ?? '',
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ironbulk-macros-${trendDays}d-${selectedDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const calorieGoal = user?.dailyCalorieTarget || 3000;
  const proteinGoal = user?.dailyProteinTarget || 120;

  const consumedCalories = summary?.totalCalories || 0;
  const consumedProtein = summary?.totalProteinG ?? summary?.totalProtein ?? 0;

  const caloriePercent = Math.min(100, Math.round((consumedCalories / calorieGoal) * 100));
  const proteinPercent = Math.min(100, Math.round((consumedProtein / proteinGoal) * 100));

  const trendMetrics = useMemo(() => {
    if (trendRows.length === 0) {
      return {
        avgCalories: 0,
        avgProtein: 0,
        goalHitDays: 0,
        loggedDays: 0,
        weightDelta: null,
        latestWeight: null,
        actualWeeklyPaceKg: null,
      };
    }

    const loggedRows = trendRows.filter((r) => r.mealsCount > 0 || r.calories > 0);
    const totalCal = trendRows.reduce((sum, r) => sum + r.calories, 0);
    const totalPro = trendRows.reduce((sum, r) => sum + r.proteinG, 0);
    const goalHitDays = trendRows.filter(
      (r) => r.calories >= calorieGoal && r.proteinG >= proteinGoal
    ).length;

    const weightsInWindow = trendRows.filter((r) => r.weightKg !== null);
    const firstWeight =
      weightsInWindow.length > 0 ? weightsInWindow[0].weightKg : null;
    const latestWeight =
      weightsInWindow.length > 0
        ? weightsInWindow[weightsInWindow.length - 1].weightKg
        : null;
    const weightDelta =
      firstWeight !== null && latestWeight !== null && weightsInWindow.length > 1
        ? roundOne(latestWeight - firstWeight)
        : null;

    const actualWeeklyPaceKg =
      weightDelta !== null ? roundOne((weightDelta / trendDays) * 7) : null;

    return {
      avgCalories: Math.round(totalCal / trendRows.length),
      avgProtein: roundOne(totalPro / trendRows.length),
      goalHitDays,
      loggedDays: loggedRows.length,
      weightDelta,
      latestWeight,
      actualWeeklyPaceKg,
    };
  }, [trendRows, calorieGoal, proteinGoal, trendDays]);

  const paceCoach = useMemo(() => {
    const selectedPaceObj =
      PACE_TARGETS.find((p) => p.kgPerWeek === targetWeeklyGainKg) || PACE_TARGETS[1];
    const targetPeriodGainKg = roundOne((targetWeeklyGainKg / 7) * trendDays);
    const calorieGapVsGoal = trendMetrics.avgCalories - calorieGoal;

    let paceStatusLabel = 'Awaiting Scale Data';
    let paceToneClass = 'bg-zinc-900 text-zinc-400 border-zinc-800';
    let paceSummary = `Log at least 2 scale weights in the ${trendDays}-day window to measure actual gain pace against ${targetWeeklyGainKg} kg/wk.`;

    if (trendMetrics.actualWeeklyPaceKg !== null) {
      const diffFromTarget = roundOne(trendMetrics.actualWeeklyPaceKg - targetWeeklyGainKg);
      if (trendMetrics.actualWeeklyPaceKg < targetWeeklyGainKg * 0.6) {
        paceStatusLabel = 'Below Target Pace';
        paceToneClass = 'bg-amber-500/15 text-amber-300 border-amber-500/30';
        paceSummary = `Actual pace is ${trendMetrics.actualWeeklyPaceKg >= 0 ? '+' : ''}${trendMetrics.actualWeeklyPaceKg} kg/wk vs ${targetWeeklyGainKg} kg/wk target (${diffFromTarget >= 0 ? '+' : ''}${diffFromTarget} kg/wk). Consider adding ~150–250 kcal/day if sustained.`;
      } else if (trendMetrics.actualWeeklyPaceKg > targetWeeklyGainKg * 1.45) {
        paceStatusLabel = 'Fast Gain Pace';
        paceToneClass = 'bg-orange-500/15 text-orange-300 border-orange-500/30';
        paceSummary = `Actual pace is ${trendMetrics.actualWeeklyPaceKg >= 0 ? '+' : ''}${trendMetrics.actualWeeklyPaceKg} kg/wk vs ${targetWeeklyGainKg} kg/wk target. Watch water/fat creep and trim calories slightly if needed.`;
      } else {
        paceStatusLabel = 'On Surplus Pace';
        paceToneClass = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
        paceSummary = `Actual pace (${trendMetrics.actualWeeklyPaceKg >= 0 ? '+' : ''}${trendMetrics.actualWeeklyPaceKg} kg/wk) tracks right inside your ${targetWeeklyGainKg} kg/wk bulking band.`;
      }
    }

    return {
      selectedPaceObj,
      targetPeriodGainKg,
      calorieGapVsGoal,
      paceStatusLabel,
      paceToneClass,
      paceSummary,
    };
  }, [targetWeeklyGainKg, trendDays, trendMetrics, calorieGoal]);

  const allPresets = [...DEFAULT_PRESETS, ...customPresets];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Daily Macro Telemetry</h2>
          <p className="text-xs text-zinc-400">Track weighed intake against your bulking target</p>
        </div>

        <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 px-3 py-2 rounded-xl">
          <Calendar className="w-4 h-4 text-amber-500" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="bg-transparent text-sm text-white focus:outline-none"
          />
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Flame className="w-5 h-5 text-amber-500" />
              <span className="text-sm font-medium text-zinc-300">Calories</span>
            </div>
            <span className="text-xs text-zinc-400">
              {consumedCalories} / {calorieGoal} kcal ({caloriePercent}%)
            </span>
          </div>
          <div className="w-full h-3 bg-zinc-950 rounded-full overflow-hidden border border-zinc-800">
            <div
              className="h-full bg-amber-500 transition-all duration-300"
              style={{ width: `${caloriePercent}%` }}
            />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Beef className="w-5 h-5 text-emerald-400" />
              <span className="text-sm font-medium text-zinc-300">Protein</span>
            </div>
            <span className="text-xs text-zinc-400">
              {consumedProtein}g / {proteinGoal}g ({proteinPercent}%)
            </span>
          </div>
          <div className="w-full h-3 bg-zinc-950 rounded-full overflow-hidden border border-zinc-800">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${proteinPercent}%` }}
            />
          </div>
        </div>
      </div>

      <form
        onSubmit={handleAddMeal}
        className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider">
            Log Weighed Food
          </h3>
          {activePresetBase && (
            <span className="text-[11px] text-amber-400">
              Auto-scaling macros from {activePresetBase.grams}g preset
            </span>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-400">
            <Zap className="w-3.5 h-3.5 text-amber-500" />
            <span>Quick-Add Staples (Click to Fill &amp; Scale Grams)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {allPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className="group flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 hover:border-amber-500/50 text-xs text-zinc-200 transition cursor-pointer"
              >
                <span className="font-medium">{preset.foodName}</span>
                <span className="text-zinc-500">
                  {preset.grams}g • {preset.calories} kcal
                </span>
                {preset.isCustom && (
                  <span
                    onClick={(e) => handleDeleteCustomPreset(e, preset.id)}
                    title="Remove custom preset"
                    className="ml-1 p-0.5 rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-400"
                  >
                    <X className="w-3 h-3" />
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3">
          <div className="md:col-span-2">
            <label className="block text-[11px] text-zinc-400 uppercase mb-1">Food Name</label>
            <input
              type="text"
              name="foodName"
              required
              placeholder="Cooked White Rice"
              value={mealForm.foodName}
              onChange={handleInputChange}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 uppercase mb-1">Grams (g)</label>
            <input
              type="number"
              name="grams"
              min="1"
              required
              placeholder="300"
              value={mealForm.grams}
              onChange={handleInputChange}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 uppercase mb-1">Calories</label>
            <input
              type="number"
              name="calories"
              min="0"
              required
              placeholder="390"
              value={mealForm.calories}
              onChange={handleInputChange}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 uppercase mb-1">Protein (g)</label>
            <input
              type="number"
              step="0.1"
              name="proteinG"
              min="0"
              required
              placeholder="8"
              value={mealForm.proteinG}
              onChange={handleInputChange}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 px-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{submitting ? 'Saving...' : 'Add'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 items-end">
          <div>
            <label className="block text-[11px] text-zinc-400 uppercase mb-1">Carbs (g) - Opt</label>
            <input
              type="number"
              step="0.1"
              name="carbsG"
              min="0"
              placeholder="84"
              value={mealForm.carbsG}
              onChange={handleInputChange}
              className="w-full px-3 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label className="block text-[11px] text-zinc-400 uppercase mb-1">Fats (g) - Opt</label>
            <input
              type="number"
              step="0.1"
              name="fatsG"
              min="0"
              placeholder="1"
              value={mealForm.fatsG}
              onChange={handleInputChange}
              className="w-full px-3 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div className="col-span-2 flex sm:justify-end">
            <button
              type="button"
              onClick={handleSaveCustomPreset}
              className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 flex items-center gap-1.5 transition cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-amber-500" />
              <span>Save Current as Preset</span>
            </button>
          </div>
        </div>
      </form>

      <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800">
        <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">
          Logged Meals ({summary?.meals?.length || 0})
        </h3>

        {loading ? (
          <p className="text-sm text-zinc-400">Loading meals...</p>
        ) : !summary?.meals || summary.meals.length === 0 ? (
          <p className="text-sm text-zinc-500">No meals logged for {selectedDate} yet.</p>
        ) : (
          <div className="divide-y divide-zinc-800">
            {summary.meals.map((meal) => (
              <div key={meal.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-white">
                    {meal.foodName} <span className="text-xs text-zinc-400">({meal.grams}g)</span>
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {meal.calories} kcal • {meal.proteinG}g P • {meal.carbsG}g C • {meal.fatsG}g F
                  </p>
                </div>

                <button
                  onClick={() => handleDeleteMeal(meal.id)}
                  title="Delete meal"
                  className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
              <Gauge className="w-4 h-4 text-amber-500" />
              Bulk Surplus &amp; Pace Calculator
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Compare your {trendDays}-day calorie average and scale shift against a target weekly gain rate
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {PACE_TARGETS.map((pace) => (
              <button
                key={pace.kgPerWeek}
                type="button"
                onClick={() => setTargetWeeklyGainKg(pace.kgPerWeek)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  targetWeeklyGainKg === pace.kgPerWeek
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800'
                }`}
              >
                {pace.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <p className="text-[10px] uppercase text-zinc-500">Target {trendDays}-Day Gain</p>
            <p className="text-base font-bold text-white mt-0.5">+{paceCoach.targetPeriodGainKg} kg</p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Est. ~{paceCoach.selectedPaceObj.impliedDailySurplus} kcal/day surplus band
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <p className="text-[10px] uppercase text-zinc-500">Avg Intake vs Calorie Target</p>
            <p
              className={`text-base font-bold mt-0.5 ${
                paceCoach.calorieGapVsGoal >= 0 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {paceCoach.calorieGapVsGoal >= 0 ? '+' : ''}
              {paceCoach.calorieGapVsGoal.toLocaleString()} kcal/day
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Avg {trendMetrics.avgCalories.toLocaleString()} vs {calorieGoal.toLocaleString()} kcal target
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <p className="text-[10px] uppercase text-zinc-500">Measured Weekly Pace</p>
            <p className="text-base font-bold text-white mt-0.5">
              {trendMetrics.actualWeeklyPaceKg !== null
                ? `${trendMetrics.actualWeeklyPaceKg >= 0 ? '+' : ''}${trendMetrics.actualWeeklyPaceKg} kg/wk`
                : '--'}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {trendMetrics.weightDelta !== null
                ? `${trendMetrics.weightDelta >= 0 ? '+' : ''}${trendMetrics.weightDelta.toFixed(1)} kg across ${trendDays}d`
                : 'Needs 2+ weight logs'}
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="text-xs text-zinc-300">{paceCoach.paceSummary}</p>
          <span
            className={`self-start sm:self-center shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${paceCoach.paceToneClass}`}
          >
            {paceCoach.paceStatusLabel}
          </span>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-amber-500" />
              {trendDays}-Day Macro &amp; Body Weight Trend
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Rolling intake consistency and scale weight shift ending {selectedDate}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportTrendsCsv}
              disabled={trendRows.length === 0}
              className="px-3 py-1 rounded-lg text-xs font-medium bg-zinc-950 hover:bg-zinc-800 disabled:opacity-40 border border-zinc-800 text-zinc-200 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-amber-500" />
              <span>CSV</span>
            </button>
            {[7, 14].map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setTrendDays(days)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  trendDays === days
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
            <p className="text-[10px] uppercase text-zinc-500">Avg Daily Calories</p>
            <p className="text-base font-bold text-amber-400 mt-0.5">
              {trendMetrics.avgCalories.toLocaleString()} kcal
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">Target: {calorieGoal} kcal</p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <p className="text-[10px] uppercase text-zinc-500">Avg Daily Protein</p>
            <p className="text-base font-bold text-emerald-400 mt-0.5">
              {trendMetrics.avgProtein}g
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">Target: {proteinGoal}g</p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <p className="text-[10px] uppercase text-zinc-500">Full Target Days</p>
            <p className="text-base font-bold text-white mt-0.5">
              {trendMetrics.goalHitDays} / {trendDays}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {trendMetrics.loggedDays} {trendMetrics.loggedDays === 1 ? 'day' : 'days'} with meals
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <div className="flex items-center justify-between">
              <p className="text-[10px] uppercase text-zinc-500">Window Weight Delta</p>
              <Scale className="w-3.5 h-3.5 text-amber-500" />
            </div>
            <p
              className={`text-base font-bold mt-0.5 ${
                trendMetrics.weightDelta === null
                  ? 'text-white'
                  : trendMetrics.weightDelta >= 0
                  ? 'text-emerald-400'
                  : 'text-amber-400'
              }`}
            >
              {trendMetrics.weightDelta === null
                ? trendMetrics.latestWeight !== null
                  ? `${trendMetrics.latestWeight} kg`
                  : '--'
                : `${trendMetrics.weightDelta >= 0 ? '+' : ''}${trendMetrics.weightDelta.toFixed(1)} kg`}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {trendMetrics.latestWeight !== null
                ? `Latest: ${trendMetrics.latestWeight} kg`
                : 'No weights in window'}
            </p>
          </div>
        </div>

        {trendLoading ? (
          <p className="text-sm text-zinc-400">Aggregating {trendDays}-day macro &amp; weight trend...</p>
        ) : (
          <div className="divide-y divide-zinc-800/80 rounded-xl bg-zinc-950 border border-zinc-800/80 px-3.5">
            {[...trendRows].reverse().map((row) => {
              const hitTargets = row.calories >= calorieGoal && row.proteinG >= proteinGoal;
              return (
                <div
                  key={row.date}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-white">{row.date}</span>
                    {row.calories > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                          hitTargets
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                        }`}
                      >
                        {hitTargets ? 'Target Met' : `${Math.round((row.calories / calorieGoal) * 100)}% kcal`}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-zinc-300">
                    <span>
                      <strong className="text-amber-400">{row.calories.toLocaleString()}</strong> kcal
                    </span>
                    <span>
                      <strong className="text-emerald-400">{row.proteinG}g</strong> P
                    </span>
                    <span className="text-zinc-500">
                      {row.carbsG}g C • {row.fatsG}g F
                    </span>
                    <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-white font-medium">
                      {row.weightKg !== null ? `${row.weightKg} kg` : '— kg'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}