import { useState, useEffect, useCallback } from 'react';
import { useOutletContext, Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import Loader from '../../components/Loader';
import SpinWheel from '../../components/SpinWheel';
import TreasureChest from '../../components/TreasureChest';
import DailyRewardsModal from '../../components/DailyRewardsModal';
import SRBankPanel from '../../components/SRBankPanel';
import GoldCoinIcon, { getGoldCoinHtml } from '../../components/GoldCoinIcon';
import { useAuth } from '../../context/AuthContext';
import {
  PET_EMOJIS,
  getBorderPreviewClass,
  getTitleEffectClass
} from '../../utils/gamificationCosmetics';
import { resolveMediaUrl, handleMediaImgError } from '../../utils/mediaUrl';
import { resolveActiveSpecialDay } from '../../utils/taskFormatter';
import {
  Sparkles, Trophy, ShoppingBag, Crown,
  Palette, Star, Shield, Zap, Award, Gift, Flame, History, Heart, Info,
  Users, Landmark, Ticket, CheckCircle2, Target, RefreshCw, Lock, ArrowRight, Clock, Calendar, Snowflake, Moon, Orbit, Check
} from 'lucide-react';
import {
  LeagueSvgIcon,
  ChestSvgIcon,
  GiftBox3DSvg,
  FlameStreakSvg,
  SpinWheelEmblemSvg,
  Calendar3DSvg,
  Clock3DSvg,
  XpBoltSvg,
  AchievementBadgeSvg,
  QuestIconBadge
} from '../../components/gamification/GamificationSvgIcons';

const RARITY_COLORS = {
  Common:    { bg: 'bg-white dark:bg-slate-800', border: 'border-slate-200 dark:border-slate-700', text: 'text-slate-500 dark:text-slate-300', badge: 'bg-slate-500', glow: 'hover:shadow-slate-500/20' },
  Rare:      { bg: 'bg-blue-50/30 dark:bg-blue-950/25', border: 'border-blue-200 dark:border-blue-800/60', text: 'text-blue-600 dark:text-blue-300', badge: 'bg-blue-600', glow: 'hover:shadow-blue-500/40' },
  Epic:      { bg: 'bg-purple-50/30 dark:bg-purple-950/25', border: 'border-purple-200 dark:border-purple-800/60', text: 'text-purple-600 dark:text-purple-300', badge: 'bg-purple-600', glow: 'hover:shadow-purple-500/50' },
  Legendary: { bg: 'bg-amber-50/30 dark:bg-amber-950/25', border: 'border-amber-200 dark:border-amber-800/60', text: 'text-amber-600 dark:text-amber-300', badge: 'bg-amber-600', glow: 'hover:shadow-amber-500/60' },
  Mythic:    { bg: 'bg-rose-50/30 dark:bg-rose-950/25', border: 'border-rose-200 dark:border-rose-800/60', text: 'text-rose-600 dark:text-rose-300', badge: 'bg-rose-600', glow: 'hover:shadow-rose-500/70' }
};

const CATEGORY_ICONS = {
  avatar: <Crown size={18} />,
  border: <Shield size={18} />,
  title:  <Star size={18} />,
  theme:  <Palette size={18} />,
  effect: <Zap size={18} />,
  pet:    <Heart size={18} />,
  namecolor: <Palette size={18} />
};

const getMsUntilMidnightIST = () => {
  const now = new Date();
  const istNow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const next = new Date(istNow);
  next.setHours(24, 0, 0, 0);
  return Math.max(0, next.getTime() - istNow.getTime());
};

const formatHMCountdown = (ms) => {
  const totalMins = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}h ${m}m`;
};

const QUEST_QUICK_LINKS = {
  daily_attendance: { label: 'Check In', to: '/student' },
  daily_task: { label: 'Open Tasks', to: '/student/tasks' },
  daily_leetcode: { label: 'Solve LeetCode', to: '/student/leetcode' },
  daily_quiz: { label: 'Open Quizzes', to: '/student/quizzes' }
};

const GamificationShop = () => {
  const { user: authUser, socket } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { userCoins, gamificationData, fetchCounts } = useOutletContext();

  useEffect(() => {
    if (!socket) return;
    const onBankFreezeUpdated = () => {
      if (fetchCounts) fetchCounts();
    };
    socket.on('bank-freeze-updated', onBankFreezeUpdated);
    return () => socket.off('bank-freeze-updated', onBankFreezeUpdated);
  }, [socket, fetchCounts]);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    ['shop', 'daily', 'bank', 'streaks', 'achievements', 'friends', 'guide', 'history'].includes(initialTab)
      ? initialTab
      : 'shop'
  );
  const [activeCategory, setActiveCategory] = useState('avatar');
  const [spinOpen, setSpinOpen] = useState(false);
  const [dailyOpen, setDailyOpen] = useState(false);
  const [dailyQuests, setDailyQuests] = useState([]);
  const [questsLoading, setQuestsLoading] = useState(false);
  const [claimingQuestId, setClaimingQuestId] = useState('');
  const [claimingAllQuests, setClaimingAllQuests] = useState(false);
  const [buyingTicket, setBuyingTicket] = useState(false);
  const [buyingDiamond, setBuyingDiamond] = useState(false);
  const [diamondQty, setDiamondQty] = useState(1);
  const [achievements, setAchievements] = useState(null);
  const [achStatusFilter, setAchStatusFilter] = useState('all');
  const [achRarityFilter, setAchRarityFilter] = useState('all');
  const [claimingAchKey, setClaimingAchKey] = useState('');
  const [guideData, setGuideData] = useState(null);
  const [resetCountdownMs, setResetCountdownMs] = useState(() => getMsUntilMidnightIST());
  const [rewardHistory, setRewardHistory] = useState([]);
  const [streaks, setStreaks] = useState(null);
  const [friends, setFriends] = useState([]);
  const [pendingIncoming, setPendingIncoming] = useState([]);
  const [pendingOutgoing, setPendingOutgoing] = useState([]);
  const [friendRollInput, setFriendRollInput] = useState('');
  const [socialLoading, setSocialLoading] = useState(false);

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams(tabId === 'shop' ? {} : { tab: tabId }, { replace: true });
  };

  const fetchCatalog = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await axios.get(`/gamification/shop?category=${activeCategory}`);
      setCatalog(data);
    } catch (error) {
      console.error('Failed to load shop:', error);
    } finally {
      setLoading(false);
    }
  }, [activeCategory]);

  const fetchAchievements = async () => {
    try {
      const { data } = await axios.get('/gamification/achievements');
      setAchievements(data);
    } catch (err) {
      console.error('Failed to load achievements:', err);
    }
  };

  const fetchHistory = async () => {
    try {
      const { data } = await axios.get('/gamification/reward-history?limit=30');
      setRewardHistory(data.events || []);
    } catch (err) {
      console.error('Failed to load history:', err);
    }
  };

  const fetchStreaks = async () => {
    try {
      const { data } = await axios.get('/gamification/streaks');
      setStreaks(data);
    } catch (err) {
      console.error('Failed to load streaks:', err);
    }
  };

  const fetchDailyQuests = async () => {
    try {
      setQuestsLoading(true);
      const { data } = await axios.get('/gamification/daily-quests');
      setDailyQuests(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load daily quests:', err);
    } finally {
      setQuestsLoading(false);
    }
  };

  const fetchGuideData = async () => {
    try {
      const { data } = await axios.get('/gamification/guide');
      setGuideData(data);
    } catch (err) {
      console.error('Failed to load earning guide:', err);
    }
  };

  useEffect(() => {
    if (activeTab !== 'daily') return undefined;
    const id = setInterval(() => setResetCountdownMs(getMsUntilMidnightIST()), 60000);
    return () => clearInterval(id);
  }, [activeTab]);

  const handleClaimAllQuests = async () => {
    if (claimingAllQuests) return;
    try {
      setClaimingAllQuests(true);
      const { data } = await axios.post('/gamification/daily-quests/claim-all');
      if (data?.coinsAwarded > 0) {
        window.dispatchEvent(new CustomEvent('ssms:double-coins-fx', {
          detail: {
            dedupeKey: `quests_all_${Date.now()}`,
            badgeLabel: `${data.claimedCount} Quests Cleared`,
            heading: `+${Number(data.coinsAwarded).toLocaleString()} COINS!`,
            coinsAwarded: data.coinsAwarded,
            multiplier: 1,
            newCoins: data.newCoins,
            headlineText: `Claimed ${data.claimedCount} Daily Quests (+${data.xpAwarded} XP)`,
            subtext: data.chestsAwarded?.length
              ? `Bonus Chests added: ${data.chestsAwarded.join(', ')}`
              : 'All ready Daily Quest rewards added to your wallet!'
          }
        }));
      }
      await fetchDailyQuests();
      if (fetchCounts) fetchCounts();
    } catch (err) {
      Swal.fire({ icon: 'info', title: 'Nothing to Claim', text: err.response?.data?.message || 'Complete a daily quest first.' });
    } finally {
      setClaimingAllQuests(false);
    }
  };

  const handleClaimAchievementBonus = async ({ badgeName = null, claimAll = false }) => {
    if (claimingAchKey) return;
    const key = claimAll ? '__all__' : badgeName;
    try {
      setClaimingAchKey(key);
      const { data } = await axios.post('/gamification/achievements/claim', claimAll ? { claimAll: true } : { badgeName });
      if (data?.coinsAwarded > 0) {
        window.dispatchEvent(new CustomEvent('ssms:double-coins-fx', {
          detail: {
            dedupeKey: `ach_${key}_${Date.now()}`,
            badgeLabel: claimAll ? `${data.claimedBadges?.length || 1} Achievement Bonuses` : 'Achievement Unlocked Bonus',
            heading: `+${Number(data.coinsAwarded).toLocaleString()} COINS!`,
            coinsAwarded: data.coinsAwarded,
            multiplier: 1,
            newCoins: data.newCoins,
            headlineText: `+${data.coinsAwarded.toLocaleString()} Coins & +${data.xpAwarded.toLocaleString()} XP Credited!`,
            subtext: (data.claimedBadges || []).slice(0, 3).join(', ')
          }
        }));
      }
      await fetchAchievements();
      if (fetchCounts) fetchCounts();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Unable to Claim', text: err.response?.data?.message || 'Failed to claim achievement bonus' });
    } finally {
      setClaimingAchKey('');
    }
  };

  const handleClaimQuest = async (quest) => {
    if (claimingQuestId) return;
    try {
      setClaimingQuestId(quest._id);
      const { data } = await axios.post(`/gamification/daily-quests/${quest._id}/claim`);
      Swal.fire({
        icon: 'success',
        title: 'Quest Reward Claimed!',
        html: `<div class="text-sm font-semibold">+${data.coinsAwarded} Coins & +${data.xpAwarded} XP${data.chestAwarded ? ` + ${data.chestAwarded} Mystery Box!` : ''}</div>`,
        timer: 2200,
        showConfirmButton: false
      });
      await fetchDailyQuests();
      if (fetchCounts) fetchCounts();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Unable to Claim', text: err.response?.data?.message || 'Failed to claim quest reward' });
    } finally {
      setClaimingQuestId('');
    }
  };

  const handleBuySpinTicket = async () => {
    if (gamificationData?.isBankFrozen && authUser?.role === 'student') {
      Swal.fire({
        icon: 'warning',
        title: 'SR Bank Account Frozen',
        text: gamificationData?.bankFrozenReason
          ? `Your bank account is frozen (${gamificationData.bankFrozenReason}). You cannot buy Spin Tickets until unfrozen.`
          : 'Your SR Bank account is frozen by your Mentor/Admin. You cannot spend coins until unfrozen.'
      });
      return;
    }
    const ticketCost = gamificationData?.spinTicketPrice || 1500;
    const isStaff = authUser?.role === 'admin' || authUser?.role === 'mentor';
    if (!isStaff && (userCoins || 0) < ticketCost) {
      Swal.fire({ icon: 'warning', title: 'Insufficient Coins', text: `Need ${ticketCost.toLocaleString()} Coins for 1 Spin Ticket.` });
      return;
    }
    try {
      setBuyingTicket(true);
      await axios.post('/gamification/buy-spin-ticket', { quantity: 1 });
      Swal.fire({ icon: 'success', title: 'Spin Ticket Purchased!', text: 'Your extra spin is ready to use.', timer: 1600, showConfirmButton: false });
      if (fetchCounts) fetchCounts();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Purchase Failed', text: err.response?.data?.message || 'Could not buy Spin Ticket' });
    } finally {
      setBuyingTicket(false);
    }
  };

  const fetchFriends = async () => {
    try {
      setSocialLoading(true);
      const { data } = await axios.get('/gamification/friends');
      setFriends(data.friends || []);
      setPendingIncoming(data.pendingIncoming || []);
      setPendingOutgoing(data.pendingOutgoing || []);
    } catch (err) {
      console.error('Failed to load friends:', err);
    } finally {
      setSocialLoading(false);
    }
  };

  const handleSendRequest = async (e) => {
    e.preventDefault();
    if (!friendRollInput.trim()) return;
    try {
      setSocialLoading(true);
      const { data } = await axios.post('/gamification/friends/request', { rollNumber: friendRollInput });
      Swal.fire({ icon: 'success', title: 'Request Sent', text: data.message, timer: 2000, showConfirmButton: false });
      setFriendRollInput('');
      fetchFriends();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Request Failed', text: err.response?.data?.message || 'Failed to send request' });
    } finally {
      setSocialLoading(false);
    }
  };

  const handleRespondRequest = async (requestId, action) => {
    try {
      setSocialLoading(true);
      const { data } = await axios.post('/gamification/friends/respond', { requestId, action });
      Swal.fire({ icon: 'success', title: action === 'accept' ? 'Accepted!' : 'Declined', text: data.message, timer: 1500, showConfirmButton: false });
      fetchFriends();
      if (fetchCounts) fetchCounts();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Action Failed', text: err.response?.data?.message || 'Failed to respond to request' });
    } finally {
      setSocialLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'shop') fetchCatalog();
    else if (activeTab === 'daily') fetchDailyQuests();
    else if (activeTab === 'achievements') fetchAchievements();
    else if (activeTab === 'history') fetchHistory();
    else if (activeTab === 'streaks') fetchStreaks();
    else if (activeTab === 'friends') fetchFriends();
    else if (activeTab === 'guide') fetchGuideData();
  }, [activeTab, fetchCatalog]);

  const handleUnlock = async (item) => {
    const isStaff = authUser?.role === 'admin' || authUser?.role === 'mentor';
    if (!isStaff && gamificationData?.isBankFrozen) {
      Swal.fire({
        icon: 'warning',
        title: 'SR Bank Account Frozen',
        text: gamificationData?.bankFrozenReason
          ? `Your bank account is frozen (${gamificationData.bankFrozenReason}). You cannot spend coins until unfrozen.`
          : 'Your SR Bank account is frozen by your Mentor/Admin. You cannot spend coins until unfrozen.',
        confirmButtonColor: '#0284c7'
      });
      return;
    }
    if (!isStaff) {
      if (level < (item.requiredLevel || 1)) {
        Swal.fire({
          icon: 'warning',
          title: 'Level Locked',
          text: `You must reach Level ${item.requiredLevel} to purchase this item. Keep earning XP by completing tasks!`,
          confirmButtonColor: '#f59e0b'
        });
        return;
      }

      if ((userCoins || 0) < item.cost) {
        Swal.fire({
          icon: 'warning',
          title: 'Insufficient Coins',
          html: `<p class="text-sm">You need <b class="text-amber-500 inline-flex items-center gap-1">${item.cost - (userCoins || 0)} ${getGoldCoinHtml(15)}</b> more to purchase <b>${item.name}</b>.</p><p class="text-[11px] text-gray-400 mt-2">Complete attendance, daily quizzes, and LeetCode problems to earn coins!</p>`,
          confirmButtonColor: '#f59e0b'
        });
        return;
      }
    }

    const unlockCost = isStaff ? 0 : item.cost;
    const result = await Swal.fire({
      title: `Unlock ${item.name}?`,
      html: `<div class="text-center"><p>Cost: <b class="text-amber-500 inline-flex items-center gap-1">${unlockCost} ${getGoldCoinHtml(15)}</b></p><p class="text-sm text-gray-400 mt-1">Rarity: ${item.rarity}</p></div>`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#f59e0b',
      confirmButtonText: 'Unlock'
    });
    if (!result.isConfirmed) return;

    try {
      await axios.post('/gamification/shop/unlock', { itemId: item._id });
      Swal.fire({ icon: 'success', title: `${item.name} unlocked!`, timer: 1500, showConfirmButton: false });
      fetchCatalog();
      if (fetchCounts) fetchCounts();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.message || 'Failed' });
    }
  };

  const showItemInfo = (item) => {
    let explanation;
    if (item.achievementRequired) {
      explanation = `
        <div class="text-left space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <p><b>Exclusive Reward:</b> This item cannot be bought with coins.</p>
          <p><b>Requirement:</b> You must earn the <span class="font-bold text-indigo-500">${item.achievementRequired}</span> achievement badge.</p>
          <p class="text-xs text-slate-400">Achievements are awarded for milestones like top ranking in mock drives, attendance streaks, or completing tasks.</p>
        </div>
      `;
    } else if (item.requiredLevel > 1) {
      explanation = `
        <div class="text-left space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <p><b>Level Lock:</b> This item is locked until you reach Level ${item.requiredLevel}.</p>
          <p><b>How to unlock:</b> Earn XP by solving LeetCode problems, finishing assignments, and checking in daily to level up!</p>
        </div>
      `;
    } else if (item.cost === 0) {
      explanation = `
        <div class="text-left space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <p><b>Free Item:</b> This item is unlocked by default for everyone!</p>
          <p>Click the <b>Equip</b> button to apply it to your profile.</p>
        </div>
      `;
    } else {
      explanation = `
        <div class="text-left space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <p>${getGoldCoinHtml(15)} <b>Shop Item:</b> Costs <span class="font-bold text-amber-500">${item.cost} Coins</span> to unlock.</p>
          <p><b>Earn Coins:</b> Complete daily attendance, daily quizzes, and solve LeetCode assignments to pile up coins!</p>
        </div>
      `;
    }

    Swal.fire({
      title: item.name,
      html: `
        <div class="space-y-4">
          <div class="flex items-center justify-center p-2 bg-slate-100 dark:bg-slate-900 rounded-2xl">
            <span class="text-xs font-bold text-white px-2 py-1 rounded-full ${RARITY_COLORS[item.rarity]?.badge || 'bg-slate-500'}">${item.rarity} ${item.category.toUpperCase()}</span>
          </div>
          <p class="text-xs italic text-slate-500 text-center">"${item.description || 'No description available'}"</p>
          <hr class="border-slate-200 dark:border-slate-700/50" />
          ${explanation}
        </div>
      `,
      confirmButtonText: 'Got it',
      confirmButtonColor: '#8b5cf6',
      background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
      color: document.documentElement.classList.contains('dark') ? '#ffffff' : '#0f172a'
    });
  };

  const handleEquip = async (item) => {
    try {
      await axios.post('/gamification/shop/equip', { category: item.category, value: item.value });
      if (item.category === 'theme') {
        localStorage.setItem('theme-color', item.value || 'Emerald');
        window.dispatchEvent(new CustomEvent('ssms-theme-change', { detail: { theme: item.value || 'Emerald' } }));
      }
      fetchCatalog();
      if (fetchCounts) fetchCounts();
    } catch (err) {
      console.error('Equip error:', err);
      Swal.fire({
        icon: 'error',
        title: 'Cannot Equip',
        text: err.response?.data?.message || 'Unable to equip this item right now.',
        confirmButtonColor: '#6366f1'
      });
    }
  };

  const handleUnequip = async (item) => {
    try {
      await axios.post('/gamification/shop/equip', { category: item.category, value: '' });
      if (item.category === 'theme') {
        localStorage.setItem('theme-color', 'Emerald');
        window.dispatchEvent(new CustomEvent('ssms-theme-change', { detail: { theme: 'Emerald' } }));
      }
      fetchCatalog();
      if (fetchCounts) fetchCounts();
    } catch (err) {
      console.error('Unequip error:', err);
    }
  };

  const handleBuyDiamond = async (qtyOverride = diamondQty) => {
    const qty = Math.min(10, Math.max(1, Number(qtyOverride) || 1));
    const isUserAdmin = authUser?.role === 'admin' || authUser?.role === 'mentor';
    if (!isUserAdmin && gamificationData?.isBankFrozen) {
      Swal.fire({
        icon: 'warning',
        title: 'SR Bank Account Frozen',
        text: gamificationData?.bankFrozenReason
          ? `Your bank account is frozen (${gamificationData.bankFrozenReason}). You cannot buy Diamonds until unfrozen.`
          : 'Your SR Bank account is frozen by your Mentor/Admin. You cannot spend coins until unfrozen.',
        confirmButtonColor: '#0284c7'
      });
      return;
    }

    const coinCost = (gamificationData?.diamondPriceCoins || 1000) * qty;
    const xpCost = (gamificationData?.diamondPriceXP || 100) * qty;
    const currentCoins = Number(userCoins ?? gamificationData?.coins ?? 0);
    const currentXP = Number(gamificationData?.points ?? 0);

    if (currentCoins < coinCost) {
      Swal.fire({
        icon: 'warning',
        title: 'Insufficient Coins',
        text: `You need ${coinCost.toLocaleString()} Coins (have ${currentCoins.toLocaleString()}).`,
        confirmButtonColor: '#0ea5e9'
      });
      return;
    }
    if (currentXP < xpCost) {
      Swal.fire({
        icon: 'warning',
        title: 'Insufficient XP',
        text: `You need ${xpCost.toLocaleString()} XP (have ${currentXP.toLocaleString()}).`,
        confirmButtonColor: '#0ea5e9'
      });
      return;
    }

    const confirm = await Swal.fire({
      title: `Buy ${qty} Hint Diamond${qty > 1 ? 's' : ''}?`,
      html: `
        <div style="font-size:13px;line-height:1.6;">
          <p>Spend <b style="color:#f59e0b;">${coinCost.toLocaleString()} Coins</b> + <b style="color:#38bdf8;">${xpCost.toLocaleString()} XP</b></p>
          <p style="margin-top:6px;font-size:12px;color:#64748b;">After XP deduction, your <b>Level &amp; League</b> will recalculate automatically.</p>
          <p style="margin-top:6px;font-size:12px;color:#0ea5e9;">Use <b>1 💎</b> in SaRu IDE to reveal 1 hidden test case (after passing ≥ 25% of hidden cases).</p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#0ea5e9',
      confirmButtonText: `Buy ${qty} 💎`
    });
    if (!confirm.isConfirmed) return;

    try {
      setBuyingDiamond(true);
      const { data } = await axios.post('/gamification/buy-diamond', { quantity: qty });
      const levelNote = data?.levelChanged || data?.leagueChanged
        ? ` Level: ${data.level} (${data.league})`
        : '';
      Swal.fire({
        icon: 'success',
        title: `💎 +${qty} Diamond${qty > 1 ? 's' : ''} Added!`,
        text: `You now have ${data.diamonds} Diamond${data.diamonds === 1 ? '' : 's'}.${levelNote}`,
        timer: 2600,
        showConfirmButton: false
      });
      if (fetchCounts) await fetchCounts();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Purchase Failed', text: err.response?.data?.message || 'Could not buy Diamond.' });
    } finally {
      setBuyingDiamond(false);
    }
  };

  const handleBuyChest = async (chestType, cost) => {
    const isUserAdmin = authUser?.role === 'admin' || authUser?.role === 'mentor';
    if (!isUserAdmin && gamificationData?.isBankFrozen) {
      Swal.fire({
        icon: 'warning',
        title: 'SR Bank Account Frozen',
        text: gamificationData?.bankFrozenReason
          ? `Your bank account is frozen (${gamificationData.bankFrozenReason}). You cannot purchase Mystery Boxes until unfrozen.`
          : 'Your SR Bank account is frozen by your Mentor/Admin. You cannot spend coins until unfrozen.',
        confirmButtonColor: '#0284c7'
      });
      return;
    }
    const displayCost = isUserAdmin ? 0 : cost;
    const result = await Swal.fire({
      title: `Buy ${chestType} Chest?`,
      html: `Spend <span class="text-amber-500 font-bold inline-flex items-center gap-1">${displayCost} ${getGoldCoinHtml(15)}</span> for a ${chestType} Chest?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#f59e0b',
      confirmButtonText: 'Buy'
    });
    if (!result.isConfirmed) return;

    try {
      await axios.post('/gamification/buy-chest', { chestType });
      Swal.fire({ icon: 'success', title: `Chest purchased!`, text: `Check your inventory below to open it.`, timer: 2000, showConfirmButton: false });
      if (fetchCounts) fetchCounts();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.message || 'Failed to buy chest' });
    }
  };

  const level = gamificationData?.level || 1;
  const league = gamificationData?.league || 'Bronze';
  const pct = gamificationData?.pct || 0;
  const chests = gamificationData?.treasureChests || [];
  const canSpin = gamificationData?.canSpin;
  const canClaimDaily = gamificationData?.canClaimDailyLogin;

  const TABS = [
    { id: 'shop', label: 'Shop', icon: <ShoppingBag size={16} /> },
    { id: 'daily', label: 'Daily & Quests', icon: <Gift size={16} /> },
    { id: 'bank', label: 'SR Bank', icon: <Landmark size={16} /> },
    { id: 'streaks', label: 'Streaks', icon: <Flame size={16} /> },
    { id: 'achievements', label: 'Achievements', icon: <Trophy size={16} /> },
    { id: 'friends', label: 'Friends', icon: <Users size={16} /> },
    { id: 'guide', label: 'How to Earn', icon: <Info size={16} /> },
    { id: 'history', label: 'History', icon: <History size={16} /> }
  ];

  const CATEGORIES = ['avatar', 'border', 'title', 'theme', 'effect', 'pet', 'namecolor'];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Hero Header */}
      {authUser?.role === 'admin' || authUser?.role === 'mentor' ? (
        <div className="relative bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-700 p-8 rounded-3xl text-white shadow-xl shadow-blue-500/20 overflow-hidden">
          <div className="absolute top-0 right-0 w-72 h-72 bg-white/5 rounded-full blur-3xl -mr-24 -mt-24"></div>
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-sky-400/10 rounded-full blur-3xl -ml-12 -mb-12"></div>
          <div className="relative z-10">
            <h1 className="text-3xl font-extrabold flex items-center gap-3">
              <Sparkles className="text-amber-300" size={32} /> Cosmetics Closet
            </h1>
            <p className="text-sky-100 mt-2 font-medium">
              Equip any cosmetic customizations to your {authUser?.role === 'mentor' ? 'mentor' : 'administrator'} account instantly for free!
            </p>
          </div>
        </div>
      ) : (
        <div className="relative bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-700 p-8 rounded-3xl text-white shadow-xl shadow-purple-500/20 overflow-hidden">
          <div className="absolute top-0 right-0 w-72 h-72 bg-white/5 rounded-full blur-3xl -mr-24 -mt-24"></div>
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-amber-400/10 rounded-full blur-3xl -ml-12 -mb-12"></div>
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <h1 className="text-3xl font-extrabold flex items-center gap-3">
                <Sparkles className="text-amber-300" size={32} /> Gamification Hub
              </h1>
              <p className="text-purple-100 mt-2 font-medium">Earn rewards, unlock items, track your progress!</p>
            </div>
            <div className="flex items-center gap-4">
              {/* Level Badge */}
              <div className="text-center">
                <div className="w-16 h-16 rounded-full bg-white/10 border-2 border-white/30 flex items-center justify-center backdrop-blur-sm">
                  <span className="text-2xl font-black">{level}</span>
                </div>
                <p className="text-xs text-purple-200 mt-1 font-bold">Level</p>
              </div>
              {/* League */}
              <div className="text-center">
                <div className="w-16 h-16 rounded-full bg-white/10 border-2 border-white/30 flex items-center justify-center backdrop-blur-sm">
                  <LeagueSvgIcon league={league} size={42} animated />
                </div>
                <p className="text-xs text-purple-200 mt-1 font-bold">{league}</p>
              </div>
              {/* Coins */}
              <div className="text-center">
                <div className="w-16 h-16 rounded-full bg-amber-500/20 border-2 border-amber-400/50 flex items-center justify-center backdrop-blur-sm">
                  <span className="text-lg font-black text-amber-300">{userCoins}</span>
                </div>
                <p className="text-xs text-purple-200 mt-1 font-bold">Coins</p>
              </div>
            </div>
          </div>
          {/* XP Progress */}
          <div className="relative z-10 mt-4">
            <div className="flex items-center justify-between text-xs text-purple-200 mb-1">
              <span>XP: {gamificationData?.xpInLevel || 0} / {gamificationData?.levelTargetXP || 100}</span>
              <span>Level {level} → {level + 1}</span>
            </div>
            <div className="w-full h-3 bg-purple-900/50 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-500 gami-xp-bar rounded-full transition-all duration-700"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {authUser?.role === 'student' && gamificationData?.isBankFrozen && (
        <div className="px-4 py-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border-2 border-sky-300 dark:border-sky-700/70 text-sky-900 dark:text-sky-100 flex items-center justify-between gap-3 shadow-sm">
          <div className="text-xs space-y-0.5">
            <p className="font-black text-sm text-sky-950 dark:text-white">
              SR Bank Account Frozen — Coin Spending Paused
            </p>
            <p className="font-semibold text-sky-800 dark:text-sky-200">
              Purchases, Mystery Boxes, Spin Tickets, and transfers are disabled until your Mentor/Admin unfreezes your account.{gamificationData?.bankFrozenReason ? ` Reason: ${gamificationData.bankFrozenReason}` : ''}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-rose-600 text-white shrink-0">
            Frozen
          </span>
        </div>
      )}

      {/* Tab Navigation */}
      {authUser?.role !== 'admin' && authUser?.role !== 'mentor' && (
        <div className="flex overflow-x-auto gap-2 p-1.5 bg-slate-100 dark:bg-slate-800/80 rounded-2xl border border-slate-200/50 dark:border-slate-700/60 custom-scrollbar shrink-0">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => handleSelectTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg shadow-indigo-500/20'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-700/40'
              }`}
            >
              {tab.icon} {tab.label}
              {tab.id === 'daily' && canClaimDaily && (
                <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
              )}
              {tab.id === 'achievements' && (gamificationData?.claimableAchievementCount || achievements?.totalClaimableCount || 0) > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black leading-tight animate-pulse">
                  {gamificationData?.claimableAchievementCount || achievements?.totalClaimableCount}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Tab Content */}
      {activeTab === 'shop' && (
        <div className="space-y-4">
          {/* Hint Diamonds Card — Buy with 1,000 Coins + 100 XP, use in SaRu IDE */}
          {authUser?.role !== 'admin' && authUser?.role !== 'mentor' && (() => {
            const dCoins = gamificationData?.diamondPriceCoins || 1000;
            const dXP = gamificationData?.diamondPriceXP || 100;
            const ownedDiamonds = Number(gamificationData?.diamonds || 0);
            const curCoins = Number(userCoins ?? gamificationData?.coins ?? 0);
            const curXP = Number(gamificationData?.points ?? 0);
            const totalCoinCost = dCoins * diamondQty;
            const totalXPCost = dXP * diamondQty;
            const canAfford = curCoins >= totalCoinCost && curXP >= totalXPCost && !gamificationData?.isBankFrozen;
            return (
              <div className="relative overflow-hidden rounded-2xl border border-cyan-400/40 bg-gradient-to-r from-slate-900 via-sky-950/90 to-indigo-950/90 p-5 text-white shadow-lg shadow-cyan-500/15">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-2xl shrink-0">
                      💎
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-white">Hint Diamonds</h3>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-cyan-500/25 border border-cyan-400/50 text-cyan-200">
                          Owned: {ownedDiamonds} 💎
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1">
                        Price: <b className="text-amber-300">{dCoins.toLocaleString()} Coins</b> + <b className="text-sky-300">{dXP.toLocaleString()} XP</b> each. Use <b>1 💎</b> in <b>SaRu IDE</b> to reveal 1 hidden test case after passing ≥ 25% of hidden tests.
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Note: Deducting XP recalculates your Level &amp; League automatically. Submit unlocks at ≥ 50% hidden tests passed.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="inline-flex rounded-xl bg-slate-950/70 border border-slate-700 p-0.5">
                      {[1, 2, 5].map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => setDiamondQty(q)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                            diamondQty === q ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {q}x
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={buyingDiamond || !canAfford}
                      onClick={() => handleBuyDiamond(diamondQty)}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:from-cyan-300 hover:to-sky-400 disabled:opacity-45 text-slate-950 text-xs font-black shadow-lg shadow-cyan-500/25 cursor-pointer inline-flex items-center gap-1.5"
                    >
                      {buyingDiamond ? 'Buying…' : `Buy ${diamondQty} 💎 (${totalCoinCost.toLocaleString()} + ${totalXPCost} XP)`}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Category Pills */}
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map(cat => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold capitalize transition-all ${
                  activeCategory === cat
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
                }`}
              >
                {CATEGORY_ICONS[cat]} {cat}s
              </button>
            ))}
          </div>

          {activeCategory === 'avatar' && (
            <div className="p-4 bg-gradient-to-r from-yellow-500/10 to-amber-500/10 border border-amber-500/30 rounded-2xl flex items-start gap-3 shadow-sm">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0">
                <Trophy size={18} className="text-amber-500" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-amber-500 dark:text-amber-400">Custom Profile Photo Privilege</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Only the <b>Top #1 student on the leaderboard</b> is allowed to upload and keep their own custom photo! Go to your <b>My Profile</b> page to upload yours once unlocked. All other ranks must buy/equip character avatars from the shop below.
                </p>
              </div>
            </div>
          )}

          {activeCategory === 'theme' && (
            <div className="p-4 bg-gradient-to-r from-theme-primary/10 via-theme-accent/10 to-transparent border border-theme-primary/25 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-theme-primary/15 flex items-center justify-center shrink-0">
                  <Palette size={18} className="text-theme-primary" />
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-800 dark:text-white flex items-center gap-2">
                    Signature Workspace Themes
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-theme-primary/15 text-theme-primary border border-theme-primary/30">
                      Active: {gamificationData?.currentTheme || 'Emerald'}
                    </span>
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Each theme transforms your entire SRMS27 workspace — animated atmospheric backdrop, tinted sidebar &amp; header HUD, glass panels, glowing buttons, and typography.
                  </p>
                </div>
              </div>
              {gamificationData?.currentTheme && gamificationData.currentTheme !== 'Emerald' && (
                <button
                  onClick={() => handleUnequip({ category: 'theme' })}
                  className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
                >
                  Reset to Emerald Classic
                </button>
              )}
            </div>
          )}

          {loading ? <Loader /> : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {catalog.map(item => {
                const rarity = RARITY_COLORS[item.rarity] || RARITY_COLORS.Common;
                return (
                  <div key={item._id} className={`group relative rounded-2xl border ${rarity.border} ${rarity.bg} p-4 flex flex-col items-center transition-all duration-300 transform hover:-translate-y-1.5 hover:shadow-xl ${rarity.glow}`}>
                    {/* Rarity Badge */}
                    <span className={`absolute top-2 right-2 text-[9px] font-bold text-white px-2 py-0.5 rounded-full ${rarity.badge}`}>
                      {item.rarity}
                    </span>

                    {/* FREE Badge */}
                    {item.cost === 0 && item.isPurchasable !== false && (
                      <span className="absolute top-2 left-8 text-[9px] font-black text-white px-2 py-0.5 rounded-full bg-emerald-500 shadow-lg shadow-emerald-500/40 animate-pulse z-10">
                        FREE
                      </span>
                    )}

                    {/* Info Button */}
                    <button
                      onClick={(e) => { e.stopPropagation(); showItemInfo(item); }}
                      className="absolute top-2 left-2 w-5 h-5 rounded-full bg-white/80 dark:bg-slate-700/80 border border-slate-200 dark:border-slate-600 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 hover:bg-violet-100 dark:hover:bg-violet-900/50 z-20"
                      title="How to get this item"
                    >
                      <Info size={12} className="text-violet-500" />
                    </button>

                    {/* Preview Wrapper */}
                    {['theme', 'effect', 'namecolor'].includes(item.category) ? (
                      <div className="w-full h-20 bg-slate-900/10 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700/50 flex items-center justify-center overflow-hidden my-2 rounded-2xl shadow-inner transition-colors group-hover:border-violet-500/30">
                        {item.category === 'theme' ? (
                          item.themeConfig?.primary ? (
                            <div
                              className="w-full h-full flex flex-col items-center justify-center gap-1 p-2"
                              style={{
                                background: `linear-gradient(135deg, ${item.themeConfig.primary} 0%, ${item.themeConfig.accent || item.themeConfig.primary} 100%)`
                              }}
                            >
                              <span className="px-2 py-0.5 rounded-full bg-black/35 backdrop-blur-sm text-white text-[9px] font-black uppercase tracking-wider">
                                Festival Edition
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span className="w-3.5 h-3.5 rounded-full border border-white shadow-sm" style={{ backgroundColor: item.themeConfig.primary }} />
                                <span className="w-3.5 h-3.5 rounded-full border border-white shadow-sm" style={{ backgroundColor: item.themeConfig.accent || item.themeConfig.primary }} />
                              </div>
                            </div>
                          ) : (
                            getThemePreviewComponent(item.value)
                          )
                        ) : item.category === 'effect' ? (
                          getEffectPreviewComponent(item.value)
                        ) : (
                          getNamecolorPreview(item)
                        )}
                      </div>
                    ) : (
                      <div className="w-20 h-20 rounded-full bg-slate-900/10 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700/50 flex items-center justify-center overflow-hidden my-2 shadow-inner transition-colors group-hover:border-violet-500/30">
                        {item.category === 'avatar' ? (
                          <img 
                            src={resolveMediaUrl(item.imageUrl || item.value || '', { fallback: '/logo.png' })} 
                            alt={item.name} 
                            onError={(e) => handleMediaImgError(e, item.imageUrl || item.value || '', '/logo.png')}
                            className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3" 
                          />
                        ) : item.category === 'border' ? (
                          <div className={`w-14 h-14 rounded-full border-3 ${getBorderPreviewClass(item.value)} transition-transform duration-300 group-hover:scale-110`}></div>
                        ) : item.category === 'title' ? (
                          <span className={`text-[10px] font-extrabold text-center px-2 py-1 rounded-full border transition-transform duration-300 group-hover:scale-105 ${getTitleEffectClass(item.value)}`}>
                            {item.value}
                          </span>
                        ) : item.category === 'pet' ? (
                          <span className="text-3xl transition-transform duration-300 group-hover:scale-110">
                            {PET_EMOJIS[item.value] || <Sparkles size={24} className="text-amber-400" />}
                          </span>
                        ) : (
                          <span className="text-2xl transition-transform duration-300 group-hover:scale-110">{CATEGORY_ICONS[item.category]}</span>
                        )}
                      </div>
                    )}

                    <h3 className="text-sm font-bold text-slate-800 dark:text-white text-center mt-1">{item.name}</h3>
                    {item.description && <p className="text-[10px] text-slate-500 text-center mt-0.5 line-clamp-2">{item.description}</p>}

                    {/* Level Req */}
                    {item.requiredLevel > 1 && (
                      <span className="text-[10px] text-violet-400 font-bold mt-1">Req. Level {item.requiredLevel}</span>
                    )}

                    {/* Actions */}
                    <div className="mt-auto pt-2 w-full">
                      {item.isEquipped ? (
                        <button
                          onClick={() => handleUnequip(item)}
                          className="w-full py-1.5 bg-emerald-500/20 hover:bg-red-500/20 text-emerald-400 hover:text-red-400 text-xs font-bold rounded-xl border border-emerald-500/30 hover:border-red-500/30 transition-colors group cursor-pointer"
                        >
                          <span className="group-hover:hidden inline-flex items-center gap-1"><Check size={12} /> Equipped</span>
                          <span className="hidden group-hover:inline">Unequip</span>
                        </button>
                      ) : item.isUnlocked ? (
                        <button
                          onClick={() => handleEquip(item)}
                          className="w-full py-1.5 bg-violet-500/20 hover:bg-violet-500/30 text-violet-400 text-xs font-bold rounded-xl border border-violet-500/30 transition-colors"
                        >
                          Equip
                        </button>
                      ) : item.isPurchasable === false && item.cost === 0 ? (
                        <button
                          onClick={() => showItemInfo(item)}
                          className="w-full py-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 text-xs font-bold rounded-xl border border-indigo-500/30 transition-colors flex items-center justify-center gap-1"
                        >
                          <Info size={12} /> How to Get
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUnlock(item)}
                          disabled={level < (item.requiredLevel || 1)}
                          className={`w-full py-1.5 text-xs font-bold rounded-xl border transition-colors ${
                            item.cost === 0
                              ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border-emerald-500/30'
                              : (userCoins || 0) < item.cost
                                ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-500/80 border-amber-500/20'
                                : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 border-amber-500/30'
                          } disabled:opacity-40 disabled:cursor-not-allowed`}
                        >
                          {item.cost === 0 ? 'FREE' : <span className="inline-flex items-center justify-center gap-1">{item.cost} <GoldCoinIcon size={13} /></span>}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {catalog.length === 0 && (
                <div className="col-span-full text-center py-12 text-slate-500">
                  <ShoppingBag size={40} className="mx-auto mb-3 opacity-40" />
                  <p className="font-bold">No items in this category yet</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'daily' && (() => {
        const coreQuests = dailyQuests.filter(q => q.questKey !== 'daily_combo');
        const comboQuest = dailyQuests.find(q => q.questKey === 'daily_combo');
        const completedCoreCount = coreQuests.filter(q => q.completed).length;
        const readyToClaimCount = dailyQuests.filter(q => q.completed && !q.claimed).length;
        const streakCount = Math.max(0, Number(gamificationData?.dailyLoginStreak) || 0);
        const dayIndex = canClaimDaily
          ? (streakCount % 7)
          : (streakCount > 0 ? ((streakCount - 1) % 7) : 0);
        return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Daily Login Card with 7-Day Preview Strip */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-13 h-13 bg-amber-100 dark:bg-amber-900/30 rounded-2xl flex items-center justify-center">
                  <GiftBox3DSvg size={36} animated={canClaimDaily} />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Daily Login</h3>
                  <p className="text-sm text-slate-500">Streak: <span className="font-black text-amber-500">{gamificationData?.dailyLoginStreak || 0} days</span></p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[10px] font-black text-amber-700 dark:text-amber-300 uppercase">
                Day 7 = Silver Box
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7].map((dayNum, i) => {
                const isDone = canClaimDaily ? i < dayIndex : i <= dayIndex;
                const isCurrent = canClaimDaily && i === dayIndex;
                return (
                  <div
                    key={dayNum}
                    className={`rounded-xl border py-1.5 px-0.5 text-center transition-all ${
                      isDone
                        ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700/60'
                        : isCurrent
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 ring-1 ring-amber-400/50'
                          : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-700/50'
                    }`}
                  >
                    <p className="text-[9px] font-bold text-slate-400">D{dayNum}</p>
                    <div className="flex justify-center my-0.5">
                      {dayNum === 7 ? <ChestSvgIcon type="Silver" size={18} /> : <GoldCoinIcon size={14} />}
                    </div>
                    <p className={`text-[9px] font-black ${isDone ? 'text-emerald-600 dark:text-emerald-400' : isCurrent ? 'text-amber-600 dark:text-amber-300' : 'text-slate-400'}`}>
                      {isDone ? 'OK' : '+10'}
                    </p>
                  </div>
                );
              })}
            </div>

            <button
              onClick={() => setDailyOpen(true)}
              disabled={!canClaimDaily}
              className={`w-full py-3 rounded-2xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
                canClaimDaily
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/30 hover:brightness-105 cursor-pointer'
                  : 'bg-slate-100 dark:bg-slate-700 text-slate-400 dark:text-slate-500 cursor-not-allowed'
              }`}
            >
              {canClaimDaily ? (
                <><Gift size={16} /> Claim Daily Reward</>
              ) : (
                <><CheckCircle2 size={16} className="text-emerald-500" /> Claimed Today</>
              )}
            </button>
          </div>

          {/* Spin Wheel Card */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-13 h-13 bg-violet-100 dark:bg-violet-900/30 rounded-2xl flex items-center justify-center">
                  <SpinWheelEmblemSvg size={38} animated={canSpin} />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">SR Lucky Spin Wheel</h3>
                  <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                    <span>Free Today: <span className="font-black text-emerald-500">{gamificationData?.freeSpinsLeft ?? 0}/{gamificationData?.dailySpinLimit ?? 1}</span></span>
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800/60 text-[10px] font-black text-violet-700 dark:text-violet-300 uppercase">
                1 Free / Day
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-center">
              {[
                { label: '500–10K', sub: 'Coins', cls: 'text-amber-600 dark:text-amber-400' },
                { label: '500–1.5K', sub: 'XP', cls: 'text-violet-600 dark:text-violet-400' },
                { label: '2,000', sub: 'Bonus', cls: 'text-pink-600 dark:text-pink-400' },
                { label: 'Gold', sub: 'Box', cls: 'text-indigo-600 dark:text-indigo-400' }
              ].map(p => (
                <div key={p.sub} className="rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-700/50 py-2 px-1">
                  <p className={`text-[11px] font-black ${p.cls}`}>{p.label}</p>
                  <p className="text-[9px] font-bold text-slate-400 uppercase">{p.sub}</p>
                </div>
              ))}
            </div>
            <button
              onClick={() => setSpinOpen(true)}
              className={`w-full py-3 rounded-2xl font-bold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer ${
                canSpin
                  ? 'bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-lg shadow-violet-500/30 hover:brightness-105'
                  : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
              }`}
            >
              <Sparkles size={16} />
              {canSpin ? 'Spin Now!' : 'Daily Spin Used • View Wheel'}
            </button>
          </div>

          {/* Daily Quests */}
          <div className="md:col-span-2 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Target size={20} className="text-indigo-500" /> Daily Quests
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-700/60 text-indigo-600 dark:text-indigo-300 text-[11px] font-black">
                    {completedCoreCount} / {coreQuests.length || 5} Done
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                  <span>Auto-tracked daily targets (IST).</span>
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                    <Clock size={11} /> Resets in {formatHMCountdown(resetCountdownMs)}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {readyToClaimCount > 0 && (
                  <button
                    onClick={handleClaimAllQuests}
                    disabled={claimingAllQuests}
                    className="sunday-shine-pill px-4 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 text-slate-950 text-xs font-black shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Sparkles size={13} />
                    {claimingAllQuests ? 'Claiming...' : `Claim All (${readyToClaimCount})`}
                  </button>
                )}
                <button
                  onClick={fetchDailyQuests}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={12} className={questsLoading ? 'animate-spin' : ''} />
                  {questsLoading ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>
            </div>

            {comboQuest && (() => {
              const comboPct = Math.min(100, Math.round(((comboQuest.progress || 0) / Math.max(1, comboQuest.target || 5)) * 100));
              return (
                <div className={`rounded-2xl border-2 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all ${
                  comboQuest.claimed
                    ? 'bg-emerald-50/50 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-700/60'
                    : comboQuest.completed
                      ? 'sunday-shine-card bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 dark:from-amber-950/40 dark:via-slate-900 dark:to-orange-950/30 border-amber-400'
                      : 'bg-gradient-to-r from-indigo-50/60 via-violet-50/40 to-amber-50/40 dark:from-slate-900/70 dark:via-indigo-950/25 dark:to-amber-950/20 border-indigo-200/80 dark:border-indigo-700/50'
                }`}>
                  <div className="flex items-center gap-3.5 min-w-0 flex-1 relative z-10">
                    <QuestIconBadge questKey="daily_combo" size={44} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-black text-slate-900 dark:text-white">{comboQuest.title}</h4>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-[10px] font-black inline-flex items-center gap-1">
                          +{comboQuest.reward?.coins || 500} <GoldCoinIcon size={11} /> • +{comboQuest.reward?.xp || 250} XP • Silver Box
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{comboQuest.description}</p>
                      <div className="mt-2 h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-emerald-500 gami-xp-bar transition-all duration-500"
                          style={{ width: `${comboPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 relative z-10">
                    {comboQuest.claimed ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-black">
                        <CheckCircle2 size={14} /> Combo Claimed
                      </span>
                    ) : comboQuest.completed ? (
                      <button
                        onClick={() => handleClaimQuest(comboQuest)}
                        disabled={claimingQuestId === comboQuest._id}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-black shadow-md cursor-pointer disabled:opacity-60"
                      >
                        {claimingQuestId === comboQuest._id ? 'Claiming...' : 'Claim Grand Combo'}
                      </button>
                    ) : (
                      <span className="px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-600 dark:text-slate-300">
                        {comboQuest.progress || 0} / {comboQuest.target || 5}
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}

            {questsLoading && coreQuests.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400">Loading today&apos;s quests...</div>
            ) : coreQuests.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400">No daily quests active right now.</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {coreQuests.map((quest) => {
                  const pctDone = Math.min(100, Math.round(((quest.progress || 0) / Math.max(1, quest.target || 1)) * 100));
                  const quickLink = QUEST_QUICK_LINKS[quest.questKey];
                  return (
                    <div
                      key={quest._id}
                      className={`p-4 rounded-2xl border transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md ${
                        quest.claimed
                          ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/50'
                          : quest.completed
                            ? 'bg-amber-50/55 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700/60 shadow-sm'
                            : 'bg-slate-50/80 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-3 min-w-0">
                          <QuestIconBadge questKey={quest.questKey} size={38} />
                          <div className="min-w-0">
                            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">{quest.title}</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{quest.description}</p>
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] font-black px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                          +{quest.reward?.coins || 0} <GoldCoinIcon size={11} />
                          {quest.reward?.xp ? ` • +${quest.reward.xp} XP` : ''}
                        </span>
                      </div>

                      {quest.reward?.chestType && (
                        <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800/50 text-[10px] font-black text-cyan-700 dark:text-cyan-300">
                          <ChestSvgIcon type={quest.reward.chestType} size={16} /> +1 {quest.reward.chestType} Mystery Box
                        </div>
                      )}

                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                          <span>Progress: {quest.progress || 0} / {quest.target || 1}</span>
                          <span>{pctDone}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              quest.completed ? 'bg-gradient-to-r from-emerald-400 to-teal-500 gami-xp-bar' : 'bg-gradient-to-r from-indigo-500 to-violet-500'
                            }`}
                            style={{ width: `${pctDone}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        {quest.claimed ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 size={14} /> Reward Claimed
                          </span>
                        ) : quest.completed ? (
                          <button
                            onClick={() => handleClaimQuest(quest)}
                            disabled={claimingQuestId === quest._id}
                            className="w-full py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-105 text-white text-xs font-extrabold shadow-sm transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            <Sparkles size={13} />
                            {claimingQuestId === quest._id ? 'Claiming...' : 'Claim Quest Reward'}
                          </button>
                        ) : (
                          <>
                            <span className="text-[11px] font-semibold text-slate-400">In Progress</span>
                            {quest.questKey === 'daily_spin' ? (
                              <button
                                onClick={() => setSpinOpen(true)}
                                className="inline-flex items-center gap-1 text-[11px] font-black text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                              >
                                Open Wheel <ArrowRight size={11} />
                              </button>
                            ) : quickLink ? (
                              <Link
                                to={quickLink.to}
                                className="inline-flex items-center gap-1 text-[11px] font-black text-indigo-600 dark:text-indigo-400 hover:underline"
                              >
                                {quickLink.label} <ArrowRight size={11} />
                              </Link>
                            ) : null}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Mystery Box Inventory */}
          <div className="md:col-span-2 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-cyan-100 dark:bg-cyan-900/30 rounded-2xl flex items-center justify-center">
                  <ChestSvgIcon type="Diamond" size={34} animated={chests.length > 0} />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Your Mystery Box Vault</h3>
                  <p className="text-sm text-slate-500">{chests.length} unopened box{chests.length === 1 ? '' : 'es'}</p>
                </div>
              </div>
            </div>
            {chests.length > 0 ? (
              <TreasureChest chests={chests} onChestOpened={() => { if (fetchCounts) fetchCounts(); }} />
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                No unopened Mystery Boxes right now. Buy one below, win one from Spin Wheel, or complete Daily Quests!
              </p>
            )}
          </div>

          {/* Mystery Chest Shop (All 5 Tiers — 1 per week limit for students) */}
          <div className="md:col-span-2 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            {(() => {
              const isStaff = authUser?.role === 'admin' || authUser?.role === 'mentor';
              const weeklyUsed = !isStaff && Boolean(gamificationData?.mysteryBoxPurchasedThisWeek);
              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                      <ShoppingBag size={20} className="text-amber-500" /> Mystery Box Store
                    </h3>
                    {!isStaff && (
                      <span
                        className={`px-3 py-1 rounded-full text-[11px] font-extrabold border ${
                          weeklyUsed
                            ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                            : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {weeklyUsed ? '1 / 1 Used This Week • Resets Mon 12 AM IST' : 'Limit: 1 Box / Week (1 Left)'}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                    {[
                      { type: 'Bronze', cost: gamificationData?.mysteryBoxPrices?.Bronze || 600, color: 'text-amber-700 dark:text-amber-500', desc: '0–1,500 coins' },
                      { type: 'Silver', cost: gamificationData?.mysteryBoxPrices?.Silver || 2500, color: 'text-slate-500 dark:text-slate-300', desc: '0–6,000 + rare drop' },
                      { type: 'Gold', cost: gamificationData?.mysteryBoxPrices?.Gold || 7500, color: 'text-yellow-600 dark:text-yellow-400', desc: '0–18,000 + rare chance' },
                      { type: 'Diamond', cost: gamificationData?.mysteryBoxPrices?.Diamond || 15000, color: 'text-cyan-600 dark:text-cyan-400', desc: '0–40,000 + epic drops' },
                      { type: 'Legendary', cost: gamificationData?.mysteryBoxPrices?.Legendary || 30000, color: 'text-purple-600 dark:text-purple-400', desc: '0–90,000 jackpot' }
                    ].map((chest) => (
                      <div key={chest.type} className="flex flex-col items-center justify-between p-4 bg-slate-50 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-700/50 rounded-2xl transition-all hover:-translate-y-1 hover:shadow-lg text-center gami-card-float">
                        <div className="flex flex-col items-center">
                          <ChestSvgIcon type={chest.type} size={52} animated={chest.type === 'Legendary' || chest.type === 'Diamond'} />
                          <span className={`text-sm font-extrabold block mt-1 ${chest.color}`}>{chest.type}</span>
                          <p className="text-[10px] text-slate-400 mt-0.5">{chest.desc}</p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 font-extrabold inline-flex items-center gap-1">
                            {chest.cost.toLocaleString()} <GoldCoinIcon size={13} />
                          </p>
                        </div>
                        <button
                          onClick={() => handleBuyChest(chest.type, chest.cost)}
                          disabled={weeklyUsed || ((userCoins || 0) < chest.cost && !isStaff)}
                          className="w-full mt-3 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-105 disabled:from-slate-200 disabled:to-slate-300 dark:disabled:from-slate-800 dark:disabled:to-slate-700 disabled:text-slate-400 text-white font-extrabold text-xs rounded-xl shadow-sm transition-all cursor-pointer disabled:cursor-not-allowed"
                        >
                          {weeklyUsed ? 'Weekly Limit' : 'Buy Box'}
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
        );
      })()}

      {activeTab === 'bank' && (
        <SRBankPanel mode="student" onBalanceChanged={fetchCounts} />
      )}

      {activeTab === 'streaks' && (() => {
        const codingStreak = streaks?.codingStreak || 0;
        const attendanceStreak = streaks?.attendanceStreak || 0;
        const loginStreak = streaks?.dailyLoginStreak || 0;
        const codingMilestones = streaks?.codingMilestones || [];
        const attendanceMilestones = streaks?.attendanceMilestones || [];
        const nextCoding = codingMilestones.find(m => m.days > codingStreak);
        const nextAtt = attendanceMilestones.find(m => m.days > attendanceStreak);
        return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Login Streak */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg flex flex-col items-center text-center gap-2 gami-card-float">
            <Calendar3DSvg size={48} />
            <h3 className="text-4xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{loginStreak}</h3>
            <p className="text-sm font-bold text-slate-500">Daily Login Streak</p>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
              streaks?.canClaimDailyLogin
                ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
            }`}>
              {streaks?.canClaimDailyLogin ? 'Ready to Claim' : 'Claimed Today'}
            </span>
            <p className="text-[11px] text-slate-400">Next chest cycle: Day {7 - (loginStreak % 7)}</p>
          </div>

          {/* Coding Streak */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-orange-200/70 dark:border-orange-800/50 p-6 shadow-lg flex flex-col items-center text-center gap-2 gami-card-float">
            <FlameStreakSvg size={50} active={codingStreak > 0} />
            <h3 className="text-4xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{codingStreak}</h3>
            <p className="text-sm font-bold text-slate-500">Coding Streak</p>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300">
              Best: {streaks?.maxCodingStreak || 0} days
            </span>
            {nextCoding && (
              <div className="w-full mt-1">
                <div className="flex justify-between text-[10px] font-bold text-slate-400 mb-1">
                  <span>Next: {nextCoding.days}d</span>
                  <span>+{nextCoding.coins.toLocaleString()} coins</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-orange-400 to-rose-500 rounded-full transition-all" style={{ width: `${Math.min(100, Math.round((codingStreak / nextCoding.days) * 100))}%` }} />
                </div>
              </div>
            )}
          </div>

          {/* Attendance Streak */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-emerald-200/70 dark:border-emerald-800/50 p-6 shadow-lg flex flex-col items-center text-center gap-2 gami-card-float">
            <Clock3DSvg size={48} />
            <h3 className="text-4xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{attendanceStreak}</h3>
            <p className="text-sm font-bold text-slate-500">Attendance Streak</p>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
              streaks?.hasCheckedInToday
                ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
            }`}>
              {streaks?.hasCheckedInToday ? 'Checked In Today' : 'Check In Pending'}
            </span>
            {nextAtt && (
              <div className="w-full mt-1">
                <div className="flex justify-between text-[10px] font-bold text-slate-400 mb-1">
                  <span>Next: {nextAtt.days}d</span>
                  <span>+{nextAtt.coins.toLocaleString()} coins</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-emerald-400 to-teal-500 rounded-full transition-all" style={{ width: `${Math.min(100, Math.round((attendanceStreak / nextAtt.days) * 100))}%` }} />
                </div>
              </div>
            )}
          </div>

          {/* Coding Milestones */}
          <div className="md:col-span-3 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Flame size={20} className="text-orange-500" /> Coding Streak Milestones
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
              {codingMilestones.map((m) => {
                const reached = codingStreak >= m.days || (streaks?.claimedCodingMilestones || []).includes(m.days);
                return (
                  <div key={m.days} className={`rounded-2xl border p-3.5 text-center transition-all flex flex-col items-center justify-between ${
                    reached ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40 shadow-sm' : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700'
                  }`}>
                    <p className={`text-2xl font-black tabular-nums ${reached ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>{m.days}</p>
                    <p className="text-[10px] text-slate-500 font-bold uppercase">Days</p>
                    <p className={`text-xs font-black mt-1 inline-flex items-center gap-1 ${reached ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'}`}>
                      +{m.coins.toLocaleString()} <GoldCoinIcon size={12} />
                    </p>
                    <p className="text-[10px] font-bold text-violet-500 inline-flex items-center gap-0.5 mt-0.5">
                      +{m.xp.toLocaleString()} <XpBoltSvg size={10} />
                    </p>
                    {m.chest && (
                      <div className="mt-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[9px] font-black text-slate-600 dark:text-slate-300">
                        <ChestSvgIcon type={m.chest} size={14} /> {m.chest}
                      </div>
                    )}
                    {reached && <CheckCircle2 size={15} className="text-emerald-500 mt-1.5" />}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Attendance Milestones */}
          <div className="md:col-span-3 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Calendar size={20} className="text-emerald-500" /> Attendance Streak Milestones
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {attendanceMilestones.map((m) => {
                const reached = attendanceStreak >= m.days || (streaks?.claimedAttendanceMilestones || []).includes(m.days);
                return (
                  <div key={m.days} className={`rounded-2xl border p-4 text-center transition-all flex flex-col items-center justify-between ${
                    reached ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40 shadow-sm' : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700'
                  }`}>
                    <p className={`text-2xl font-black tabular-nums ${reached ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>{m.days}</p>
                    <p className="text-[10px] text-slate-500 font-bold uppercase">Days Streak</p>
                    <p className={`text-xs font-black mt-1 inline-flex items-center gap-1 ${reached ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'}`}>
                      +{m.coins.toLocaleString()} <GoldCoinIcon size={12} />
                    </p>
                    <p className="text-[10px] font-bold text-violet-500 inline-flex items-center gap-0.5 mt-0.5">
                      +{m.xp.toLocaleString()} <XpBoltSvg size={10} /> XP
                    </p>
                    {m.chest && (
                      <div className="mt-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[9px] font-black text-slate-600 dark:text-slate-300">
                        <ChestSvgIcon type={m.chest} size={14} /> {m.chest}
                      </div>
                    )}
                    {reached && <CheckCircle2 size={15} className="text-emerald-500 mt-1.5" />}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        );
      })()}

      {activeTab === 'achievements' && achievements && (() => {
        const filteredAchievements = (achievements.achievements || []).filter((a) => {
          if (achStatusFilter === 'claimable' && !a.bonusClaimable) return false;
          if (achStatusFilter === 'unlocked' && !a.unlocked) return false;
          if (achStatusFilter === 'locked' && a.unlocked) return false;
          if (achRarityFilter !== 'all' && a.rarity !== achRarityFilter) return false;
          return true;
        });
        return (
        <div className="space-y-4">
          {/* Completion Header + Bulk Bonus Claim */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-5">
              <div className="relative w-20 h-20 shrink-0">
                <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                  <path d="M18 2.0845a15.9155 15.9155 0 0 1 0 31.831a15.9155 15.9155 0 0 1 0-31.831"
                    fill="none" className="stroke-slate-200 dark:stroke-slate-700" strokeWidth="3.2" />
                  <path d="M18 2.0845a15.9155 15.9155 0 0 1 0 31.831a15.9155 15.9155 0 0 1 0-31.831"
                    fill="none" stroke="#8b5cf6" strokeWidth="3.2" strokeLinecap="round"
                    strokeDasharray={`${achievements.completionPct}, 100`} />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-lg font-black text-violet-500">
                  {achievements.completionPct}%
                </span>
              </div>
              <div>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">Achievement Vault &amp; Bonuses</h3>
                <p className="text-sm text-slate-500">{achievements.totalUnlocked} / {achievements.totalAchievements} unlocked</p>
                <p className="text-xs font-bold text-amber-600 dark:text-amber-400 mt-0.5 inline-flex items-center gap-1">
                  Bonus Coins Earned: {Number(achievements.totalBonusEarnedCoins || 0).toLocaleString()} <GoldCoinIcon size={12} />
                </p>
              </div>
            </div>

            {achievements.totalClaimableCoins > 0 && (
              <button
                onClick={() => handleClaimAchievementBonus({ claimAll: true })}
                disabled={Boolean(claimingAchKey)}
                className="sunday-shine-pill px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 text-slate-950 text-xs font-black uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shrink-0"
              >
                <Sparkles size={15} />
                {claimingAchKey === '__all__'
                  ? 'Claiming...'
                  : `Claim All Bonuses (+${achievements.totalClaimableCoins.toLocaleString()})`}
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: `All (${achievements.totalAchievements})` },
                { id: 'claimable', label: `Claimable (${achievements.totalClaimableCount || 0})` },
                { id: 'unlocked', label: `Unlocked (${achievements.totalUnlocked})` },
                { id: 'locked', label: `Locked (${achievements.totalAchievements - achievements.totalUnlocked})` }
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setAchStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    achStatusFilter === f.id
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['all', 'Common', 'Rare', 'Epic', 'Legendary'].map(r => (
                <button
                  key={r}
                  onClick={() => setAchRarityFilter(r)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    achRarityFilter === r
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {r === 'all' ? 'All Rarities' : r}
                </button>
              ))}
            </div>
          </div>

          {/* Achievement Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {filteredAchievements.map((a, i) => {
              const rarity = RARITY_COLORS[a.rarity] || RARITY_COLORS.Common;
              const progPct = Math.min(100, Math.round(((a.progressCurrent || 0) / Math.max(1, a.progressTarget || 1)) * 100));
              return (
                <div
                  key={`${a.name}-${i}`}
                  className={`rounded-2xl border p-4 text-center transition-all flex flex-col justify-between gap-2 ${
                    a.bonusClaimable
                      ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-400 ring-1 ring-amber-400/50 shadow-md'
                      : a.unlocked
                        ? `${rarity.bg} ${rarity.border} shadow-sm`
                        : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700/50 opacity-85'
                  }`}
                  title={a.description}
                >
                  <div>
                    <AchievementBadgeSvg
                      iconKey={a.iconKey}
                      category={a.category}
                      name={a.name}
                      rarity={a.rarity}
                      unlocked={a.unlocked}
                      size={48}
                    />
                    <span className={`inline-block mt-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase text-white ${rarity.badge}`}>
                      {a.rarity}
                    </span>
                    <p className={`text-xs font-extrabold mt-1.5 ${a.unlocked ? 'text-slate-900 dark:text-white' : 'text-slate-500'}`}>{a.name}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">{a.description}</p>
                  </div>

                  <div className="space-y-1.5">
                    {!a.isSecret && (
                      <div>
                        <div className="flex justify-between text-[9px] font-bold text-slate-400 mb-0.5">
                          <span>{a.progressCurrent || 0}/{a.progressTarget || 1}</span>
                          <span>{progPct}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div className={`h-full rounded-full ${a.unlocked ? 'bg-emerald-500' : 'bg-indigo-500'}`} style={{ width: `${progPct}%` }} />
                        </div>
                      </div>
                    )}

                    <div className="inline-flex items-center justify-center gap-1 text-[10px] font-black text-amber-600 dark:text-amber-400">
                      +{Number(a.bonusCoins || 0).toLocaleString()} <GoldCoinIcon size={11} /> • +{a.bonusXP || 0} <XpBoltSvg size={10} />
                    </div>

                    {a.bonusClaimable ? (
                      <button
                        onClick={() => handleClaimAchievementBonus({ badgeName: a.realName || a.name })}
                        disabled={Boolean(claimingAchKey)}
                        className="w-full py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[10px] font-black uppercase shadow-sm cursor-pointer disabled:opacity-60"
                      >
                        {claimingAchKey === (a.realName || a.name) ? 'Claiming...' : 'Claim Bonus'}
                      </button>
                    ) : a.bonusClaimed ? (
                      <span className="inline-flex items-center justify-center gap-1 text-[10px] font-bold text-emerald-500">
                        <CheckCircle2 size={11} /> Bonus Claimed
                      </span>
                    ) : a.isSecret && !a.unlocked ? (
                      <span className="inline-block text-[9px] bg-slate-700 text-slate-300 px-2 py-0.5 rounded-full font-bold">SECRET</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        );
      })()}

      {activeTab === 'friends' && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          {/* Main Friends Header & Connections Hub Redirect */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users size={22} className="text-violet-500" /> Friends Directory
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Connect and celebrate milestones with your classmates. To send money to friends by Roll Number, use SR Bank of India.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  to="/student/bank"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition-all shadow-md shrink-0"
                >
                  <Landmark size={15} /> Open SR Bank
                </Link>
                <Link
                  to="/student/connections"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-black transition-all shadow-md shadow-violet-500/20 shrink-0"
                >
                  <Users size={15} /> Open Friend Connections Hub &rarr;
                </Link>
              </div>
            </div>
          </div>

          {/* Friends List Grid */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            <div className="flex items-center justify-between mb-6">
              <h4 className="font-extrabold text-slate-900 dark:text-white">
                My Friends ({friends.length})
              </h4>
            </div>

            {friends.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {friends.map((friend) => (
                  <div key={friend.friendId} className="flex items-center gap-3 p-4 bg-slate-50 dark:bg-slate-900/30 border border-slate-200/60 dark:border-slate-700/60 rounded-2xl transition-all hover:shadow-md">
                    <img src={friend.avatar || '/avatars/jerry.png'} alt={friend.name} className="w-12 h-12 rounded-full border-2 border-violet-500/30 bg-slate-200 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">{friend.name}</p>
                      <p className="text-[10px] text-slate-500 font-bold uppercase">{friend.rollNumber}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="text-[10px] bg-violet-500/10 text-violet-400 border border-violet-500/20 px-2 py-0.5 rounded font-black">Lvl {friend.level}</span>
                        <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded font-black">{friend.league}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 text-slate-500">
                <Users size={40} className="mx-auto mb-3 opacity-30" />
                <p className="font-bold">You haven't added any friends yet.</p>
                <p className="text-xs text-slate-400 mt-1">Visit Friend Connections in the sidebar to send and manage classmate friend requests!</p>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'guide' && (() => {
        const mockDriveRows = guideData?.mockDriveRewards || [
          { grade: 'S+', range: '>= 95%', coins: 10000, xp: 20000 },
          { grade: 'S',  range: '90–94%', coins: 7500,  xp: 15000 },
          { grade: 'A+', range: '85–89%', coins: 5500,  xp: 11000 },
          { grade: 'A',  range: '80–84%', coins: 4000,  xp: 8000 },
          { grade: 'B',  range: '70–79%', coins: 2500,  xp: 5000 },
          { grade: 'C',  range: '60–69%', coins: 1500,  xp: 3000 },
          { grade: 'D',  range: '50–59%', coins: 800,   xp: 1600 },
          { grade: 'Participation', range: '< 50% / Attended', coins: 400, xp: 800 }
        ];
        const leagueRows = guideData?.leagues || [
          { name: 'Bronze',      minLevel: 1,  maxLevel: 5,  minXP: 0,      maxXP: 4999 },
          { name: 'Silver',      minLevel: 6,  maxLevel: 10, minXP: 5000,   maxXP: 15999 },
          { name: 'Gold',        minLevel: 11, maxLevel: 14, minXP: 20000,  maxXP: 40999 },
          { name: 'Platinum',    minLevel: 15, maxLevel: 19, minXP: 41000,  maxXP: 85999 },
          { name: 'Diamond',     minLevel: 20, maxLevel: 29, minXP: 86000,  maxXP: null },
          { name: 'Master',      minLevel: 30, maxLevel: 44, minXP: null,   maxXP: null },
          { name: 'Grandmaster', minLevel: 45, maxLevel: 59, minXP: null,   maxXP: null },
          { name: 'Legend',      minLevel: 60, maxLevel: null, minXP: null, maxXP: null }
        ];
        const bonusTiers = guideData?.workloadBonusTiers || [
          { milestone: 25, coins: 1000 },
          { milestone: 50, coins: 2000 },
          { milestone: 75, coins: 5000 },
          { milestone: 100, coins: 10000 }
        ];
        const achBonuses = guideData?.achievementBonuses || [
          { rarity: 'Common', coins: 100, xp: 150 },
          { rarity: 'Rare', coins: 300, xp: 400 },
          { rarity: 'Epic', coins: 750, xp: 1000 },
          { rarity: 'Legendary', coins: 2000, xp: 2500 },
          { rarity: 'Mythic', coins: 3500, xp: 5000 }
        ];
        return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          {/* Intro Card */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-xl font-extrabold text-slate-900 dark:text-white mb-1 flex items-center gap-2">
                <Sparkles size={22} className="text-amber-500" /> Student Earning Guide (Live Rules)
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Synced directly from the SRMS27 reward engine — exact coins, XP, Sunday 2× Gold &amp; Festival 3× Purple Gold bonuses, workload milestones, and 20-tier league thresholds.
              </p>
            </div>
            {(() => {
              const guideSpecial = resolveActiveSpecialDay(guideData);
              if (!guideSpecial.isSpecial) return null;
              return guideSpecial.isFestival ? (
                <span className="festival-shine-pill px-3.5 py-1.5 rounded-full bg-gradient-to-r from-purple-600 via-fuchsia-500 to-amber-400 text-white text-xs font-black uppercase shrink-0">
                  Festival Special ({guideSpecial.festivalName}) 3× Active Today
                </span>
              ) : (
                <span className="sunday-shine-pill px-3.5 py-1.5 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 text-slate-950 text-xs font-black uppercase shrink-0">
                  Sunday Special 2× Active Today
                </span>
              );
            })()}
          </div>

          {/* Core Ways to Earn */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 p-5 rounded-3xl shadow-sm text-center flex flex-col items-center">
              <Clock3DSvg size={42} />
              <h4 className="font-extrabold text-slate-900 dark:text-white mt-2">Daily Attendance</h4>
              <p className="text-sm text-amber-500 font-black mt-1 inline-flex items-center gap-1">+10 <GoldCoinIcon size={14} /> (2× Sun • 3× Fest)</p>
              <p className="text-xs text-violet-500 font-black inline-flex items-center gap-1">+20 <XpBoltSvg size={12} /> XP (2× Sun • 3× Fest)</p>
              <p className="text-xs text-slate-400 mt-2">Awarded on first daily check-in (IST).</p>
            </div>

            <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 p-5 rounded-3xl shadow-sm text-center flex flex-col items-center">
              <QuestIconBadge questKey="daily_leetcode" size={42} />
              <h4 className="font-extrabold text-slate-900 dark:text-white mt-2">LeetCode Problems</h4>
              <p className="text-sm text-amber-500 font-black mt-1 inline-flex items-center gap-1">+40 <GoldCoinIcon size={14} /> Coins</p>
              <p className="text-xs text-violet-500 font-black inline-flex items-center gap-1">+100 <XpBoltSvg size={12} /> XP</p>
              <p className="text-xs text-slate-400 mt-2">Per problem solved before deadline.</p>
            </div>

            <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 p-5 rounded-3xl shadow-sm text-center flex flex-col items-center">
              <QuestIconBadge questKey="daily_task" size={42} />
              <h4 className="font-extrabold text-slate-900 dark:text-white mt-2">Tasks &amp; Coding Marks</h4>
              <p className="text-sm text-amber-500 font-black mt-1 inline-flex items-center gap-1">+10 <GoldCoinIcon size={14} /> / Mark (2× Sun • 3× Fest)</p>
              <p className="text-xs text-violet-500 font-black inline-flex items-center gap-1">+15 <XpBoltSvg size={12} /> XP / Mark</p>
              <p className="text-xs text-slate-400 mt-2">Late penalty: -1 mark (-10 coins / -15 XP) per hr. Projects scale higher.</p>
            </div>

            <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 p-5 rounded-3xl shadow-sm text-center flex flex-col items-center">
              <GiftBox3DSvg size={42} />
              <h4 className="font-extrabold text-slate-900 dark:text-white mt-2">Daily Login &amp; Quests</h4>
              <p className="text-sm text-amber-500 font-black mt-1 inline-flex items-center gap-1">+10 <GoldCoinIcon size={14} /> / Day</p>
              <p className="text-xs text-violet-500 font-black inline-flex items-center gap-1">Quests: +150–500 Coins</p>
              <p className="text-xs text-slate-400 mt-2">Day 7 Login &amp; All-Clear Combo both grant Silver Chests.</p>
            </div>
          </div>

          {/* Special Days: Sunday Special (Gold 2x) & Festival Special (Purple Gold 3x) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Sunday Special (Gold 2x) */}
            <div className="sunday-shine-card rounded-3xl border border-amber-300/90 dark:border-amber-500/50 bg-gradient-to-br from-amber-50 via-yellow-50/85 to-orange-50 dark:from-amber-950/45 dark:via-slate-900 dark:to-orange-950/30 p-5 shadow-md">
              <div className="flex items-start justify-between gap-3 relative z-10">
                <div>
                  <span className="sunday-shine-pill inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-500 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-2xs">
                    <Sparkles size={10} /> Gold Theme • Every Sunday (IST)
                  </span>
                  <h4 className="text-lg font-black text-amber-900 dark:text-amber-200 mt-2">
                    Sunday Special — 2× Double Coins
                  </h4>
                  <p className="text-xs text-amber-800/85 dark:text-amber-100/80 mt-0.5">
                    Active strictly on Sundays (12:00 AM – 11:59 PM IST). Onsite is closed and no mobile deposit is required.
                  </p>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 font-black text-base flex items-center justify-center shadow-md shrink-0">
                  2×
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-4 relative z-10 text-xs font-bold text-amber-900 dark:text-amber-100">
                <div className="rounded-xl bg-white/80 dark:bg-slate-950/50 border border-amber-200/80 dark:border-amber-700/50 px-3 py-2">
                  Check-In: <span className="font-black text-amber-600 dark:text-amber-300">+20 Coins / +40 XP</span>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-slate-950/50 border border-amber-200/80 dark:border-amber-700/50 px-3 py-2">
                  Tasks &amp; Coding: <span className="font-black text-amber-600 dark:text-amber-300">20 Coins / Mark</span>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-slate-950/50 border border-amber-200/80 dark:border-amber-700/50 px-3 py-2">
                  WFH Bonus: <span className="font-black text-amber-600 dark:text-amber-300">Up to +20,000</span>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-slate-950/50 border border-amber-200/80 dark:border-amber-700/50 px-3 py-2">
                  Mode: <span className="font-black text-amber-600 dark:text-amber-300">WFH Only (No Mobile)</span>
                </div>
              </div>
            </div>

            {/* Festival Special (Purple Gold 3x) */}
            <div className="festival-shine-card rounded-3xl border border-amber-300/85 dark:border-purple-400/55 bg-gradient-to-br from-purple-50 via-fuchsia-50/85 to-amber-50 dark:from-purple-950/55 dark:via-slate-900 dark:to-amber-950/35 p-5 shadow-md">
              <div className="flex items-start justify-between gap-3 relative z-10">
                <div>
                  <span className="festival-shine-pill inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-purple-600 via-fuchsia-500 to-amber-400 text-white text-[10px] font-black uppercase tracking-wider shadow-2xs">
                    <Sparkles size={10} /> Purple Gold • Festival Holidays (IST)
                  </span>
                  <h4 className="text-lg font-black text-purple-900 dark:text-amber-200 mt-2">
                    Festival Special — 3× Triple Coins
                  </h4>
                  <p className="text-xs text-purple-800/85 dark:text-purple-100/80 mt-0.5">
                    Active on official batch festival dates (12:00 AM – 11:59 PM IST). Takes priority over Sunday if both fall on the same day.
                  </p>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-purple-600 via-fuchsia-500 to-amber-400 text-white font-black text-base flex items-center justify-center shadow-md shrink-0">
                  3×
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-4 relative z-10 text-xs font-bold text-purple-900 dark:text-purple-100">
                <div className="rounded-xl bg-white/80 dark:bg-slate-950/50 border border-purple-200/80 dark:border-purple-700/50 px-3 py-2">
                  Check-In: <span className="font-black text-purple-600 dark:text-amber-300">+30 Coins / +60 XP</span>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-slate-950/50 border border-purple-200/80 dark:border-purple-700/50 px-3 py-2">
                  Tasks &amp; Coding: <span className="font-black text-purple-600 dark:text-amber-300">30 Coins / Mark</span>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-slate-950/50 border border-purple-200/80 dark:border-purple-700/50 px-3 py-2">
                  WFH Bonus: <span className="font-black text-purple-600 dark:text-amber-300">Up to +30,000</span>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-slate-950/50 border border-purple-200/80 dark:border-purple-700/50 px-3 py-2">
                  Mode: <span className="font-black text-purple-600 dark:text-amber-300">WFH Only (No Mobile)</span>
                </div>
              </div>
            </div>
          </div>

          {/* SaRu Daily Workload Bonus + Sunday 2x */}
          <div className="sunday-shine-card bg-gradient-to-r from-amber-50 via-yellow-50/70 to-orange-50 dark:from-amber-950/35 dark:via-slate-900 dark:to-orange-950/25 border border-amber-300 dark:border-amber-600/50 rounded-3xl p-6 shadow-md">
            <h3 className="text-lg font-extrabold text-amber-900 dark:text-amber-200 mb-2 flex items-center gap-2 relative z-10">
              <Trophy size={20} className="text-amber-500" /> SaRu Workload Bonus Tiers (Auto-Claims at 11:59 PM IST)
            </h3>
            <p className="text-xs text-amber-800/80 dark:text-amber-100/80 mb-4 relative z-10">
              Tracked separately for Daily Onsite &amp; Daily WFH tasks. On <strong>Sundays</strong>, Onsite is disabled and WFH bonus coins are <strong>DOUBLED (2× Gold)</strong>. On <strong>Festivals</strong>, WFH bonus coins are <strong>TRIPLED (3× Purple Gold)</strong>!
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 relative z-10">
              {bonusTiers.map(t => (
                <div key={t.milestone} className="rounded-2xl bg-white/85 dark:bg-slate-900/80 border border-amber-200 dark:border-amber-700/50 p-3.5 text-center">
                  <p className="text-xs font-black text-slate-500 dark:text-slate-400">{t.milestone}% Daily Load</p>
                  <p className="text-base font-black text-amber-600 dark:text-amber-400 mt-1 inline-flex items-center gap-1">
                    +{t.coins.toLocaleString()} <GoldCoinIcon size={13} />
                  </p>
                  <p className="text-[11px] font-black text-amber-600 dark:text-amber-300">
                    Sunday 2×: +{(t.coins * 2).toLocaleString()}
                  </p>
                  <p className="text-[11px] font-black text-purple-600 dark:text-purple-300">
                    Festival 3×: +{(t.coins * 3).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Mock Drive Scoring Guide (Exact Percentage Thresholds) */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg lg:col-span-2">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Trophy size={20} className="text-yellow-500" /> Mock Drive Performance Rewards (by %)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-700 text-slate-400 font-bold">
                      <th className="py-2">Letter Grade</th>
                      <th className="py-2">Score %</th>
                      <th className="py-2">Coins Reward</th>
                      <th className="py-2">XP Reward</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50 font-medium text-slate-700 dark:text-slate-300">
                    {mockDriveRows.map(row => (
                      <tr key={row.grade}>
                        <td className="py-2 font-bold">{row.grade}</td>
                        <td className="py-2 text-xs text-slate-500">{row.range}</td>
                        <td className="py-2 text-amber-500 font-bold"><span className="inline-flex items-center gap-1">+{row.coins.toLocaleString()} <GoldCoinIcon size={13} /></span></td>
                        <td className="py-2 text-violet-500 font-bold"><span className="inline-flex items-center gap-1">+{row.xp.toLocaleString()} <XpBoltSvg size={12} /></span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Achievement Bonuses & Daily Caps */}
            <div className="space-y-6">
              <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                  <Award size={20} className="text-violet-500" /> Achievement Unlock Bonuses
                </h3>
                <div className="space-y-2">
                  {achBonuses.map(b => (
                    <div key={b.rarity} className="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-900/40 px-3 py-2 rounded-xl border border-slate-200/60 dark:border-slate-700/50">
                      <span className="font-bold text-slate-700 dark:text-slate-300">{b.rarity}</span>
                      <span className="inline-flex items-center gap-2 font-black">
                        <span className="text-amber-500 inline-flex items-center gap-0.5">+{b.coins.toLocaleString()} <GoldCoinIcon size={11} /></span>
                        <span className="text-violet-500 inline-flex items-center gap-0.5">+{b.xp.toLocaleString()} <XpBoltSvg size={10} /></span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
                  <Shield size={20} className="text-red-500" /> Fair Play &amp; Daily Caps
                </h3>
                <div className="space-y-2 mt-3">
                  <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-xl border border-slate-200/50 dark:border-slate-700/50">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Base Daily Coins Cap</span>
                    <span className="text-xs font-black text-amber-500 inline-flex items-center gap-1">{guideData?.dailyCoinCap || 300} <GoldCoinIcon size={12} /> / day</span>
                  </div>
                  <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-xl border border-slate-200/50 dark:border-slate-700/50">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Base Daily XP Cap</span>
                    <span className="text-xs font-black text-violet-500 inline-flex items-center gap-1">{guideData?.dailyXpCap || 700} <XpBoltSvg size={11} /> / day</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-3 leading-relaxed">
                  Task per-mark rewards, Quests, Achievement Bonuses, Streak Milestones, Workload Bonuses, Mock Drives, Spin Wheel, and Mystery Boxes <strong>bypass daily caps</strong>.
                </p>
              </div>
            </div>
          </div>

          {/* Complete League Ranking Chart (Exact Backend Thresholds + 3D SVG Crests) */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <Award size={20} className="text-indigo-500" /> League &amp; Ranking Progression
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">Synced directly to backend level &amp; XP thresholds.</p>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
              {leagueRows.map((l) => {
                const currentLeague = gamificationData?.league || 'Bronze';
                const isCurrent = currentLeague === l.name;
                const levelText = l.maxLevel ? `Levels ${l.minLevel} – ${l.maxLevel}` : `Level ${l.minLevel}+`;
                const xpText = l.minXP !== null && l.minXP !== undefined
                  ? (l.maxXP ? `${l.minXP.toLocaleString()} – ${l.maxXP.toLocaleString()} XP` : `${l.minXP.toLocaleString()}+ XP`)
                  : `Level ${l.minLevel}+ threshold`;
                return (
                  <div key={l.name} className={`relative rounded-2xl border p-4 flex flex-col items-center text-center transition-all duration-300 hover:scale-[1.04] bg-slate-50/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 ${isCurrent ? 'ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-slate-800 scale-[1.02] bg-indigo-50/40 dark:bg-indigo-950/30' : ''}`}>
                    {isCurrent && (
                      <span className="absolute -top-2 right-2 text-[8px] font-black text-white bg-indigo-500 px-2 py-0.5 rounded-full shadow-md animate-pulse">YOU</span>
                    )}
                    <LeagueSvgIcon league={l.name} size={52} animated={isCurrent} />
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white mt-2">{l.name}</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold mt-0.5">{levelText}</p>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">{xpText}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        );
      })()}

      {activeTab === 'history' && (
        <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 shadow-lg overflow-hidden">
          <div className="p-6 border-b border-slate-100 dark:border-slate-700">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <History size={20} className="text-slate-400" /> Reward History
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-700/50 max-h-[600px] overflow-y-auto">
            {rewardHistory.length > 0 ? rewardHistory.map((e, i) => (
              <div key={i} className="px-6 py-3 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
                <div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{e.reason}</p>
                  <p className="text-xs text-slate-500">{new Date(e.createdAt).toLocaleString()}</p>
                </div>
                <div className="flex items-center gap-3">
                  {e.coinsChange !== 0 && (
                    <span className={`text-sm font-bold inline-flex items-center gap-1 ${e.coinsChange > 0 ? 'text-amber-500' : 'text-red-400'}`}>
                      {e.coinsChange > 0 ? '+' : ''}{e.coinsChange} <GoldCoinIcon size={14} />
                    </span>
                  )}
                  {e.xpChange !== 0 && (
                    <span className={`text-sm font-bold ${e.xpChange > 0 ? 'text-violet-500' : 'text-red-400'}`}>
                      {e.xpChange > 0 ? '+' : ''}{e.xpChange} XP
                    </span>
                  )}
                </div>
              </div>
            )) : (
              <div className="p-12 text-center text-slate-500">
                <History size={32} className="mx-auto mb-3 opacity-40" />
                <p className="font-bold">No reward history yet</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      <SpinWheel
        isOpen={spinOpen}
        onClose={() => setSpinOpen(false)}
        canSpin={canSpin}
        freeSpinsLeft={gamificationData?.freeSpinsLeft ?? 0}
        dailySpinLimit={gamificationData?.dailySpinLimit ?? 1}
        segments={gamificationData?.spinSegments || null}
        onSpun={() => { if (fetchCounts) fetchCounts(); }}
      />
      <DailyRewardsModal
        isOpen={dailyOpen}
        onClose={() => setDailyOpen(false)}
        initialStreak={gamificationData?.dailyLoginStreak || 0}
        canClaimDaily={Boolean(canClaimDaily)}
        serverWeekRewards={gamificationData?.dailyLoginRewards || null}
        onClaimed={() => { if (fetchCounts) fetchCounts(); }}
      />
    </div>
  );
};

const THEME_COLORS = {
  Ocean: { primary: '#0ea5e9', accent: '#06b6d4', tag: 'Abyssal Glow', bg: 'bg-gradient-to-br from-sky-950 via-cyan-950/70 to-slate-950 border-sky-400/35', sidebar: 'bg-sky-950/85', shimmer: 'via-cyan-400/20', radial: 'rgba(14,165,233,0.22)' },
  Midnight: { primary: '#6366f1', accent: '#818cf8', tag: 'Astral Nebula', bg: 'bg-gradient-to-br from-indigo-950 via-slate-950 to-violet-950/70 border-indigo-400/35', sidebar: 'bg-indigo-950/85', shimmer: 'via-indigo-400/20', radial: 'rgba(99,102,241,0.22)' },
  Sakura: { primary: '#ec4899', accent: '#fb7185', tag: 'Petal Drift', bg: 'bg-gradient-to-br from-pink-950 via-rose-950/60 to-fuchsia-950/70 border-pink-400/40', sidebar: 'bg-pink-950/85', shimmer: 'via-pink-400/25', radial: 'rgba(236,72,153,0.22)' },
  Aurora: { primary: '#14b8a6', accent: '#a855f7', tag: 'Aurora Ribbons', bg: 'bg-gradient-to-br from-teal-950 via-cyan-950/50 to-purple-950 border-teal-400/45', sidebar: 'bg-teal-950/85', shimmer: 'via-teal-300/25', radial: 'rgba(20,184,166,0.25)' },
  Solar: { primary: '#f97316', accent: '#facc15', tag: 'Solar Corona', bg: 'bg-gradient-to-br from-orange-950 via-amber-950/70 to-yellow-950 border-amber-400/45', sidebar: 'bg-orange-950/85', shimmer: 'via-amber-300/25', radial: 'rgba(249,115,22,0.26)' },
  NeonTokyo: { primary: '#ec4899', accent: '#06b6d4', tag: 'Cyber Grid + Scan', bg: 'bg-gradient-to-br from-fuchsia-950 via-slate-950 to-cyan-950 border-fuchsia-400/50', sidebar: 'bg-fuchsia-950/85', shimmer: 'via-cyan-400/30', radial: 'rgba(236,72,153,0.26)' },
  Inferno: { primary: '#ef4444', accent: '#fb923c', tag: 'Molten Embers', bg: 'bg-gradient-to-br from-red-950 via-zinc-950 to-orange-950 border-orange-500/50', sidebar: 'bg-red-950/85', shimmer: 'via-orange-400/25', radial: 'rgba(239,68,68,0.28)' },
  Obsidian: { primary: '#8b5cf6', accent: '#c084fc', tag: 'Eclipse Rings', bg: 'bg-gradient-to-br from-slate-950 via-violet-950/75 to-black border-violet-400/50', sidebar: 'bg-violet-950/85', shimmer: 'via-violet-400/25', radial: 'rgba(139,92,246,0.26)' },
  InfinityVoid: { primary: '#38bdf8', accent: '#818cf8', tag: 'Domain Expansion', bg: 'bg-gradient-to-br from-sky-950 via-indigo-950 to-slate-950 border-sky-400/60', sidebar: 'bg-sky-950/90', shimmer: 'via-sky-300/30', radial: 'rgba(56,189,248,0.32)' },
  SunBreathing: { primary: '#dc2626', accent: '#f59e0b', tag: 'Hinokami Halo', bg: 'bg-gradient-to-br from-red-950 via-amber-950/75 to-stone-950 border-amber-400/60', sidebar: 'bg-red-950/90', shimmer: 'via-yellow-400/30', radial: 'rgba(220,38,38,0.34)' },
  ShadowMonarch: { primary: '#7c3aed', accent: '#3b82f6', tag: 'Arise Aura', bg: 'bg-gradient-to-br from-purple-950 via-slate-950 to-blue-950 border-violet-400/65', sidebar: 'bg-purple-950/90', shimmer: 'via-violet-400/35', radial: 'rgba(124,58,237,0.35)' },
  Amber: { primary: '#f59e0b', accent: '#eab308', tag: '24K Sovereign', bg: 'bg-gradient-to-br from-amber-950 via-yellow-950/60 to-amber-950 border-amber-400/50', sidebar: 'bg-yellow-950/85', shimmer: 'via-yellow-400/25', radial: 'rgba(251,191,36,0.24)' },
  Amethyst: { primary: '#8b5cf6', accent: '#6366f1', tag: 'Crystal Prism', bg: 'bg-gradient-to-br from-violet-950 via-indigo-950/65 to-slate-950 border-violet-400/45', sidebar: 'bg-violet-950/85', shimmer: 'via-violet-400/25', radial: 'rgba(139,92,246,0.25)' },
  Cyber: { primary: '#22d3ee', accent: '#a78bfa', tag: 'Diamond HUD', bg: 'bg-gradient-to-br from-cyan-950 via-slate-900 to-purple-950 border-cyan-400/50', sidebar: 'bg-cyan-950/85', shimmer: 'via-cyan-400/25', radial: 'rgba(34,211,238,0.26)' },
  Crimson: { primary: '#e11d48', accent: '#f43f5e', tag: 'Ruby Sovereign', bg: 'bg-gradient-to-br from-rose-950 via-stone-950 to-red-950 border-rose-400/50', sidebar: 'bg-rose-950/85', shimmer: 'via-rose-500/25', radial: 'rgba(244,63,94,0.25)' },
  Mint: { primary: '#2dd4bf', accent: '#10b981', tag: 'Forest Canopy', bg: 'bg-gradient-to-br from-teal-950 via-slate-900 to-emerald-950 border-emerald-400/45', sidebar: 'bg-emerald-950/85', shimmer: 'via-emerald-400/25', radial: 'rgba(16,185,129,0.24)' }
};

// Helper for theme visual preview swatches
function getThemePreviewComponent(value) {
  const colors = THEME_COLORS[value] || THEME_COLORS.Ocean;

  return (
    <div className={`w-full h-full flex ${colors.bg} border rounded-xl overflow-hidden p-1 gap-1 relative group-hover:scale-102 transition-transform duration-300`}>
      {/* Dynamic Sweeping Shimmer + Radial Core Glow */}
      <div className={`absolute inset-0 bg-gradient-to-r from-transparent ${colors.shimmer} to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-[1300ms] ease-out pointer-events-none z-10`}></div>
      <div className="absolute inset-0 pointer-events-none z-10 animate-pulse" style={{ background: `radial-gradient(ellipse at center, ${colors.radial}, transparent 72%)` }}></div>

      {/* Special Cyber / Grid overlay for NeonTokyo & Cyber */}
      {(value === 'NeonTokyo' || value === 'Cyber') && (
        <div className="absolute inset-0 theme-cyber-grid opacity-55 pointer-events-none z-0"></div>
      )}
      {/* Concentric Orbit Ring for Void / Sun themes */}
      {(value === 'InfinityVoid' || value === 'Obsidian' || value === 'ShadowMonarch' || value === 'SunBreathing') && (
        <div
          className="absolute -right-3 -bottom-3 w-12 h-12 rounded-full border-2 opacity-40 pointer-events-none animate-orbit-slow"
          style={{ borderColor: colors.accent }}
        ></div>
      )}

      {/* Signature FX pill */}
      <span
        className="absolute top-1 right-1 px-1.5 py-0.2 rounded text-[7px] font-black uppercase tracking-wider text-white/95 bg-black/55 backdrop-blur-sm border z-20"
        style={{ borderColor: `${colors.primary}66` }}
      >
        {colors.tag}
      </span>

      {/* Mini Sidebar */}
      <div className={`w-[28%] h-full rounded flex flex-col gap-1 p-1 shrink-0 ${colors.sidebar} border border-white/10`}>
        <div className="w-full h-1.5 rounded-sm" style={{ background: `linear-gradient(90deg, ${colors.primary}, ${colors.accent})` }}></div>
        <div className="w-2/3 h-1 rounded-sm bg-white/30"></div>
        <div className="w-3/4 h-1 rounded-sm bg-white/15"></div>
        <div className="w-1/2 h-1 rounded-sm bg-white/15"></div>
        <div className="w-2/3 h-1 rounded-sm mt-auto bg-white/20"></div>
      </div>

      {/* Mini Main Content Area */}
      <div className="flex-1 h-full flex flex-col gap-1 p-0.5 relative z-10">
        <div className="w-full flex items-center justify-between border-b border-white/10 pb-0.5">
          <div className="w-1/3 h-1 rounded-sm" style={{ background: `linear-gradient(90deg, ${colors.primary}, ${colors.accent})` }}></div>
          <div className="w-2.5 h-2.5 rounded-full shadow" style={{ background: `linear-gradient(135deg, ${colors.primary}, ${colors.accent})`, boxShadow: `0 0 8px ${colors.primary}` }}></div>
        </div>
        <div className="grid grid-cols-2 gap-1 flex-1 mt-1">
          <div className="rounded p-1 flex flex-col gap-0.5 border border-white/10 bg-black/35 justify-center">
            <div className="w-3/4 h-0.5 rounded-sm bg-white/25"></div>
            <div className="w-1/2 h-1.5 rounded-sm" style={{ background: `linear-gradient(90deg, ${colors.primary}, ${colors.accent})` }}></div>
          </div>
          <div className="rounded p-1 flex flex-col justify-center items-center gap-1 border border-white/10 bg-black/35">
            {value === 'Amber' ? (
              <Crown size={14} className="text-yellow-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.85)]" />
            ) : value === 'SunBreathing' || value === 'Inferno' || value === 'Crimson' ? (
              <Flame size={14} style={{ color: colors.accent }} className="drop-shadow-[0_0_6px_rgba(249,115,22,0.85)]" />
            ) : value === 'InfinityVoid' || value === 'ShadowMonarch' || value === 'NeonTokyo' ? (
              <Zap size={14} style={{ color: colors.primary }} className="drop-shadow-[0_0_6px_rgba(56,189,248,0.85)]" />
            ) : (
              <Sparkles size={14} style={{ color: colors.accent }} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Helper for effect visual animation preview
function getEffectPreviewComponent(value) {
  const effectsMap = {
    'sparkles': (
      <div className="w-full h-full flex items-center justify-center bg-slate-900 rounded-xl relative overflow-hidden">
        <Zap size={20} className="text-yellow-400 animate-bounce" />
        <Sparkles size={11} className="absolute top-2 left-2 text-amber-300 animate-ping" />
        <Sparkles size={11} className="absolute bottom-2 right-2 text-yellow-200 animate-ping" />
      </div>
    ),
    'fire-aura': (
      <div className="w-full h-full flex items-center justify-center bg-zinc-950 rounded-xl relative overflow-hidden border border-orange-500/20">
        <Flame size={24} className="text-orange-500 animate-pulse scale-110" />
        <div className="absolute inset-0 bg-gradient-to-t from-orange-500/15 via-red-500/5 to-transparent pointer-events-none animate-pulse"></div>
      </div>
    ),
    'lightning-aura': (
      <div className="w-full h-full flex items-center justify-center bg-neutral-950 rounded-xl relative overflow-hidden border border-violet-500/20">
        <Zap size={24} className="text-violet-400 animate-pulse duration-200" />
        <div className="absolute inset-0 bg-violet-500/10 animate-pulse pointer-events-none duration-100"></div>
      </div>
    ),
    'galaxy-aura': (
      <div className="w-full h-full flex items-center justify-center bg-slate-950 rounded-xl relative overflow-hidden border border-pink-500/20">
        <Sparkles size={20} className="text-pink-400 animate-spin duration-3000" />
        <div className="absolute inset-0 bg-gradient-to-tr from-purple-500/15 via-pink-500/15 to-transparent pointer-events-none animate-pulse"></div>
      </div>
    ),
    'perfect-attendance-aura': (
      <div className="w-full h-full flex items-center justify-center bg-amber-950/20 rounded-xl relative overflow-hidden border border-yellow-400/20">
        <Crown size={24} className="text-yellow-400 animate-bounce duration-[2000ms]" />
        <div className="absolute inset-0 bg-yellow-400/10 pointer-events-none animate-pulse"></div>
      </div>
    ),
    'snowstorm': (
      <div className="w-full h-full flex items-center justify-center bg-slate-900 rounded-xl relative overflow-hidden">
        <Snowflake size={22} className="text-cyan-200 animate-bounce" />
        <Snowflake size={10} className="absolute top-1.5 left-2 text-sky-300 animate-pulse" />
        <Snowflake size={12} className="absolute bottom-2 right-3 text-white animate-pulse" />
      </div>
    ),
    'heartbeat': (
      <div className="w-full h-full flex items-center justify-center bg-rose-950/25 rounded-xl relative overflow-hidden border border-rose-500/20">
        <Heart size={20} className="text-rose-500 animate-ping duration-1000" />
      </div>
    ),
    'cyber-grid': (
      <div className="w-full h-full flex flex-col justify-center items-center bg-zinc-950 rounded-xl relative overflow-hidden border border-emerald-500/20">
        <div className="w-full h-0.5 bg-emerald-500/40 animate-bounce"></div>
        <span className="text-[8px] font-mono text-emerald-400">SCANNING...</span>
      </div>
    ),
    'legend-crown-aura': (
      <div className="w-full h-full flex items-center justify-center bg-slate-950 rounded-xl relative overflow-hidden border border-yellow-400/20">
        <Crown size={20} className="text-yellow-400 animate-bounce" />
        <Sparkles size={11} className="absolute top-1.5 right-2 text-amber-300 animate-pulse" />
      </div>
    ),
    'warrior-flame': (
      <div className="w-full h-full flex items-center justify-center bg-emerald-950/30 rounded-xl relative overflow-hidden border border-emerald-500/20">
        <Flame size={22} className="text-emerald-400 animate-pulse" />
      </div>
    ),
    'cherry-blossom': (
      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-pink-950/60 to-rose-900/40 rounded-xl relative overflow-hidden border border-pink-400/30">
        <Sparkles size={20} className="text-pink-300 animate-bounce" />
        <Star size={10} className="absolute top-1.5 right-2 text-rose-200 animate-pulse" />
      </div>
    ),
    'aurora-veil': (
      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-teal-950 via-cyan-950 to-purple-950 rounded-xl relative overflow-hidden border border-teal-400/30">
        <Star size={20} className="text-cyan-300 animate-pulse" />
      </div>
    ),
    'blood-moon': (
      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-red-950 via-black to-rose-950 rounded-xl relative overflow-hidden border border-red-500/40">
        <Moon size={20} className="text-rose-400 animate-pulse" />
      </div>
    ),
    'super-saiyan': (
      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-amber-950 via-yellow-900/40 to-orange-950 rounded-xl relative overflow-hidden border border-yellow-400/50">
        <Zap size={24} className="text-yellow-300 animate-bounce" />
      </div>
    ),
    'domain-expansion': (
      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-indigo-950 via-black to-fuchsia-950 rounded-xl relative overflow-hidden border border-violet-400/50">
        <Orbit size={22} className="text-violet-300 animate-spin" />
      </div>
    )
  };
  return effectsMap[value] || (
    <div className="w-full h-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center rounded-xl">
      <Zap size={20} className="text-slate-400" />
    </div>
  );
}

// Helper for namecolor premium shine effect
function getNamecolorPreview(item) {
  return (
    <div className="w-full h-full flex flex-col justify-center items-center bg-slate-900 border border-slate-700/50 rounded-xl relative overflow-hidden p-2 shadow-inner">
      <span className={`text-sm font-black tracking-wider uppercase ${item.value} animate-pulse namecolor-shine`}>
        {item.name.replace(' Namecolor', '')}
      </span>
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full hover:translate-x-full transition-transform duration-[1500ms] ease-out pointer-events-none"></div>
    </div>
  );
}

export default GamificationShop;
