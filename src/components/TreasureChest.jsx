import { useState } from 'react';
import axios from 'axios';
import { Sparkles, AlertCircle, Star } from 'lucide-react';
import GoldCoinIcon from './GoldCoinIcon';
import { ChestSvgIcon, XpBoltSvg } from './gamification/GamificationSvgIcons';

const CHEST_COLORS = {
  Bronze:    { from: '#CD7F32', to: '#8B5A2B', glow: 'shadow-amber-700/20', badgeBg: 'bg-amber-50 dark:bg-amber-950/40' },
  Silver:    { from: '#64748B', to: '#475569', glow: 'shadow-slate-400/20', badgeBg: 'bg-slate-50 dark:bg-slate-800/60' },
  Gold:      { from: '#D97706', to: '#B45309', glow: 'shadow-yellow-500/25', badgeBg: 'bg-yellow-50 dark:bg-yellow-950/40' },
  Diamond:   { from: '#0891B2', to: '#0284C7', glow: 'shadow-cyan-400/30', badgeBg: 'bg-cyan-50 dark:bg-cyan-950/40' },
  Legendary: { from: '#9333EA', to: '#DB2777', glow: 'shadow-purple-500/30', badgeBg: 'bg-purple-50 dark:bg-purple-950/40' }
};

const TreasureChest = ({ chests = [], onChestOpened }) => {
  const [opening, setOpening] = useState(false);
  const [openedLoot, setOpenedLoot] = useState(null);
  const [openingIndex, setOpeningIndex] = useState(-1);
  const [errorMsg, setErrorMsg] = useState('');

  const handleOpen = async (index) => {
    if (opening) return;
    try {
      setOpening(true);
      setOpeningIndex(index);
      setOpenedLoot(null);
      setErrorMsg('');

      await new Promise(r => setTimeout(r, 900));

      const { data } = await axios.post('/gamification/open-chest', { chestIndex: index });
      setOpenedLoot(data);
      if (data?.coinsAwarded > 0 && (data?.isJackpot || data?.chestType === 'Diamond' || data?.chestType === 'Legendary')) {
        window.dispatchEvent(new CustomEvent('ssms:double-coins-fx', {
          detail: {
            dedupeKey: `chest_${data.chestType}_${data.totalCoins}_${data.remainingChests}`,
            badgeLabel: data.isJackpot ? `${data.chestType} MEGA JACKPOT` : `${data.chestType} Mystery Box`,
            heading: `+${Number(data.coinsAwarded).toLocaleString()} COINS!`,
            coinsAwarded: data.coinsAwarded,
            multiplier: data.isJackpot ? 2 : 1,
            newCoins: data.totalCoins,
            headlineText: `${data.isJackpot ? 'Mega Jackpot Roll! ' : ''}+${Number(data.xpAwarded || 0).toLocaleString()} XP Earned`,
            subtext: `${data.chestType} Mystery Box opened successfully!`
          }
        }));
      }
      if (onChestOpened) onChestOpened(data);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Unable to open Mystery Box right now.');
    } finally {
      setOpening(false);
      setOpeningIndex(-1);
    }
  };

  if (!chests.length && !openedLoot && !errorMsg) return null;

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-300 text-xs font-semibold">
          <AlertCircle size={15} /> {errorMsg}
        </div>
      )}

      {chests.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {chests.map((chest, i) => {
            const colors = CHEST_COLORS[chest.type] || CHEST_COLORS.Bronze;
            const isOpening = openingIndex === i;
            return (
              <button
                key={`${chest.type}-${i}`}
                onClick={() => handleOpen(i)}
                disabled={opening}
                className={`relative flex flex-col items-center justify-center p-4 rounded-2xl border transition-all
                  ${isOpening
                    ? 'animate-bounce scale-105 border-amber-400 bg-amber-50 dark:bg-amber-500/15'
                    : `border-slate-200 dark:border-slate-700/60 ${colors.badgeBg} hover:scale-[1.03] hover:border-amber-400/70`
                  }
                  ${colors.glow} shadow-md disabled:opacity-60 disabled:cursor-not-allowed`}
              >
                <div className="mb-1.5 flex items-center justify-center">
                  <ChestSvgIcon type={chest.type} size={52} animated={!opening} opening={isOpening} />
                </div>
                <span
                  className="text-xs font-extrabold uppercase tracking-wider"
                  style={{ color: colors.from }}
                >
                  {chest.type} Box
                </span>
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                  Click to Open
                </span>
                {isOpening && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/35 rounded-2xl">
                    <Sparkles className="text-amber-300 animate-spin" size={24} />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {openedLoot && (
        <div className={`bg-gradient-to-br from-amber-50 to-violet-50 dark:from-amber-500/10 dark:to-violet-500/10 border rounded-2xl p-5 text-center shadow-sm ${
          openedLoot.isJackpot
            ? 'sunday-shine-card border-amber-400 ring-2 ring-amber-400/50'
            : 'border-amber-300/70 dark:border-amber-500/30'
        }`}>
          {openedLoot.isJackpot && (
            <div className="sunday-shine-pill inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 text-slate-950 text-[10px] font-black uppercase tracking-wider mb-2">
              <Sparkles size={11} /> Mega Jackpot Roll!
            </div>
          )}
          <Sparkles className="mx-auto text-amber-500 mb-2" size={26} />
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-3">
            {openedLoot.chestType} Mystery Box Opened!
          </h3>
          <div className="flex items-center justify-center gap-6">
            <div className="text-center">
              <div className="flex justify-center"><GoldCoinIcon size={26} /></div>
              <p className="text-amber-600 dark:text-amber-400 font-extrabold text-lg">+{Number(openedLoot.coinsAwarded || 0).toLocaleString()}</p>
              <p className="text-slate-500 dark:text-slate-400 text-xs font-medium">Coins</p>
            </div>
            <div className="text-center">
              <div className="flex justify-center"><XpBoltSvg size={26} /></div>
              <p className="text-violet-600 dark:text-violet-400 font-extrabold text-lg">+{Number(openedLoot.xpAwarded || 0).toLocaleString()}</p>
              <p className="text-slate-500 dark:text-slate-400 text-xs font-medium">XP</p>
            </div>
          </div>
          {openedLoot.rareItems?.length > 0 && (
            <div className="mt-3 pt-3 border-t border-amber-200/70 dark:border-slate-700/50">
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-extrabold uppercase tracking-wider mb-1.5">Rare Mystery Drop!</p>
              <div className="flex flex-wrap justify-center gap-2">
                {openedLoot.rareItems.map((item, j) => (
                  <div key={j} className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 dark:bg-emerald-500/20 rounded-full border border-emerald-300 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 font-bold text-xs">
                    <Sparkles size={12} className="text-amber-500" /> {item.name}
                  </div>
                ))}
              </div>
            </div>
          )}
          {openedLoot.leveledUp && (
            <p className="text-amber-600 dark:text-yellow-400 text-sm mt-2 font-extrabold animate-bounce inline-flex items-center justify-center gap-1">
              <Star size={14} className="fill-amber-500 text-amber-500" /> Level Up!
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default TreasureChest;
