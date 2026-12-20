import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Trophy,
  Crown,
  Medal,
  Award,
  Sparkles,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Send,
  Layers,
  AlertCircle,
  Edit3,
  RotateCcw
} from 'lucide-react';
import GoldCoinIcon from './GoldCoinIcon';

const STORAGE_KEY = 'ssms_leaderboard_award_amounts_v1';

const DEFAULT_AMOUNTS = {
  mock: [300000, 200000, 100000],
  clusterA: [100000, 50000, 30000],
  clusterB: [100000, 50000, 30000]
};

const loadSavedAmounts = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_AMOUNTS;
    const parsed = JSON.parse(raw);
    const clean = (key) => (
      Array.isArray(parsed?.[key]) && parsed[key].length === 3
        ? parsed[key].map((v, i) => Math.max(0, Math.floor(Number(v) ?? DEFAULT_AMOUNTS[key][i])))
        : DEFAULT_AMOUNTS[key]
    );
    return { mock: clean('mock'), clusterA: clean('clusterA'), clusterB: clean('clusterB') };
  } catch {
    return DEFAULT_AMOUNTS;
  }
};

export const LEADERBOARD_AWARD_TIERS = {
  mock: {
    key: 'mock',
    title: 'Mock Drive Leaderboard Top 3',
    subtitle: 'Overall placement mock drive champions',
    gradient: 'from-amber-500 via-orange-500 to-rose-500',
    accentBorder: 'border-amber-300/70 dark:border-amber-500/40',
    badgeBg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    rewards: [300000, 200000, 100000] // 3L, 2L, 1L
  },
  clusterA: {
    key: 'clusterA',
    title: 'Cluster A Top 3',
    subtitle: 'Top performers in Cluster A',
    gradient: 'from-emerald-500 via-teal-500 to-cyan-500',
    accentBorder: 'border-emerald-300/70 dark:border-emerald-500/40',
    badgeBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    rewards: [100000, 50000, 30000] // 1L, 50k, 30k
  },
  clusterB: {
    key: 'clusterB',
    title: 'Cluster B Top 3',
    subtitle: 'Top performers in Cluster B',
    gradient: 'from-indigo-500 via-violet-500 to-purple-500',
    accentBorder: 'border-indigo-300/70 dark:border-indigo-500/40',
    badgeBg: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
    rewards: [100000, 50000, 30000] // 1L, 50k, 30k
  }
};

const RANK_STYLE = [
  { label: '1st Place', Icon: Crown, ring: 'border-amber-400/80 bg-gradient-to-br from-amber-500/15 to-yellow-500/5', iconCls: 'text-amber-500', pill: 'bg-amber-500 text-slate-950' },
  { label: '2nd Place', Icon: Medal, ring: 'border-slate-300/80 dark:border-slate-500/60 bg-gradient-to-br from-slate-400/15 to-slate-500/5', iconCls: 'text-slate-400', pill: 'bg-slate-300 text-slate-900' },
  { label: '3rd Place', Icon: Award, ring: 'border-orange-400/70 bg-gradient-to-br from-orange-500/15 to-amber-700/5', iconCls: 'text-orange-500', pill: 'bg-orange-400 text-slate-950' }
];

const formatIN = (n) => Number(n || 0).toLocaleString('en-IN');

const normalizeEntry = (raw) => {
  if (!raw) return null;
  const studentId = raw.studentId || raw._id || raw.user?._id || '';
  const name = raw.name || raw.studentName || raw.user?.name || 'Student';
  const rollNumber = raw.rollNumber || raw.user?.rollNumber || '';
  const score = raw.totalMarks ?? raw.score ?? raw.points ?? raw.totalScore ?? raw.percentage ?? null;
  return {
    studentId: String(studentId),
    name,
    rollNumber,
    score
  };
};

