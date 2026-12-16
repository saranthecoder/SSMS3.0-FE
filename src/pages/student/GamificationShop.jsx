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
import {
  Sparkles, Trophy, ShoppingBag, Crown,
  Palette, Star, Shield, Zap, Award, Gift, Flame, History, Heart, Info,
  Users, Landmark, Ticket, CheckCircle2, Target
} from 'lucide-react';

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

const LEAGUE_ICONS = {
  Bronze: '🥉', Silver: '🥈', Gold: '🥇', Platinum: '💎',
  Diamond: '💠', Master: '🏆', Grandmaster: '⚡', Legend: '👑'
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
  const [buyingTicket, setBuyingTicket] = useState(false);
  const [achievements, setAchievements] = useState(null);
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
          <p>🏆 <b>Exclusive Reward:</b> This item cannot be bought with coins.</p>
          <p>🎯 <b>Requirement:</b> You must earn the <span class="font-bold text-indigo-500">${item.achievementRequired}</span> achievement badge.</p>
          <p class="text-xs text-slate-400">Achievements are awarded for milestones like top ranking in mock drives, attendance streaks, or completing tasks.</p>
        </div>
      `;
    } else if (item.requiredLevel > 1) {
      explanation = `
        <div class="text-left space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <p>⚡ <b>Level Lock:</b> This item is locked until you reach Level ${item.requiredLevel}.</p>
          <p>🎯 <b>How to unlock:</b> Earn XP by solving LeetCode problems, finishing assignments, and checking in daily to level up!</p>
        </div>
      `;
    } else if (item.cost === 0) {
      explanation = `
        <div class="text-left space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <p>🎉 <b>Free Item:</b> This item is unlocked by default for everyone!</p>
          <p>✨ Click the <b>Equip</b> button to apply it to your profile.</p>
        </div>
      `;
    } else {
      explanation = `
        <div class="text-left space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <p>${getGoldCoinHtml(15)} <b>Shop Item:</b> Costs <span class="font-bold text-amber-500">${item.cost} Coins</span> to unlock.</p>
          <p>💡 <b>Earn Coins:</b> Complete daily attendance, daily quizzes, and solve LeetCode assignments to pile up coins!</p>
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
                <div className="w-16 h-16 rounded-full bg-white/10 border-2 border-white/30 flex items-center justify-center backdrop-blur-sm text-3xl">
                  {LEAGUE_ICONS[league] || '🥉'}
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
                className="h-full bg-gradient-to-r from-amber-400 to-orange-500 rounded-full transition-all duration-500"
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
            </button>
          ))}
        </div>
      )}

      {/* Tab Content */}
      {activeTab === 'shop' && (
        <div className="space-y-4">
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
              <span className="text-xl">🏆</span>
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
                <span className="text-xl">🎨</span>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-800 dark:text-white flex items-center gap-2">
                    Signature Workspace Themes
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-theme-primary/15 text-theme-primary border border-theme-primary/30">
                      Active: {gamificationData?.currentTheme || 'Emerald'}
                    </span>
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Each theme transforms your entire SRSMS workspace — animated atmospheric backdrop, tinted sidebar &amp; header HUD, glass panels, glowing buttons, and typography.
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
                          getThemePreviewComponent(item.value)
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
                            {PET_EMOJIS[item.value] || '🐾'}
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
                          <span className="group-hover:hidden">✓ Equipped</span>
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

      {activeTab === 'daily' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Daily Login Card */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 bg-amber-100 dark:bg-amber-900/30 rounded-2xl flex items-center justify-center text-2xl">🎁</div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Daily Login</h3>
                <p className="text-sm text-slate-500">Streak: {gamificationData?.dailyLoginStreak || 0} days</p>
              </div>
            </div>
            <button
              onClick={() => setDailyOpen(true)}
              disabled={!canClaimDaily}
              className={`w-full py-3 rounded-2xl font-bold text-sm transition-all ${
                canClaimDaily
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/30 hover:from-amber-400 hover:to-orange-400 cursor-pointer'
                  : 'bg-slate-100 dark:bg-slate-700 text-slate-400 dark:text-slate-500 cursor-not-allowed'
              }`}
            >
              {canClaimDaily
                ? '🎁 Claim Daily Reward'
                : (gamificationData?.hasCheckedInToday
                    ? '✓ Claimed Today'
                    : '🔒 Check In Today First')}
            </button>
          </div>

          {/* Spin Wheel Card */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-violet-100 dark:bg-violet-900/30 rounded-2xl flex items-center justify-center text-2xl">🎰</div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Spin Wheel</h3>
                  <p className="text-sm text-slate-500">Extra Tickets: {gamificationData?.spinTickets || 0}</p>
                </div>
              </div>
              <button
                onClick={handleBuySpinTicket}
                disabled={buyingTicket}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-pink-50 dark:bg-pink-950/50 border border-pink-200 dark:border-pink-700/60 text-pink-600 dark:text-pink-300 text-xs font-extrabold hover:bg-pink-100 dark:hover:bg-pink-900/50 transition-all disabled:opacity-50"
              >
                <Ticket size={14} />
                {buyingTicket
                  ? 'Buying...'
                  : `+Ticket (${Number(gamificationData?.spinTicketPrice || 1500).toLocaleString()})`}
              </button>
            </div>
            <button
              onClick={() => setSpinOpen(true)}
              className={`w-full py-3 rounded-2xl font-bold text-sm transition-all ${
                canSpin
                  ? 'bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-lg shadow-violet-500/30 hover:from-violet-400 hover:to-purple-400'
                  : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
              }`}
            >
              {canSpin ? '🎰 Spin Now!' : '👀 View Wheel / Buy Spin Ticket'}
            </button>
          </div>

          {/* Daily Quests */}
          <div className="md:col-span-2 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  🎯 Daily Quests
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Auto-tracked daily targets (IST). Claim coins & XP as soon as you hit each goal!
                </p>
              </div>
              <button
                onClick={fetchDailyQuests}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:opacity-90"
              >
                {questsLoading ? 'Refreshing...' : 'Refresh Quests'}
              </button>
            </div>

            {questsLoading && dailyQuests.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400">Loading today&apos;s quests...</div>
            ) : dailyQuests.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400">No daily quests active right now.</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {dailyQuests.map((quest) => {
                  const pctDone = Math.min(100, Math.round(((quest.progress || 0) / Math.max(1, quest.target || 1)) * 100));
                  return (
                    <div
                      key={quest._id}
                      className={`p-4 rounded-2xl border transition-all ${
                        quest.claimed
                          ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/50'
                          : quest.completed
                            ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700/60 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{quest.title}</h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{quest.description}</p>
                        </div>
                        <span className="shrink-0 text-[11px] font-black px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                          +{quest.reward?.coins || 0} <GoldCoinIcon size={11} />
                          {quest.reward?.xp ? ` • +${quest.reward.xp} XP` : ''}
                        </span>
                      </div>

                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                          <span>Progress: {quest.progress || 0} / {quest.target || 1}</span>
                          <span>{pctDone}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              quest.completed ? 'bg-emerald-500' : 'bg-indigo-500'
                            }`}
                            style={{ width: `${pctDone}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-3">
                        {quest.claimed ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 size={14} /> Reward Claimed
                          </span>
                        ) : quest.completed ? (
                          <button
                            onClick={() => handleClaimQuest(quest)}
                            disabled={claimingQuestId === quest._id}
                            className="w-full py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-xs font-extrabold shadow-sm transition-all disabled:opacity-50"
                          >
                            {claimingQuestId === quest._id ? 'Claiming...' : '✨ Claim Quest Reward'}
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-400">In Progress — keep going!</span>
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
                <div className="w-12 h-12 bg-cyan-100 dark:bg-cyan-900/30 rounded-2xl flex items-center justify-center text-2xl">📦</div>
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

          {/* Mystery Chest Shop (All 5 Tiers, Elevated Prices) */}
          <div className="md:col-span-2 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <ShoppingBag size={20} className="text-amber-500" /> Mystery Box Store
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {[
                { type: 'Bronze', cost: gamificationData?.mysteryBoxPrices?.Bronze || 600, icon: '📦', color: 'text-amber-700 dark:text-amber-500', desc: 'Coins & XP starter box' },
                { type: 'Silver', cost: gamificationData?.mysteryBoxPrices?.Silver || 2500, icon: '🗃️', color: 'text-slate-500 dark:text-slate-300', desc: 'Higher coin roll + rare chance' },
                { type: 'Gold', cost: gamificationData?.mysteryBoxPrices?.Gold || 7500, icon: '📥', color: 'text-yellow-600 dark:text-yellow-400', desc: 'Guaranteed rare cosmetic drop' },
                { type: 'Diamond', cost: gamificationData?.mysteryBoxPrices?.Diamond || 15000, icon: '💎', color: 'text-cyan-600 dark:text-cyan-400', desc: 'High coins + epic/rare items' },
                { type: 'Legendary', cost: gamificationData?.mysteryBoxPrices?.Legendary || 30000, icon: '👑', color: 'text-purple-600 dark:text-purple-400', desc: 'Massive jackpot + mythic/effect drops' }
              ].map((chest) => (
                <div key={chest.type} className="flex flex-col items-center justify-between p-4 bg-slate-50 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-700/50 rounded-2xl transition-all hover:scale-[1.02] hover:shadow-md text-center">
                  <div>
                    <span className="text-3xl mb-1 block">{chest.icon}</span>
                    <span className={`text-sm font-extrabold block ${chest.color}`}>{chest.type}</span>
                    <p className="text-[10px] text-slate-400 mt-0.5">{chest.desc}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 font-extrabold inline-flex items-center gap-1">
                      {chest.cost.toLocaleString()} <GoldCoinIcon size={13} />
                    </p>
                  </div>
                  <button
                    onClick={() => handleBuyChest(chest.type, chest.cost)}
                    disabled={(userCoins || 0) < chest.cost && authUser?.role !== 'admin' && authUser?.role !== 'mentor'}
                    className="w-full mt-3 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:from-slate-200 disabled:to-slate-300 dark:disabled:from-slate-800 dark:disabled:to-slate-700 disabled:text-slate-400 text-white font-extrabold text-xs rounded-xl shadow-sm transition-all"
                  >
                    Buy Box
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'bank' && (
        <SRBankPanel mode="student" onBalanceChanged={fetchCounts} />
      )}

      {activeTab === 'streaks' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Login Streak */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg text-center">
            <div className="text-4xl mb-2">📅</div>
            <h3 className="text-3xl font-black text-slate-900 dark:text-white">{streaks?.dailyLoginStreak || 0}</h3>
            <p className="text-sm font-bold text-slate-500 mt-1">Daily Login Streak</p>
          </div>
          {/* Coding Streak */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg text-center">
            <div className="text-4xl mb-2">🔥</div>
            <h3 className="text-3xl font-black text-slate-900 dark:text-white">{streaks?.codingStreak || 0}</h3>
            <p className="text-sm font-bold text-slate-500 mt-1">Coding Streak</p>
            <p className="text-xs text-violet-400 mt-1">Best: {streaks?.maxCodingStreak || 0} days</p>
          </div>
          {/* Attendance Streak */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg text-center">
            <div className="text-4xl mb-2">⏰</div>
            <h3 className="text-3xl font-black text-slate-900 dark:text-white">{streaks?.attendanceStreak || 0}</h3>
            <p className="text-sm font-bold text-slate-500 mt-1">Attendance Streak</p>
          </div>

          {/* Coding Milestones */}
          <div className="md:col-span-3 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Target size={20} className="text-violet-500" /> Coding Streak Milestones
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {(streaks?.codingMilestones || []).map((m, i) => {
                const reached = (streaks?.codingStreak || 0) >= m.days;
                return (
                  <div key={i} className={`rounded-2xl border p-3 text-center transition-all ${
                    reached ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700'
                  }`}>
                    <p className={`text-2xl font-black ${reached ? 'text-emerald-400' : 'text-slate-400'}`}>{m.days}</p>
                    <p className="text-[10px] text-slate-500 font-bold uppercase">Days</p>
                    <p className={`text-xs font-bold mt-1 inline-flex items-center justify-center gap-1 ${reached ? 'text-emerald-400' : 'text-amber-500'}`}>+{m.coins} <GoldCoinIcon size={13} /></p>
                    {reached && <span className="text-emerald-400 text-sm">✓</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'achievements' && achievements && (
        <div className="space-y-4">
          {/* Completion Header */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg flex items-center gap-6">
            <div className="relative w-20 h-20">
              <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                <path d="M18 2.0845a15.9155 15.9155 0 0 1 0 31.831a15.9155 15.9155 0 0 1 0-31.831"
                  fill="none" stroke="#334155" strokeWidth="3" />
                <path d="M18 2.0845a15.9155 15.9155 0 0 1 0 31.831a15.9155 15.9155 0 0 1 0-31.831"
                  fill="none" stroke="#a78bfa" strokeWidth="3"
                  strokeDasharray={`${achievements.completionPct}, 100`} />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-lg font-black text-violet-400">
                {achievements.completionPct}%
              </span>
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">Achievement Progress</h3>
              <p className="text-slate-500">{achievements.totalUnlocked} / {achievements.totalAchievements} unlocked</p>
            </div>
          </div>

          {/* Achievement Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {achievements.achievements.map((a, i) => {
              const rarity = RARITY_COLORS[a.rarity] || RARITY_COLORS.Common;
              return (
                <div
                  key={i}
                  className={`rounded-2xl border p-4 text-center transition-all ${
                    a.unlocked
                      ? `${rarity.bg} ${rarity.border}`
                      : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700/50 opacity-50'
                  }`}
                  title={a.description}
                >
                  <span className="text-3xl">{a.icon}</span>
                  <p className={`text-xs font-bold mt-2 ${a.unlocked ? rarity.text : 'text-slate-500'}`}>{a.name}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">{a.description}</p>
                  {a.unlocked && a.unlockedAt && (
                    <p className="text-[9px] text-emerald-500 mt-1 font-medium">
                      {new Date(a.unlockedAt).toLocaleDateString()}
                    </p>
                  )}
                  {a.isSecret && !a.unlocked && (
                    <span className="inline-block mt-1 text-[9px] bg-slate-700 text-slate-400 px-2 py-0.5 rounded-full font-bold">SECRET</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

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

      {activeTab === 'guide' && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          {/* Intro Card */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <Sparkles size={22} className="text-amber-500" /> Student Earning Guide
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Welcome to the Gamification system! Below is a complete breakdown of how you earn coins and XP, daily caps, and special milestone multipliers. Keep coding, attend classes, and climb the leaderboard!
            </p>
          </div>

          {/* Grid of Core Ways to Earn */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 p-5 rounded-3xl shadow-sm text-center">
              <span className="text-3xl">📅</span>
              <h4 className="font-extrabold text-slate-900 dark:text-white mt-2">Daily Attendance</h4>
              <p className="text-sm text-amber-500 font-black mt-1 inline-flex items-center justify-center gap-1">+10 <GoldCoinIcon size={15} /> Coins</p>
              <p className="text-sm text-violet-400 font-black">+20 ⚡ XP</p>
              <p className="text-xs text-slate-400 mt-2">Awarded automatically on checking in for attendance daily.</p>
            </div>

            <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 p-5 rounded-3xl shadow-sm text-center">
              <span className="text-3xl">💻</span>
              <h4 className="font-extrabold text-slate-900 dark:text-white mt-2">LeetCode Problems</h4>
              <p className="text-sm text-amber-500 font-black mt-1 inline-flex items-center justify-center gap-1">+40 <GoldCoinIcon size={15} /> Coins</p>
              <p className="text-sm text-violet-400 font-black">+100 ⚡ XP</p>
              <p className="text-xs text-slate-400 mt-2">Per problem solved. Syncs directly from your LeetCode account daily.</p>
            </div>

            <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 p-5 rounded-3xl shadow-sm text-center">
              <span className="text-3xl">✍️</span>
              <h4 className="font-extrabold text-slate-900 dark:text-white mt-2">Tasks &amp; Allocated Marks</h4>
              <p className="text-sm text-amber-500 font-black mt-1 inline-flex items-center justify-center gap-1">+10 <GoldCoinIcon size={15} /> / Mark</p>
              <p className="text-sm text-violet-400 font-black">+15 ⚡ XP / Mark</p>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Awarded on submit &amp; grading (e.g. 10 marks = 100 Coins + 150 XP). Late penalty deducts -1 mark (-10 Coins / -15 XP) per hr. Projects scale up to +2500 Coins / +5000 XP.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 p-5 rounded-3xl shadow-sm text-center">
              <span className="text-3xl">🎁</span>
              <h4 className="font-extrabold text-slate-900 dark:text-white mt-2">Daily Login Cycle</h4>
              <p className="text-sm text-amber-500 font-black mt-1 inline-flex items-center justify-center gap-1">+10 <GoldCoinIcon size={15} /> Coins / Day</p>
              <p className="text-sm text-violet-400 font-black">+20 ⚡ XP / Day</p>
              <p className="text-xs text-slate-400 mt-2">Claim every day you check in. Day 7 awards a free Silver Chest!</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Mock Drive Scoring Guide */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg lg:col-span-2">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Trophy size={20} className="text-yellow-500" /> Mock Drive Performance Rewards
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-700 text-slate-400 font-bold">
                      <th className="py-2">Letter Grade</th>
                      <th className="py-2">Coins Reward</th>
                      <th className="py-2">XP Reward</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50 font-medium text-slate-700 dark:text-slate-300">
                    <tr>
                      <td className="py-2 text-emerald-400 font-bold">S+ Grade (&gt;=950 marks)</td>
                      <td className="py-2 text-amber-500 font-bold"><span className="inline-flex items-center gap-1">+1200 <GoldCoinIcon size={14} /></span></td>
                      <td className="py-2 text-violet-400 font-bold">+2500 ⚡</td>
                    </tr>
                    <tr>
                      <td className="py-2 text-emerald-400 font-bold">S Grade (900-949)</td>
                      <td className="py-2 text-amber-500 font-bold"><span className="inline-flex items-center gap-1">+1000 <GoldCoinIcon size={14} /></span></td>
                      <td className="py-2 text-violet-400 font-bold">+2200 ⚡</td>
                    </tr>
                    <tr>
                      <td className="py-2 text-cyan-400 font-bold">A+ Grade (850-899)</td>
                      <td className="py-2 text-amber-500 font-bold"><span className="inline-flex items-center gap-1">+850 <GoldCoinIcon size={14} /></span></td>
                      <td className="py-2 text-violet-400 font-bold">+1900 ⚡</td>
                    </tr>
                    <tr>
                      <td className="py-2 text-cyan-400 font-bold">A Grade (800-849)</td>
                      <td className="py-2 text-amber-500 font-bold"><span className="inline-flex items-center gap-1">+700 <GoldCoinIcon size={14} /></span></td>
                      <td className="py-2 text-violet-400 font-bold">+1700 ⚡</td>
                    </tr>
                    <tr>
                      <td className="py-2 text-purple-400">B Grade (700-799)</td>
                      <td className="py-2 text-amber-500"><span className="inline-flex items-center gap-1">+500 <GoldCoinIcon size={14} /></span></td>
                      <td className="py-2 text-violet-400">+1300 ⚡</td>
                    </tr>
                    <tr>
                      <td className="py-2 text-slate-500 dark:text-slate-400">C Grade (600-699)</td>
                      <td className="py-2 text-amber-500"><span className="inline-flex items-center gap-1">+350 <GoldCoinIcon size={14} /></span></td>
                      <td className="py-2 text-violet-400">+900 ⚡</td>
                    </tr>
                    <tr>
                      <td className="py-2 text-slate-500 dark:text-slate-400">D Grade (500-599)</td>
                      <td className="py-2 text-amber-500"><span className="inline-flex items-center gap-1">+200 <GoldCoinIcon size={14} /></span></td>
                      <td className="py-2 text-violet-400">+600 ⚡</td>
                    </tr>
                    <tr>
                      <td className="py-2 text-slate-500 dark:text-slate-400 text-xs">Participation / Absence</td>
                      <td className="py-2 text-amber-500"><span className="inline-flex items-center gap-1">+100 <GoldCoinIcon size={14} /></span></td>
                      <td className="py-2 text-violet-400">+300 ⚡</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Daily Limits & Cap Rules */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                  <Shield size={20} className="text-red-500" /> Fair Play & Daily Caps
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  To prevent abuse, daily base earnings for regular tasks and attendance are subject to cap limits:
                </p>
                <div className="mt-4 space-y-2">
                  <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-xl border border-slate-200/50 dark:border-slate-700/50">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Daily Coins Cap</span>
                    <span className="text-xs font-black text-amber-500 inline-flex items-center gap-1">300 <GoldCoinIcon size={13} /> / day</span>
                  </div>
                  <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-xl border border-slate-200/50 dark:border-slate-700/50">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Daily XP Cap</span>
                    <span className="text-xs font-black text-violet-400">700 ⚡ / day</span>
                  </div>
                </div>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-700 bg-amber-500/5 p-3 rounded-2xl border border-amber-500/20">
                <p className="text-[11px] text-amber-500 font-bold uppercase tracking-wider flex items-center gap-1">
                  🌟 Cap Bypasses &amp; Late Penalties
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 leading-normal">
                  Task per-mark Coins/XP (+10 Coins &amp; +15 XP per mark), streak milestones, project grading, and mock tests <b>always bypass daily limits</b>. Late task submissions reduce remaining marks (-1 mark/hr), lowering both Coins (-10/hr) and XP (-15/hr).
                </p>
              </div>
            </div>
          </div>

          {/* Complete League Ranking Chart */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-6 shadow-lg">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <Award size={20} className="text-indigo-500" /> League & Ranking Progression
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">Your league is based on your level. Climb through the leagues by earning XP and leveling up!</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { league: 'Bronze', icon: '🥉', levels: '1 – 4', xp: '0 – 1,999', color: 'from-amber-800/20 to-orange-900/20', border: 'border-amber-700/40', text: 'text-amber-600 dark:text-amber-400', glow: '' },
                { league: 'Silver', icon: '🥈', levels: '5 – 8', xp: '2,000 – 7,999', color: 'from-slate-300/20 to-slate-400/20', border: 'border-slate-400/40', text: 'text-slate-500 dark:text-slate-300', glow: '' },
                { league: 'Gold', icon: '🥇', levels: '9 – 12', xp: '8,000 – 17,999', color: 'from-yellow-400/20 to-amber-500/20', border: 'border-yellow-500/40', text: 'text-yellow-600 dark:text-yellow-400', glow: 'shadow-yellow-500/10' },
                { league: 'Platinum', icon: '💎', levels: '13 – 16', xp: '18,000 – 31,999', color: 'from-teal-400/20 to-cyan-500/20', border: 'border-teal-400/40', text: 'text-teal-500 dark:text-teal-400', glow: 'shadow-teal-500/10' },
                { league: 'Diamond', icon: '💠', levels: '17 – 20', xp: '32,000 – 49,999', color: 'from-cyan-400/20 to-blue-500/20', border: 'border-cyan-400/40', text: 'text-cyan-500 dark:text-cyan-400', glow: 'shadow-cyan-400/15' },
                { league: 'Master', icon: '🏆', levels: '21 – 25', xp: '50,000 – 74,999', color: 'from-violet-500/20 to-purple-600/20', border: 'border-violet-500/40', text: 'text-violet-500 dark:text-violet-400', glow: 'shadow-violet-500/15' },
                { league: 'Grandmaster', icon: '⚡', levels: '26 – 30', xp: '75,000 – 99,999', color: 'from-rose-500/20 to-pink-600/20', border: 'border-rose-500/40', text: 'text-rose-500 dark:text-rose-400', glow: 'shadow-rose-500/15' },
                { league: 'Legend', icon: '👑', levels: '31+', xp: '100,000+', color: 'from-yellow-300/30 via-amber-400/25 to-orange-500/20', border: 'border-yellow-400/50', text: 'text-yellow-500 dark:text-yellow-300', glow: 'shadow-yellow-400/20 shadow-lg' },
              ].map((l, i) => {
                const currentLeague = gamificationData?.league || 'Bronze';
                const isCurrent = currentLeague === l.league;
                return (
                  <div key={l.league} className={`relative rounded-2xl border p-4 flex flex-col items-center text-center transition-all duration-300 hover:scale-[1.03] ${l.border} bg-gradient-to-br ${l.color} ${l.glow} ${isCurrent ? 'ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-slate-800 scale-[1.02]' : ''}`}>
                    {isCurrent && (
                      <span className="absolute -top-2 right-2 text-[8px] font-black text-white bg-indigo-500 px-2 py-0.5 rounded-full shadow-md shadow-indigo-500/30 animate-pulse">YOU</span>
                    )}
                    <span className="text-3xl mb-1">{l.icon}</span>
                    <h4 className={`text-sm font-extrabold ${l.text}`}>{l.league}</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold mt-1">Levels {l.levels}</p>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">{l.xp} XP</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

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
        spinTickets={gamificationData?.spinTickets || 0}
        spinTicketPrice={gamificationData?.spinTicketPrice || 1500}
        onBuyTicket={handleBuySpinTicket}
        onSpun={() => { if (fetchCounts) fetchCounts(); }}
      />
      <DailyRewardsModal isOpen={dailyOpen} onClose={() => setDailyOpen(false)} onClaimed={() => { if (fetchCounts) fetchCounts(); }} />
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
        <span className="absolute top-2 left-2 text-xs animate-ping">✨</span>
        <span className="absolute bottom-2 right-2 text-xs animate-ping duration-700">✨</span>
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
        <span className="text-white animate-bounce text-xl">❄️</span>
        <span className="absolute top-1 left-2 text-[8px] animate-pulse text-white">❄️</span>
        <span className="absolute bottom-2 right-3 text-[10px] animate-pulse text-white">❄️</span>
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
        <span className="absolute top-1 right-2 text-xs">✨</span>
      </div>
    ),
    'warrior-flame': (
      <div className="w-full h-full flex items-center justify-center bg-emerald-950/30 rounded-xl relative overflow-hidden border border-emerald-500/20">
        <Flame size={22} className="text-emerald-400 animate-pulse" />
      </div>
    ),
    'cherry-blossom': (
      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-pink-950/60 to-rose-900/40 rounded-xl relative overflow-hidden border border-pink-400/30">
        <span className="text-xl animate-bounce">🌸</span>
        <span className="absolute top-1.5 right-2 text-xs animate-pulse">🌸</span>
      </div>
    ),
    'aurora-veil': (
      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-teal-950 via-cyan-950 to-purple-950 rounded-xl relative overflow-hidden border border-teal-400/30">
        <span className="text-xl animate-pulse">🌠</span>
      </div>
    ),
    'blood-moon': (
      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-red-950 via-black to-rose-950 rounded-xl relative overflow-hidden border border-red-500/40">
        <span className="text-xl animate-pulse">🌑</span>
      </div>
    ),
    'super-saiyan': (
      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-amber-950 via-yellow-900/40 to-orange-950 rounded-xl relative overflow-hidden border border-yellow-400/50">
        <Zap size={24} className="text-yellow-300 animate-bounce" />
      </div>
    ),
    'domain-expansion': (
      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-indigo-950 via-black to-fuchsia-950 rounded-xl relative overflow-hidden border border-violet-400/50">
        <span className="text-xl animate-spin">🌀</span>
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
