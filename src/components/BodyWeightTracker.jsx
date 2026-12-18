import { useState, useEffect, useMemo } from 'react';
import {
  Scale,
  TrendingUp,
  Calendar,
  Trash2,
  CheckCircle2,
  Activity,
  Gauge,
  Download,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';

export default function BodyWeightTracker() {
  const getTodayLocal = () => {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now - offset).toISOString().split('T')[0];
  };

  const [logDate, setLogDate] = useState(getTodayLocal);
  const [weightKg, setWeightKg] = useState('');
  const [notes, setNotes] = useState('');

  // Chronological ascending list from backend (oldest -> newest) for chart rendering
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const fetchWeights = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await axiosClient.get('/weights');
      setEntries(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load body weight logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWeights();
  }, []);

  const handleSaveWeight = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      await axiosClient.post('/weights', {
        logDate,
        weightKg: Number(weightKg),
        notes: notes.trim() || null,
      });

      setWeightKg('');
      setNotes('');
      await fetchWeights();
    } catch (err) {
      const apiError = err.response?.data;
      if (apiError?.validationErrors) {
        const [field, msg] = Object.entries(apiError.validationErrors)[0];
        setError(`${field}: ${msg}`);
      } else {
        setError(apiError?.message || 'Failed to save weight entry');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteWeight = async (id) => {
    try {
      await axiosClient.delete(`/weights/${id}`);
      await fetchWeights();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete weight entry');
    }
  };

  const orderedEntries = useMemo(() => {
    return [...entries].sort((a, b) =>
      String(a.logDate || '').localeCompare(String(b.logDate || ''))
    );
  }, [entries]);

  const roundOne = (val) => Math.round(val * 10) / 10;

  const latestEntry = orderedEntries.length > 0 ? orderedEntries[orderedEntries.length - 1] : null;
  const firstEntry = orderedEntries.length > 0 ? orderedEntries[0] : null;
  const totalDelta =
    latestEntry && firstEntry ? latestEntry.weightKg - firstEntry.weightKg : null;

  const rollingTrend = useMemo(() => {
    if (orderedEntries.length === 0) {
      return {
        sevenDayAvg: null,
        fourteenDayAvg: null,
        latestVsSevenAvg: null,
        rollingWindowDelta: null,
        statusLabel: 'Building Baseline',
        statusTone: 'bg-zinc-900 text-zinc-400 border-zinc-800',
        guidance: 'Log your morning weight to start computing rolling averages.',
      };
    }

    const lastSeven = orderedEntries.slice(-7);
    const sevenDayAvg = roundOne(
      lastSeven.reduce((acc, item) => acc + Number(item.weightKg || 0), 0) / lastSeven.length
    );

    const lastFourteen = orderedEntries.slice(-14);
    const fourteenDayAvg = roundOne(
      lastFourteen.reduce((acc, item) => acc + Number(item.weightKg || 0), 0) /
        lastFourteen.length
    );

    const latestVsSevenAvg =
      latestEntry !== null ? roundOne(Number(latestEntry.weightKg) - sevenDayAvg) : null;

    const priorSeven = orderedEntries.slice(-14, -7);
    const priorSevenAvg =
      priorSeven.length > 0
        ? roundOne(
            priorSeven.reduce((acc, item) => acc + Number(item.weightKg || 0), 0) /
              priorSeven.length
          )
        : null;

    const rollingWindowDelta =
      priorSevenAvg !== null ? roundOne(sevenDayAvg - priorSevenAvg) : null;

    let statusLabel = 'Building Baseline';
    let statusTone = 'bg-zinc-900 text-zinc-400 border-zinc-800';
    let guidance = `7-log rolling average is ${sevenDayAvg.toFixed(1)} kg across ${lastSeven.length} ${
      lastSeven.length === 1 ? 'entry' : 'entries'
    }. Log 8+ entries to compare against the prior 7-log window.`;

    if (rollingWindowDelta !== null) {
      if (rollingWindowDelta >= 0.15) {
        statusLabel = 'Trending Up';
        statusTone = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
        guidance = `7-log rolling average rose +${rollingWindowDelta.toFixed(1)} kg vs the prior 7-log window (${priorSevenAvg.toFixed(1)} kg -> ${sevenDayAvg.toFixed(1)} kg).`;
      } else if (rollingWindowDelta <= -0.15) {
        statusLabel = 'Trending Down';
        statusTone = 'bg-amber-500/15 text-amber-300 border-amber-500/30';
        guidance = `7-log rolling average shifted ${rollingWindowDelta.toFixed(1)} kg vs the prior 7-log window (${priorSevenAvg.toFixed(1)} kg -> ${sevenDayAvg.toFixed(1)} kg).`;
      } else {
        statusLabel = 'Steady / Holding';
        statusTone = 'bg-sky-500/15 text-sky-300 border-sky-500/30';
        guidance = `7-log rolling average is holding steady (${rollingWindowDelta >= 0 ? '+' : ''}${rollingWindowDelta.toFixed(1)} kg vs prior window at ${priorSevenAvg.toFixed(1)} kg).`;
      }
    }

    return {
      sevenDayAvg,
      fourteenDayAvg,
      latestVsSevenAvg,
      rollingWindowDelta,
      statusLabel,
      statusTone,
      guidance,
    };
  }, [orderedEntries, latestEntry]);

  const handleExportWeightsJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      module: 'body-weight-telemetry',
      totalEntries: orderedEntries.length,
      rollingTrend,
      entries: orderedEntries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ironbulk-weights-${getTodayLocal()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // SVG chart dimensions & coordinate mapping (raw weight + 7-log rolling overlay)
  const svgWidth = 640;
  const svgHeight = 200;
  const padX = 42;
  const padY = 24;

  const { chartPoints, polylinePoints, rollingPolylinePoints, areaPoints } = useMemo(() => {
    if (orderedEntries.length === 0) {
      return {
        chartPoints: [],
        polylinePoints: '',
        rollingPolylinePoints: '',
        areaPoints: '',
      };
    }

    const rollingSeries = orderedEntries.map((_, idx) => {
      const slice = orderedEntries.slice(Math.max(0, idx - 6), idx + 1);
      const avg =
        slice.reduce((sum, item) => sum + Number(item.weightKg || 0), 0) / slice.length;
      return roundOne(avg);
    });

    const allVals = [
      ...orderedEntries.map((e) => Number(e.weightKg || 0)),
      ...rollingSeries,
    ];
    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const minW = rawMin - 0.5;
    const maxW = rawMax === rawMin ? rawMax + 0.5 : rawMax + 0.5;

    const toY = (val) => {
      const ratio = (val - minW) / (maxW - minW);
      return svgHeight - padY - ratio * (svgHeight - padY * 2);
    };

    const points = orderedEntries.map((entry, idx) => {
      const x =
        orderedEntries.length === 1
          ? svgWidth / 2
          : padX + (idx / (orderedEntries.length - 1)) * (svgWidth - padX * 2);
      const y = toY(Number(entry.weightKg || 0));
      const rollingAvg = rollingSeries[idx];
      const rollingY = toY(rollingAvg);
      return { ...entry, x, y, rollingAvg, rollingY };
    });

    const line = points.map((p) => `${p.x},${p.y}`).join(' ');
    const rollingLine = points.map((p) => `${p.x},${p.rollingY}`).join(' ');
    const area =
      points.length > 1
        ? `${points[0].x},${svgHeight - padY} ${line} ${points[points.length - 1].x},${svgHeight - padY}`
        : '';

    return {
      chartPoints: points,
      polylinePoints: line,
      rollingPolylinePoints: rollingLine,
      areaPoints: area,
    };
  }, [orderedEntries]);

  const reversedEntries = [...orderedEntries].reverse();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Body Weight Telemetry & Bulking Trend</h2>
          <p className="text-xs text-zinc-400">
            Log fasted morning weight to monitor real surplus gain and smooth water swings
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportWeightsJson}
          disabled={orderedEntries.length === 0}
          className="self-start sm:self-auto px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 border border-zinc-800 text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-amber-500" />
          <span>Export JSON</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-400">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-1">
            <span>LATEST SCALE WEIGHT</span>
            <Scale className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-white">
            {latestEntry ? `${latestEntry.weightKg} kg` : '--'}
          </p>
          <p className="text-[11px] text-zinc-500 mt-0.5">
            {latestEntry ? `Recorded ${latestEntry.logDate}` : 'No entries logged yet'}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-1">
            <span>7-LOG ROLLING AVG</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-white">
            {rollingTrend.sevenDayAvg !== null
              ? `${rollingTrend.sevenDayAvg.toFixed(1)} kg`
              : '--'}
          </p>
          <p className="text-[11px] text-zinc-500 mt-0.5">
            Smooths daily glycogen & water shifts
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-1">
            <span>NET CHANGE (FIRST → LATEST)</span>
            <TrendingUp className="w-4 h-4 text-amber-500" />
          </div>
          <p
            className={`text-2xl font-bold ${
              totalDelta === null
                ? 'text-white'
                : totalDelta >= 0
                ? 'text-emerald-400'
                : 'text-amber-400'
            }`}
          >
            {totalDelta === null
              ? '--'
              : `${totalDelta >= 0 ? '+' : ''}${totalDelta.toFixed(1)} kg`}
          </p>
          <p className="text-[11px] text-zinc-500 mt-0.5">
            Across {orderedEntries.length} logged {orderedEntries.length === 1 ? 'day' : 'days'}
          </p>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
              <Gauge className="w-4 h-4 text-amber-500" />
              Rolling Weight Average &amp; Trend
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Smoothed scale averages, latest reading variance, and prior-window shift
            </p>
          </div>

          <span
            className={`self-start sm:self-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${rollingTrend.statusTone}`}
          >
            {rollingTrend.statusLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <p className="text-[10px] uppercase text-zinc-500">14-Log Rolling Average</p>
            <p className="text-base font-bold text-white mt-0.5">
              {rollingTrend.fourteenDayAvg !== null
                ? `${rollingTrend.fourteenDayAvg.toFixed(1)} kg`
                : '--'}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">Across up to 14 recent weigh-ins</p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <p className="text-[10px] uppercase text-zinc-500">Latest vs 7-Log Avg</p>
            <p
              className={`text-base font-bold mt-0.5 ${
                rollingTrend.latestVsSevenAvg === null
                  ? 'text-white'
                  : rollingTrend.latestVsSevenAvg >= 0
                  ? 'text-emerald-400'
                  : 'text-amber-400'
              }`}
            >
              {rollingTrend.latestVsSevenAvg !== null
                ? `${rollingTrend.latestVsSevenAvg >= 0 ? '+' : ''}${rollingTrend.latestVsSevenAvg.toFixed(1)} kg`
                : '--'}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">Daily water / carb variance check</p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
            <p className="text-[10px] uppercase text-zinc-500">7-Log Window Shift</p>
            <p
              className={`text-base font-bold mt-0.5 ${
                rollingTrend.rollingWindowDelta === null
                  ? 'text-white'
                  : rollingTrend.rollingWindowDelta >= 0
                  ? 'text-emerald-400'
                  : 'text-amber-400'
              }`}
            >
              {rollingTrend.rollingWindowDelta !== null
                ? `${rollingTrend.rollingWindowDelta >= 0 ? '+' : ''}${rollingTrend.rollingWindowDelta.toFixed(1)} kg`
                : '--'}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">Current 7 logs vs prior 7 logs</p>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800/80 text-xs text-zinc-300">
          {rollingTrend.guidance}
        </div>
      </div>

      <form
        onSubmit={handleSaveWeight}
        className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider">
            Log Morning Weight
          </h3>
          <span className="text-[11px] text-zinc-400">
            Logging the same date updates that day&apos;s entry
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] text-zinc-400 uppercase mb-1">Date</label>
            <input
              type="date"
              required
              value={logDate}
              onChange={(e) => setLogDate(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 uppercase mb-1">Weight (kg)</label>
            <input
              type="number"
              step="0.1"
              min="1"
              max="350"
              required
              placeholder="60.0"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 uppercase mb-1">Note (Opt)</label>
            <input
              type="text"
              placeholder="Fasted, post-bathroom"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 px-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Saving...' : 'Save Weight'}</span>
            </button>
          </div>
        </div>
      </form>

      <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-4">
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider">
              Bulking Trend Line
            </h3>
            {orderedEntries.length >= 2 && (
              <div className="flex items-center gap-3 text-[11px] text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-amber-500 inline-block" />
                  Scale kg
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" />
                  7-Log Avg
                </span>
              </div>
            )}
          </div>
          {orderedEntries.length > 0 && (
            <span className="text-xs text-zinc-400">
              {orderedEntries[0].logDate} → {orderedEntries[orderedEntries.length - 1].logDate}
            </span>
          )}
        </div>

        {loading ? (
          <p className="text-sm text-zinc-400 py-8 text-center">Loading chart telemetry...</p>
        ) : orderedEntries.length < 2 ? (
          <p className="text-sm text-zinc-500 py-8 text-center">
            Log at least 2 days of body weight entries to render your trend curve.
          </p>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-48 bg-zinc-950 rounded-xl border border-zinc-800/80"
            >
              <defs>
                <linearGradient id="weightAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              <line x1={padX} y1={padY} x2={svgWidth - padX} y2={padY} stroke="#27272a" strokeDasharray="4 4" />
              <line
                x1={padX}
                y1={svgHeight - padY}
                x2={svgWidth - padX}
                y2={svgHeight - padY}
                stroke="#27272a"
                strokeDasharray="4 4"
              />

              {areaPoints && <polygon points={areaPoints} fill="url(#weightAreaGrad)" />}

              {rollingPolylinePoints && (
                <polyline
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="2"
                  strokeDasharray="5 3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={rollingPolylinePoints}
                />
              )}

              <polyline
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polylinePoints}
              />

              {chartPoints.map((pt) => (
                <g key={pt.id}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="4.5"
                    fill="#09090b"
                    stroke="#f59e0b"
                    strokeWidth="2.5"
                  />
                  <text
                    x={pt.x}
                    y={pt.y - 9}
                    textAnchor="middle"
                    fill="#e4e4e7"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {pt.weightKg}
                  </text>
                  <text x={pt.x} y={svgHeight - 7} textAnchor="middle" fill="#71717a" fontSize="9">
                    {pt.logDate.slice(5)}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        )}
      </div>

      <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3">
        <h3 className="text-sm font-semibold text-white uppercase tracking-wider">
          Weight History ({reversedEntries.length})
        </h3>

        {reversedEntries.length === 0 ? (
          <p className="text-sm text-zinc-500">No body weight logs recorded yet.</p>
        ) : (
          <div className="divide-y divide-zinc-800">
            {reversedEntries.map((item, idx) => {
              const prevChronological = reversedEntries[idx + 1];
              const diffFromPrev = prevChronological
                ? item.weightKg - prevChronological.weightKg
                : null;

              return (
                <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm font-bold text-white">{item.weightKg} kg</span>
                    <span className="text-xs text-zinc-400 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-amber-500" />
                      {item.logDate}
                    </span>
                    {diffFromPrev !== null && (
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                          diffFromPrev >= 0
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {diffFromPrev >= 0
                          ? `+${diffFromPrev.toFixed(1)} kg`
                          : `${diffFromPrev.toFixed(1)} kg`}
                      </span>
                    )}
                    {item.notes && <span className="text-xs text-zinc-500 italic">— {item.notes}</span>}
                  </div>

                  <button
                    onClick={() => handleDeleteWeight(item.id)}
                    title="Delete entry"
                    className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}