const LeaderboardMentorAwardsPanel = ({
  batchId = '',
  availableBalance = 0,
  onAwarded
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [boards, setBoards] = useState({ mock: [], clusterA: [], clusterB: [] });
  const [awardedKeys, setAwardedKeys] = useState({});
  const [busyKey, setBusyKey] = useState('');
  const [rewardAmounts, setRewardAmounts] = useState(loadSavedAmounts);
  const [draftAmounts, setDraftAmounts] = useState(loadSavedAmounts);
  const [savedNotice, setSavedNotice] = useState('');

  const handleDraftChange = (boardKey, rankIdx, rawVal) => {
    const num = Math.max(0, Math.floor(Number(rawVal) || 0));
    setDraftAmounts((prev) => {
      const nextArr = [...prev[boardKey]];
      nextArr[rankIdx] = num;
      return { ...prev, [boardKey]: nextArr };
    });
  };

  const handleSaveAmounts = () => {
    setRewardAmounts(draftAmounts);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draftAmounts));
    } catch { /* ignore storage errors */ }
    setSavedNotice('Reward amounts saved!');
    window.setTimeout(() => setSavedNotice(''), 2500);
  };

  const handleResetAmounts = () => {
    setDraftAmounts(DEFAULT_AMOUNTS);
    setRewardAmounts(DEFAULT_AMOUNTS);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch { /* ignore storage errors */ }
    setSavedNotice('Reset to default amounts.');
    window.setTimeout(() => setSavedNotice(''), 2500);
  };

  const getTierWithAmounts = useCallback(
    (tier) => ({ ...tier, rewards: rewardAmounts[tier.key] || tier.rewards }),
    [rewardAmounts]
  );

  const fetchBoards = useCallback(async () => {
    if (!batchId || batchId === 'all') {
      setBoards({ mock: [], clusterA: [], clusterB: [] });
      setError('Select a specific batch from the top navbar to load Mock Drive, Cluster A & Cluster B Top 3 winners.');
      return;
    }
    try {
      setLoading(true);
      setError('');
      const [mockRes, clusterBaseRes] = await Promise.all([
        axios.get(`/analytics/leaderboard/${batchId}`),
        axios.get(`/analytics/cluster-leaderboard/${batchId}`)
      ]);

      const mockArr = Array.isArray(mockRes.data)
        ? mockRes.data
        : (Array.isArray(mockRes.data?.entries) ? mockRes.data.entries : []);
      const mockTop3 = mockArr.slice(0, 3).map(normalizeEntry).filter(Boolean);

      const clusters = Array.isArray(clusterBaseRes.data?.clusters) ? clusterBaseRes.data.clusters : [];
      const clusterADoc = clusters.find((c) => /cluster\s*a/i.test(c.name)) || clusters[0] || null;
      const clusterBDoc = clusters.find((c) => /cluster\s*b/i.test(c.name)) || clusters[1] || null;

      let clusterATop3 = [];
      let clusterBTop3 = [];

      const requests = [];
      if (clusterADoc?._id) {
        if (String(clusterBaseRes.data?.clusterId) === String(clusterADoc._id)) {
          clusterATop3 = (clusterBaseRes.data?.entries || []).slice(0, 3).map(normalizeEntry).filter(Boolean);
        } else {
          requests.push(
            axios.get(`/analytics/cluster-leaderboard/${batchId}?clusterId=${clusterADoc._id}`).then((r) => {
              clusterATop3 = (r.data?.entries || []).slice(0, 3).map(normalizeEntry).filter(Boolean);
            })
          );
        }
      }
      if (clusterBDoc?._id) {
        if (String(clusterBaseRes.data?.clusterId) === String(clusterBDoc._id)) {
          clusterBTop3 = (clusterBaseRes.data?.entries || []).slice(0, 3).map(normalizeEntry).filter(Boolean);
        } else {
          requests.push(
            axios.get(`/analytics/cluster-leaderboard/${batchId}?clusterId=${clusterBDoc._id}`).then((r) => {
              clusterBTop3 = (r.data?.entries || []).slice(0, 3).map(normalizeEntry).filter(Boolean);
            })
          );
        }
      }
      if (requests.length > 0) {
        await Promise.all(requests);
      }

      setBoards({
        mock: mockTop3,
        clusterA: clusterATop3,
        clusterB: clusterBTop3
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load leaderboard rankings for this batch.');
    } finally {
      setLoading(false);
    }
  }, [batchId]);

  useEffect(() => {
    fetchBoards();
  }, [fetchBoards]);

  const scheduleTotal = useMemo(
    () => Object.values(rewardAmounts).flat().reduce((s, v) => s + (Number(v) || 0), 0),
    [rewardAmounts]
  );

  const grandTotalNeeded = useMemo(() => {
    let sum = 0;
    Object.values(LEADERBOARD_AWARD_TIERS).forEach((baseTier) => {
      const tier = getTierWithAmounts(baseTier);
      const list = boards[tier.key] || [];
      tier.rewards.forEach((amt, idx) => {
        const entry = list[idx];
        const k = `${tier.key}:${idx}:${entry?.studentId || ''}`;
        if (entry?.studentId && !awardedKeys[k]) sum += amt;
      });
    });
    return sum;
  }, [boards, awardedKeys, getTierWithAmounts]);

  const executeSingleAward = async (tier, entry, rankIdx) => {
    const amount = tier.rewards[rankIdx];
    const reason = `${tier.title} — ${RANK_STYLE[rankIdx].label} Award`;
    const { data } = await axios.post('/gamification/bank/send-rewards', {
      studentIds: [entry.studentId],
      amountPerStudent: amount,
      reason,
      isSystemReward: true
    });
    return data;
  };

  const handleAwardOne = async (tier, entry, rankIdx) => {
    if (!entry?.studentId || busyKey) return;
    const amount = tier.rewards[rankIdx];
    const k = `${tier.key}:${rankIdx}:${entry.studentId}`;

    const res = await Swal.fire({
      title: `Award ${RANK_STYLE[rankIdx].label}?`,
      html: `
        <div class="text-sm text-left space-y-2">
          <p><b>Board:</b> ${tier.title}</p>
          <p><b>Winner:</b> ${entry.name}${entry.rollNumber ? ` (${entry.rollNumber})` : ''}</p>
          <p><b>Reward:</b> <span class="font-bold text-amber-600">${formatIN(amount)} Coins</span></p>
          <p class="text-xs text-emerald-600 font-semibold">Credited as an official system reward (NOT deducted from your Mentor account).</p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: `Pay ${formatIN(amount)} Coins`,
      confirmButtonColor: '#10b981'
    });
    if (!res.isConfirmed) return;

    try {
      setBusyKey(k);
      await executeSingleAward(tier, entry, rankIdx);
      setAwardedKeys((prev) => ({ ...prev, [k]: true }));
      Swal.fire({
        icon: 'success',
        title: 'Award Disbursed!',
        text: `${formatIN(amount)} Coins sent to ${entry.name}.`,
        timer: 1800,
        showConfirmButton: false
      });
      await onAwarded?.();
    } catch (err) {
      Swal.fire('Award Failed', err.response?.data?.message || 'Unable to disburse reward.', 'error');
    } finally {
      setBusyKey('');
    }
  };

  const handleAwardGroup = async (tiersToPay, groupLabel) => {
    if (busyKey) return;
    const queue = [];
    let totalCost = 0;
    tiersToPay.forEach((tier) => {
      const list = boards[tier.key] || [];
      tier.rewards.forEach((amt, idx) => {
        const entry = list[idx];
        const k = `${tier.key}:${idx}:${entry?.studentId || ''}`;
        if (entry?.studentId && !awardedKeys[k]) {
          queue.push({ tier, entry, rankIdx: idx, amt, key: k });
          totalCost += amt;
        }
      });
    });

    if (queue.length === 0) {
      Swal.fire('Nothing Pending', 'All available winners in this group have already been awarded.', 'info');
      return;
    }

    const breakdownHtml = queue
      .map(
        (q) =>
          `<div class="flex justify-between text-xs py-0.5"><span><b>#${q.rankIdx + 1}</b> ${q.entry.name} <span class="text-slate-400">(${q.tier.key === 'mock' ? 'Mock' : q.tier.key === 'clusterA' ? 'Cluster A' : 'Cluster B'})</span></span><b class="text-amber-600">${formatIN(q.amt)}</b></div>`
      )
      .join('');

    const res = await Swal.fire({
      title: `Award ${groupLabel}?`,
      html: `
        <div class="text-left space-y-2 max-h-60 overflow-y-auto pr-1">
          ${breakdownHtml}
          <div class="flex justify-between text-sm font-black border-t border-slate-200 pt-2 mt-2">
            <span>Total Rewards (${queue.length})</span>
            <span class="text-emerald-600">${formatIN(totalCost)} Coins</span>
          </div>
          <p class="text-[11px] text-emerald-600 font-semibold pt-1">Credited directly as official system rewards (NOT deducted from your Mentor account).</p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: `Pay All (${formatIN(totalCost)})`,
      confirmButtonColor: '#10b981'
    });
    if (!res.isConfirmed) return;

    try {
      setBusyKey(`bulk:${groupLabel}`);
      const newlyDone = {};
      let paidCount = 0;
      for (const item of queue) {
        await executeSingleAward(item.tier, item.entry, item.rankIdx);
        newlyDone[item.key] = true;
        paidCount += 1;
      }
      setAwardedKeys((prev) => ({ ...prev, ...newlyDone }));
      Swal.fire('All Awards Disbursed!', `Successfully paid ${paidCount} winner(s) (${formatIN(totalCost)} Coins).`, 'success');
      await onAwarded?.();
    } catch (err) {
      Swal.fire('Partial / Failed Payout', err.response?.data?.message || 'Stopped during payout.', 'error');
      await onAwarded?.();
    } finally {
      setBusyKey('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Awards Deck Hero Bar */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-slate-700/70 bg-gradient-to-r from-slate-900 via-indigo-950 to-emerald-950 text-white p-5 sm:p-6 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-amber-400/15 blur-3xl pointer-events-none" />
        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-black uppercase tracking-wider">
              <Trophy size={11} /> Mentor Leaderboard Awards
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-white/10 border border-white/20 text-[10px] font-bold text-slate-200">
              Total Pool Schedule: {formatIN(scheduleTotal)} Coins
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-black tracking-tight">
            Top-3 Rewards — Mock Drive, Cluster A &amp; Cluster B
          </h3>
          <p className="text-xs text-slate-300 mt-1">
            Mock: <b>{rewardAmounts.mock.map(formatIN).join(' / ')}</b> • Cluster A: <b>{rewardAmounts.clusterA.map(formatIN).join(' / ')}</b> • Cluster B: <b>{rewardAmounts.clusterB.map(formatIN).join(' / ')}</b>
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fetchBoards}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh Ranks
          </button>
          <button
            type="button"
            onClick={() => handleAwardGroup(Object.values(LEADERBOARD_AWARD_TIERS).map(getTierWithAmounts), 'All 9 Leaderboard Winners')}
            disabled={Boolean(busyKey) || loading || grandTotalNeeded === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-105 text-slate-950 text-xs font-black shadow-lg cursor-pointer disabled:opacity-50"
          >
            {busyKey.startsWith('bulk:All') ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
            Award All ({formatIN(grandTotalNeeded)})
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/50 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-2">
          <AlertCircle size={15} /> {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 size={26} className="animate-spin text-indigo-500" />
          <span className="text-xs font-bold">Loading Mock Drive, Cluster A &amp; Cluster B Top 3...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {Object.values(LEADERBOARD_AWARD_TIERS).map((baseTier) => {
            const tier = getTierWithAmounts(baseTier);
            const winners = boards[tier.key] || [];
            const tierTotal = tier.rewards.reduce((s, v) => s + v, 0);
            return (
              <div
                key={tier.key}
                className={`rounded-3xl border bg-white dark:bg-slate-900 shadow-sm overflow-hidden flex flex-col ${tier.accentBorder}`}
              >
                {/* Board Header */}
                <div className={`p-4 text-white bg-gradient-to-r ${tier.gradient} flex items-center justify-between gap-2`}>
                  <div className="min-w-0">
                    <h4 className="text-sm font-black truncate flex items-center gap-1.5">
                      <Layers size={15} /> {tier.title}
                    </h4>
                    <p className="text-[11px] opacity-90 truncate">{tier.subtitle}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-black/25 backdrop-blur-sm text-[10px] font-black shrink-0">
                    {formatIN(tierTotal)}
                  </span>
                </div>

                {/* Top 3 Slots */}
                <div className="p-4 space-y-2.5 flex-1">
                  {tier.rewards.map((amt, idx) => {
                    const entry = winners[idx] || null;
                    const st = RANK_STYLE[idx];
                    const RankIcon = st.Icon;
                    const k = `${tier.key}:${idx}:${entry?.studentId || ''}`;
                    const isAwarded = Boolean(awardedKeys[k]);
                    return (
                      <div
                        key={st.label}
                        className={`rounded-2xl border p-3 flex items-center justify-between gap-3 transition-all ${st.ring}`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-white/80 dark:bg-slate-900/70 flex items-center justify-center shrink-0 shadow-sm">
                            <RankIcon size={18} className={st.iconCls} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className={`px-1.5 py-0.2 rounded-md text-[9px] font-black uppercase ${st.pill}`}>
                                #{idx + 1}
                              </span>
                              <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                                {entry ? entry.name : 'No ranked student'}
                              </p>
                            </div>
                            <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {entry ? `${entry.rollNumber || 'Student'}${entry.score !== null ? ` • Score: ${entry.score}` : ''}` : 'Awaiting rankings'}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="inline-flex items-center gap-1 text-xs font-black text-slate-900 dark:text-white tabular-nums">
                            {formatIN(amt)} <GoldCoinIcon size={12} />
                          </span>
                          {entry?.studentId && (
                            <button
                              type="button"
                              disabled={isAwarded || Boolean(busyKey)}
                              onClick={() => handleAwardOne(tier, entry, idx)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer disabled:cursor-not-allowed ${
                                isAwarded
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm disabled:opacity-50'
                              }`}
                            >
                              {busyKey === k ? (
                                <Loader2 size={10} className="animate-spin" />
                              ) : isAwarded ? (
                                <CheckCircle2 size={10} />
                              ) : (
                                <Send size={10} />
                              )}
                              {isAwarded ? 'Awarded' : 'Award'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Group Footer Action */}
                <div className="px-4 pb-4">
                  <button
                    type="button"
                    disabled={Boolean(busyKey) || winners.length === 0}
                    onClick={() => handleAwardGroup([tier], tier.title)}
                    className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-black text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <Trophy size={13} className="text-amber-500" /> Award {tier.key === 'mock' ? 'Mock Top 3' : tier.key === 'clusterA' ? 'Cluster A Top 3' : 'Cluster B Top 3'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Reward Amounts Section */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-700/70 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Edit3 size={16} className="text-indigo-500" /> Edit Reward Amounts (Coins)
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Customize 1st, 2nd &amp; 3rd place payouts for Mock Drive, Cluster A, and Cluster B.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {savedNotice && (
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                <CheckCircle2 size={13} /> {savedNotice}
              </span>
            )}
            <button
              type="button"
              onClick={handleResetAmounts}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <RotateCcw size={12} /> Reset Defaults
            </button>
            <button
              type="button"
              onClick={handleSaveAmounts}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black shadow-sm cursor-pointer"
            >
              <CheckCircle2 size={13} /> Save Amounts
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Object.values(LEADERBOARD_AWARD_TIERS).map((tier) => (
            <div key={tier.key} className="rounded-2xl border border-slate-200/80 dark:border-slate-700/60 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
              <p className="text-xs font-black text-slate-800 dark:text-white">{tier.title}</p>
              {['1st Place', '2nd Place', '3rd Place'].map((label, idx) => (
                <label key={label} className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-600 dark:text-slate-300">{label}</span>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={draftAmounts[tier.key]?.[idx] ?? 0}
                    onChange={(e) => handleDraftChange(tier.key, idx, e.target.value)}
                    className="w-32 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-right text-xs font-black text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </label>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default LeaderboardMentorAwardsPanel;
