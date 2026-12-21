import { useState, useEffect } from 'react';
import axios from 'axios';
import { Gift, X, Sparkles, Check, Star } from 'lucide-react';
import Swal from 'sweetalert2';
import GoldCoinIcon from './GoldCoinIcon';
import { ChestSvgIcon, GiftBox3DSvg, XpBoltSvg } from './gamification/GamificationSvgIcons';

const DEFAULT_WEEK_REWARDS = [
  { day: 1, coins: 10, xp: 20 },
  { day: 2, coins: 10, xp: 20 },
  { day: 3, coins: 10, xp: 20 },
  { day: 4, coins: 10, xp: 20 },
  { day: 5, coins: 10, xp: 20 },
  { day: 6, coins: 10, xp: 20 },
  { day: 7, coins: 10, xp: 20, chest: 'Silver' }
];

const DailyRewardsModal = ({
  isOpen,
  onClose,
  onClaimed,
  initialStreak = 0,
  canClaimDaily = true,
  serverWeekRewards = null
}) => {
  const [weekRewards, setWeekRewards] = useState(DEFAULT_WEEK_REWARDS);
  const [currentStreak, setCurrentStreak] = useState(initialStreak);
  const [claiming, setClaiming] = useState(false);
  const [claimedReward, setClaimedReward] = useState(null);
  const [canClaim, setCanClaim] = useState(Boolean(canClaimDaily));

  useEffect(() => {
    if (isOpen) {
      setClaimedReward(null);
      setCurrentStreak(Number(initialStreak) || 0);
      setCanClaim(Boolean(canClaimDaily));
      setWeekRewards(
        Array.isArray(serverWeekRewards) && serverWeekRewards.length === 7
          ? serverWeekRewards
          : DEFAULT_WEEK_REWARDS
      );
    }
  }, [isOpen, initialStreak, canClaimDaily, serverWeekRewards]);

  const handleClaim = async () => {
    if (claiming || !canClaim) return;
    try {
      setClaiming(true);
      const { data } = await axios.post('/gamification/daily-login');
      setClaimedReward(data);
      setCurrentStreak(data.streak);
      setCanClaim(false);
      if (Array.isArray(data.weekRewards) && data.weekRewards.length === 7) {
        setWeekRewards(data.weekRewards);
      }
      if (typeof data?.totalCoins === 'number') {
        window.dispatchEvent(new CustomEvent('ssms:coins-updated', {
          detail: { newCoins: Number(data.totalCoins) }
        }));
      }
      if (onClaimed) onClaimed(data);
    } catch (err) {
      if (err.response?.data?.alreadyClaimed) {
        setCanClaim(false);
      }
      const errMsg = err.response?.data?.message || 'Failed to claim daily reward.';
      Swal.fire({
        title: 'Claim Denied!',
        text: errMsg,
        icon: 'warning',
        confirmButtonColor: '#f97316',
        background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
        color: document.documentElement.classList.contains('dark') ? '#ffffff' : '#0f172a'
      });
      console.error('Claim error:', err);
    } finally {
      setClaiming(false);
    }
  };

  if (!isOpen) return null;

  const safeStreak = Math.max(0, Number(currentStreak) || 0);
  const dayIndex = canClaim
    ? (safeStreak % 7)
    : (safeStreak > 0 ? ((safeStreak - 1) % 7) : 0);

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="relative w-full max-w-lg mx-4 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-3xl border border-slate-700/50 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 px-6 py-5">
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHZpZXdCb3g9IjAgMCA0MCA0MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48Y2lyY2xlIGN4PSIyMCIgY3k9IjIwIiByPSIxIiBmaWxsPSJyZ2JhKDI1NSwyNTUsMjU1LDAuMSkiLz48L3N2Zz4=')] opacity-50"></div>
          <button onClick={onClose} className="absolute top-3 right-3 text-white/70 hover:text-white transition-colors">
            <X size={20} />
          </button>
          <div className="relative flex items-center gap-3">
            <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-sm">
              <Gift size={28} className="text-white" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white">Daily Login Reward</h2>
              <p className="text-sm text-white/80 font-medium">
                {safeStreak > 0 ? `Day ${safeStreak} streak!` : 'Start your streak today!'}
              </p>
            </div>
          </div>
        </div>

        {/* Week Calendar */}
        <div className="px-6 py-5">
          <div className="grid grid-cols-7 gap-2">
            {weekRewards.map((r, i) => {
              const isPast = canClaim ? i < dayIndex : i <= dayIndex;
              const isToday = canClaim && i === dayIndex;
              const isClaimed = !canClaim && i === dayIndex;

              return (
                <div
                  key={i}
                  className={`relative flex flex-col items-center py-3 px-1 rounded-2xl border transition-all ${
                    isClaimed
                      ? 'bg-emerald-500/20 border-emerald-500/50 ring-2 ring-emerald-400/30'
                      : isToday
                      ? 'bg-amber-500/20 border-amber-500/50 ring-2 ring-amber-400/30 animate-pulse'
                      : isPast
                      ? 'bg-slate-700/30 border-slate-600/30'
                      : 'bg-slate-800/50 border-slate-700/30'
                  }`}
                >
                  <span className={`text-[10px] font-bold uppercase tracking-wider ${
                    isClaimed ? 'text-emerald-400' : isToday ? 'text-amber-400' : 'text-slate-500'
                  }`}>
                    Day {i + 1}
                  </span>
                  <div className="mt-1 flex items-center justify-center">
                    {i === 6 ? <ChestSvgIcon type="Silver" size={26} animated={isToday} /> : <GoldCoinIcon size={20} />}
                  </div>
                  <span className={`text-xs font-bold mt-0.5 ${
                    isClaimed ? 'text-emerald-300' : isToday ? 'text-amber-300' : 'text-slate-400'
                  }`}>
                    +{r.coins}
                  </span>
                  {isPast && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-900/45 rounded-2xl">
                      <Check size={20} className="text-emerald-400" strokeWidth={3} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Claim Result */}
        {claimedReward && (
          <div className="px-6 pb-3">
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 text-center">
              <Sparkles className="mx-auto text-amber-400 mb-2" size={24} />
              <p className="text-emerald-300 font-bold text-sm">Reward Claimed!</p>
              <div className="flex items-center justify-center gap-4 mt-2">
                <span className="text-amber-400 font-bold inline-flex items-center gap-1">+{claimedReward.coinsAwarded} <GoldCoinIcon size={16} /></span>
                <span className="text-violet-400 font-bold inline-flex items-center gap-1">+{claimedReward.xpAwarded} <XpBoltSvg size={13} /> XP</span>
              </div>
              {claimedReward.chestAwarded && (
                <p className="text-cyan-400 text-xs mt-2 font-bold inline-flex items-center justify-center gap-1.5">
                  <ChestSvgIcon type={claimedReward.chestAwarded} size={22} animated /> {claimedReward.chestAwarded} Chest Earned!
                </p>
              )}
              {claimedReward.leveledUp && (
                <p className="text-yellow-400 text-xs mt-1 font-bold animate-bounce inline-flex items-center justify-center gap-1">
                  <Star size={13} className="fill-yellow-400" /> Level Up! Level {claimedReward.newLevel}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Claim Button */}
        <div className="px-6 pb-6">
          {canClaim ? (
            <button
              onClick={handleClaim}
              disabled={claiming}
              className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-extrabold rounded-2xl shadow-lg shadow-amber-500/30 disabled:opacity-50 transition-all text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer"
            >
              <GiftBox3DSvg size={22} animated={!claiming} />
              {claiming ? 'Claiming...' : 'Claim Daily Reward'}
            </button>
          ) : (
            <button
              onClick={onClose}
              className="w-full py-3.5 bg-slate-700 hover:bg-slate-600 text-slate-300 font-bold rounded-2xl transition-all text-sm"
            >
              Come back tomorrow!
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default DailyRewardsModal;
