import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Landmark,
  Eye,
  EyeOff,
  Copy,
  Check,
  ArrowUpRight,
  ArrowDownLeft,
  Send,
  RefreshCw,
  Download,
  Search,
  Wallet,
  ShieldAlert,
  Sparkles,
  Gift,
  Users,
  Snowflake,
  Unlock,
  History,
  X,
  Loader2,
  Trophy
} from 'lucide-react';
import GoldCoinIcon from './GoldCoinIcon';
import LeaderboardMentorAwardsPanel from './LeaderboardMentorAwardsPanel';
import { useAuth } from '../context/AuthContext';

const CATEGORY_LABELS = {
  gamification_collection: 'Shop -> Admin Bank',
  shop_purchase: 'Shop Purchase',
  chest_purchase: 'Mystery Box Buy',
  mystery_box_buy: 'Mystery Box Buy',
  chest_reward: 'Mystery Box Reward',
  mystery_box_reward: 'Mystery Box Reward',
  spin_purchase: 'Spin Ticket Buy',
  spin_ticket_buy: 'Spin Ticket Buy',
  spin_reward: 'Spin Wheel Reward',
  daily_reward: 'Daily Login',
  daily_login: 'Daily Login',
  mission_reward: 'Daily Quest',
  daily_quest: 'Daily Quest',
  task_reward: 'Task Reward',
  quiz_reward: 'Quiz Reward',
  leetcode_reward: 'LeetCode Reward',
  warning_penalty: 'Warning Penalty',
  pool_distribution: 'Treasury Reward',
  leaderboard_dist: 'Leaderboard Distribution',
  peer_transfer: 'Peer Transfer',
  service_tax: 'SRST Service Tax (50%)',
  admin_adjustment: 'Bank Adjustment',
  other: 'Transaction'
};

const REWARD_PRESETS = [250, 500, 1000, 2500, 5000];

const SRBankPanel = ({ mode = 'student', onBalanceChanged }) => {
  const { user, socket, selectedBatchId, activeBatch } = useAuth();
  const isTreasury = mode === 'treasury';
  const isAdmin = user?.role === 'admin';
  const scopedBatchId = selectedBatchId || activeBatch?._id || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [card, setCard] = useState(null);
  const [freezeStatus, setFreezeStatus] = useState({ isFrozen: false, reason: '', frozenAt: null });
  const [balances, setBalances] = useState({ wallet: 0, vault: 0, total: 0 });
  const [summary, setSummary] = useState({ totalCredited: 0, totalDebited: 0, totalTransactions: 0 });
  const [treasurySummary, setTreasurySummary] = useState({
    gamificationCollected: 0,
    gamificationCount: 0,
    adminBankBalance: 0,
    adminGamificationTotal: 0,
    adminGamificationCount: 0,
    penaltyCollected: 0,
    penaltyCount: 0,
    serviceTaxCollected: 0,
    serviceTaxCount: 0,
    rewardsDistributed: 0,
    distributionCount: 0,
    otherCredits: 0,
    totalCollected: 0,
    totalDebited: 0
  });
  const [managedBatches, setManagedBatches] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [treasuryScope, setTreasuryScope] = useState(() => (user?.role === 'admin' ? 'all' : 'mine'));
  const [treasuryView, setTreasuryView] = useState('overview'); // 'overview' | 'awards'

  // Card reveal / copy UI
  const [showCardNumber, setShowCardNumber] = useState(false);
  const [showCvv, setShowCvv] = useState(false);
  const [copiedField, setCopiedField] = useState('');

  // Transfer form (student — Strictly via Beneficiary Account Number, IFSC Code & Sender Card CVV)
  const [acctNumberInput, setAcctNumberInput] = useState('');
  const [ifscInput, setIfscInput] = useState('SRBI0000108');
  const [cvvInput, setCvvInput] = useState('');
  const [showTransferCvv, setShowTransferCvv] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [verifiedBeneficiary, setVerifiedBeneficiary] = useState(null);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [transferBusy, setTransferBusy] = useState(false);

  // Passbook filter
  const [dirFilter, setDirFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Treasury Disbursement & Account Freeze Controls
  const [treasuryBatches, setTreasuryBatches] = useState([]);
  const [treasuryStudents, setTreasuryStudents] = useState([]);
  const [rewardStudentsLoading, setRewardStudentsLoading] = useState(false);
  const [rewardStudentsError, setRewardStudentsError] = useState('');
  const [rewardBatchFilter, setRewardBatchFilter] = useState(() => scopedBatchId || 'all');
  const [rewardClusterFilter, setRewardClusterFilter] = useState('all');
  const [freezeFilter, setFreezeFilter] = useState('all'); // 'all' | 'active' | 'frozen'
  const [rewardSearch, setRewardSearch] = useState('');
  const [selectedRewardIds, setSelectedRewardIds] = useState([]);
  const [rewardAmount, setRewardAmount] = useState('');
  const [rewardReason, setRewardReason] = useState('');
  const [rewardSending, setRewardSending] = useState(false);
  const [freezeBusy, setFreezeBusy] = useState(false);

  // Student individual transactions modal state
  const [txnModalOpen, setTxnModalOpen] = useState(false);
  const [txnModalStudent, setTxnModalStudent] = useState(null);
  const [txnModalLoading, setTxnModalLoading] = useState(false);
  const [txnModalError, setTxnModalError] = useState('');
  const [txnModalData, setTxnModalData] = useState(null);
  const [txnModalDirFilter, setTxnModalDirFilter] = useState('all');
  const [txnModalSearch, setTxnModalSearch] = useState('');

  const effectiveBatchFilter = scopedBatchId || rewardBatchFilter;

  const fetchBankData = async () => {
    try {
      setLoading(true);
      setError('');
      if (isTreasury) {
        const { data } = await axios.get('/gamification/bank/mentor-treasury', {
          params: { scope: treasuryScope }
        });
        setCard(data.card);
        setFreezeStatus({ isFrozen: false, reason: '', frozenAt: null });
        setBalances(data.balances || { wallet: 0, vault: 0, total: 0 });
        setTreasurySummary(data.treasurySummary || {});
        setManagedBatches(data.managedBatches || []);
        setTransactions(data.transactions || []);
      } else {
        const { data } = await axios.get('/gamification/bank');
        setCard(data.card);
        setFreezeStatus(data.freezeStatus || { isFrozen: false, reason: '', frozenAt: null });
        setBalances(data.balances || { wallet: 0, vault: 0, total: 0 });
        setSummary(data.summary || { totalCredited: 0, totalDebited: 0, totalTransactions: 0 });
        setTransactions(data.transactions || []);
        if (typeof data?.balances?.wallet === 'number') {
          window.dispatchEvent(new CustomEvent('ssms:coins-updated', {
            detail: { newCoins: Number(data.balances.wallet) }
          }));
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load SR Bank of India details.');
    } finally {
      setLoading(false);
    }
  };

  const fetchTreasuryStudents = async (targetBatchId = effectiveBatchFilter) => {
    if (!isTreasury) return;
    try {
      setRewardStudentsLoading(true);
      setRewardStudentsError('');
      const resolvedBatch = scopedBatchId || targetBatchId;
      const params = resolvedBatch && resolvedBatch !== 'all' ? { batchId: resolvedBatch } : {};
      const { data } = await axios.get('/gamification/bank/treasury-students', { params });
      setTreasuryBatches(Array.isArray(data?.batches) ? data.batches : []);
      setTreasuryStudents(Array.isArray(data?.students) ? data.students : []);
    } catch (err) {
      setRewardStudentsError(err.response?.data?.message || 'Could not load student accounts.');
      setTreasuryStudents([]);
    } finally {
      setRewardStudentsLoading(false);
    }
  };

  useEffect(() => {
    fetchBankData();
  }, [isTreasury, treasuryScope]);

  useEffect(() => {
    if (!socket || isTreasury) return;
    const onFreezeChange = () => {
      fetchBankData();
      if (onBalanceChanged) onBalanceChanged();
    };
    socket.on('bank-freeze-updated', onFreezeChange);
    return () => socket.off('bank-freeze-updated', onFreezeChange);
  }, [socket, isTreasury]);

  useEffect(() => {
    if (scopedBatchId) {
      setRewardBatchFilter(scopedBatchId);
      setRewardClusterFilter('all');
      setSelectedRewardIds([]);
    }
  }, [scopedBatchId]);

  useEffect(() => {
    if (!isTreasury) return;
    fetchTreasuryStudents(effectiveBatchFilter);
  }, [isTreasury, effectiveBatchFilter]);

  useEffect(() => {
    if (isTreasury) return;
    const cleanAcct = acctNumberInput.replace(/\s+/g, '').toUpperCase();
    const cleanIfsc = ifscInput.replace(/\s+/g, '').toUpperCase();
    setVerifiedBeneficiary(null);
    setLookupError('');

    if (!/^SRBI\d{10}$/.test(cleanAcct) || cleanIfsc.length < 11) {
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setLookupLoading(true);
        const { data } = await axios.get('/gamification/bank/lookup-account', {
          params: { accountNumber: cleanAcct, ifscCode: cleanIfsc }
        });
        setVerifiedBeneficiary(data);
        setLookupError('');
      } catch (err) {
        setVerifiedBeneficiary(null);
        setLookupError(err.response?.data?.message || 'Unable to verify beneficiary account.');
      } finally {
        setLookupLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [acctNumberInput, ifscInput, isTreasury]);

  const handleCopy = (val, key) => {
    if (!val) return;
    navigator.clipboard?.writeText(String(val));
    setCopiedField(key);
    setTimeout(() => setCopiedField(''), 1600);
  };

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    const cleanAcct = acctNumberInput.replace(/\s+/g, '').toUpperCase();
    const cleanIfsc = ifscInput.replace(/\s+/g, '').toUpperCase();
    const cleanCvv = cvvInput.trim();
    const num = Math.floor(Number(transferAmount));

    if (!/^SRBI\d{10}$/.test(cleanAcct)) {
      setError('Enter a valid Beneficiary Account Number (e.g., SRBI3121143389).');
      return;
    }
    if (!cleanIfsc) {
      setError('Enter the Beneficiary IFSC Code (e.g., SRBI0000108).');
      return;
    }
    if (!/^\d{3}$/.test(cleanCvv)) {
      setError('Enter your 3-digit Virtual Card CVV to authorize the transfer.');
      return;
    }
    if (!num || num < 2) {
      setError('Minimum transfer amount is 2 Coins (50% goes to SRST Service Tax and 50% to the recipient).');
      return;
    }

    try {
      setTransferBusy(true);
      setError('');
      setNotice('');
      const { data } = await axios.post('/gamification/bank/transfer', {
        accountNumber: cleanAcct,
        ifscCode: cleanIfsc,
        cvv: cleanCvv,
        amount: num,
        note: transferNote.trim()
      });
      setNotice(data.message || 'NEFT transfer completed successfully.');
      setTransferAmount('');
      setTransferNote('');
      setCvvInput('');
      setAcctNumberInput('');
      setVerifiedBeneficiary(null);
      await fetchBankData();
      if (onBalanceChanged) onBalanceChanged();
    } catch (err) {
      setError(err.response?.data?.message || 'Coin transfer failed.');
    } finally {
      setTransferBusy(false);
    }
  };

  const filteredTxns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((t) => {
      if (dirFilter !== 'all' && t.direction !== dirFilter) return false;
      if (catFilter !== 'all' && t.category !== catFilter) return false;
      if (q) {
        const hay = `${t.description || ''} ${t.counterpartyName || ''} ${t.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, dirFilter, catFilter, searchQuery]);

  const rewardClusterOptions = useMemo(() => {
    const set = new Set();
    treasuryStudents.forEach((s) => {
      if (s.clusterName) set.add(s.clusterName);
    });
    return Array.from(set).sort();
  }, [treasuryStudents]);

  const frozenStudentCount = useMemo(
    () => treasuryStudents.filter((s) => Boolean(s.isBankFrozen)).length,
    [treasuryStudents]
  );

  const filteredRewardStudents = useMemo(() => {
    const q = rewardSearch.trim().toLowerCase();
    return treasuryStudents.filter((s) => {
      if (effectiveBatchFilter && effectiveBatchFilter !== 'all' && String(s.batchId || '') !== String(effectiveBatchFilter)) {
        return false;
      }
      if (rewardClusterFilter !== 'all' && (s.clusterName || '') !== rewardClusterFilter) return false;
      if (freezeFilter === 'frozen' && !s.isBankFrozen) return false;
      if (freezeFilter === 'active' && s.isBankFrozen) return false;
      if (!q) return true;
      return (
        (s.name || '').toLowerCase().includes(q) ||
        (s.rollNumber || '').toLowerCase().includes(q) ||
        (s.accountNumber || '').toLowerCase().includes(q) ||
        (s.batchName || '').toLowerCase().includes(q) ||
        (s.clusterName || '').toLowerCase().includes(q)
      );
    });
  }, [treasuryStudents, effectiveBatchFilter, rewardClusterFilter, freezeFilter, rewardSearch]);

  const openStudentTransactionsModal = async (stu) => {
    if (!stu?._id) return;
    setTxnModalStudent(stu);
    setTxnModalOpen(true);
    setTxnModalLoading(true);
    setTxnModalError('');
    setTxnModalData(null);
    setTxnModalDirFilter('all');
    setTxnModalSearch('');
    try {
      const { data } = await axios.get(`/gamification/bank/student-transactions/${stu._id}`, {
        params: { limit: 150 },
        _forceRefresh: true
      });
      setTxnModalData(data);
    } catch (err) {
      setTxnModalError(err.response?.data?.message || 'Unable to load student SR Bank transactions.');
    } finally {
      setTxnModalLoading(false);
    }
  };

  const filteredModalTxns = useMemo(() => {
    const rows = txnModalData?.transactions || [];
    const q = txnModalSearch.trim().toLowerCase();
    return rows.filter((t) => {
      if (txnModalDirFilter !== 'all' && t.direction !== txnModalDirFilter) return false;
      if (q) {
        const hay = `${t.description || ''} ${t.counterpartyName || ''} ${t.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [txnModalData?.transactions, txnModalDirFilter, txnModalSearch]);

  const visibleRewardIds = useMemo(
    () => filteredRewardStudents.map((s) => String(s._id)),
    [filteredRewardStudents]
  );

  const allVisibleSelected =
    visibleRewardIds.length > 0 && visibleRewardIds.every((id) => selectedRewardIds.includes(id));

  const toggleRewardStudent = (id) => {
    const key = String(id);
    setSelectedRewardIds((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const toggleSelectAllVisibleRewards = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleRewardIds);
      setSelectedRewardIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedRewardIds((prev) => Array.from(new Set([...prev, ...visibleRewardIds])));
    }
  };

  const handleSendTreasuryRewards = async (e) => {
    e.preventDefault();
    const num = Math.floor(Number(rewardAmount));
    if (selectedRewardIds.length === 0) {
      setError('Please select at least one student to send rewards to.');
      return;
    }
    if (!num || num <= 0) {
      setError('Enter a valid positive reward coin amount per student.');
      return;
    }
    try {
      setRewardSending(true);
      setError('');
      setNotice('');
      const { data } = await axios.post('/gamification/bank/send-rewards', {
        studentIds: selectedRewardIds,
        amountPerStudent: num,
        reason: rewardReason.trim()
      });
      setNotice(data.message || `Sent ${num.toLocaleString()} coins to ${selectedRewardIds.length} student(s).`);
      setSelectedRewardIds([]);
      setRewardAmount('');
      setRewardReason('');
      await Promise.all([fetchBankData(), fetchTreasuryStudents(effectiveBatchFilter)]);
      if (onBalanceChanged) onBalanceChanged();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send treasury rewards.');
    } finally {
      setRewardSending(false);
    }
  };

  const handleFreezeAccounts = async (action = 'freeze', targetIds = null) => {
    const ids = Array.isArray(targetIds) ? targetIds : selectedRewardIds;
    if (ids.length === 0) {
      setError('Select at least one student above to freeze or unfreeze.');
      return;
    }

    let reason = '';
    if (action === 'freeze') {
      const promptRes = await Swal.fire({
        icon: 'warning',
        title: `Freeze ${ids.length} SR Bank Account(s)?`,
        html: `
          <div class="text-left text-xs space-y-2">
            <p class="text-slate-600 dark:text-slate-300">
              Frozen students cannot spend coins in Gamification Shop, Mystery Boxes, Spin Tickets, or transfer coins until unfrozen.
            </p>
            <input id="swal-freeze-reason" type="text" placeholder="Reason (optional, e.g., Disciplinary hold)" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white" />
          </div>
        `,
        showCancelButton: true,
        confirmButtonText: `Freeze (${ids.length})`,
        confirmButtonColor: '#0284c7',
        preConfirm: () => document.getElementById('swal-freeze-reason')?.value || ''
      });
      if (!promptRes.isConfirmed) return;
      reason = promptRes.value || '';
    } else {
      const promptRes = await Swal.fire({
        icon: 'question',
        title: `Unfreeze ${ids.length} SR Bank Account(s)?`,
        text: 'Students will immediately regain permission to spend and transfer their SR Bank coins.',
        showCancelButton: true,
        confirmButtonText: `Unfreeze (${ids.length})`,
        confirmButtonColor: '#10b981'
      });
      if (!promptRes.isConfirmed) return;
    }

    try {
      setFreezeBusy(true);
      setError('');
      setNotice('');
      const { data } = await axios.post('/gamification/bank/freeze', {
        studentIds: ids,
        action,
        reason
      });
      setNotice(data.message || `Account status updated (${action}).`);
      await fetchTreasuryStudents(effectiveBatchFilter);
    } catch (err) {
      setError(err.response?.data?.message || `Failed to ${action} student account(s).`);
    } finally {
      setFreezeBusy(false);
    }
  };

  const downloadStatementCsv = (txnList, filename) => {
    const headers = ['Date', 'Direction', 'Category', 'Description', 'Counterparty', 'Amount', 'BalanceAfter'];
    const rows = (txnList || []).map((t) => [
      new Date(t.createdAt).toLocaleString('en-IN'),
      String(t.direction || '').toUpperCase(),
      CATEGORY_LABELS[t.category] || t.category,
      `"${String(t.description || '').replace(/"/g, '""')}"`,
      `"${String(t.counterpartyName || '').replace(/"/g, '""')}"`,
      t.amount,
      t.balanceAfter
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    downloadStatementCsv(filteredTxns, `SR_Bank_of_India_${isTreasury ? 'Treasury' : 'Passbook'}.csv`);
  };

  if (loading && !card) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-500">
        <div className="w-10 h-10 border-4 border-indigo-500/20 border-t-indigo-600 rounded-full animate-spin" />
        <p className="text-sm font-semibold">Connecting to SR Bank of India...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-700 flex items-center justify-center text-white shadow-md">
            <Landmark size={22} />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              SR Bank of India
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700/50">
                {isTreasury ? 'Treasury Banking' : 'Digital Savings Banking'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isTreasury
                ? `Branch: SRMS27 Digital Treasury Campus • IFSC: ${card?.ifsc || 'SRBI0000108'} • A/C: ${card?.accountNumber || '—'}`
                : `Branch: SRMS27 Digital Treasury Campus • IFSC: ${card?.ifsc || 'SRBI0000108'} • Account Statement & NEFT Transfers`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isTreasury && (
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-1 text-xs font-bold">
              {isAdmin ? (
                <>
                  <button
                    onClick={() => setTreasuryScope('all')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${treasuryScope === 'all' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    All Bank Ledgers
                  </button>
                  <button
                    onClick={() => setTreasuryScope('mine')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${treasuryScope === 'mine' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    Admin Treasury A/C
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => { setTreasuryScope('mine'); setTreasuryView('overview'); }}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${treasuryView === 'overview' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    Treasury Pool A/C
                  </button>
                  <button
                    onClick={() => setTreasuryView('awards')}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${treasuryView === 'awards' ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    <Trophy size={12} /> Leaderboard Awards
                  </button>
                </>
              )}
            </div>
          )}
          <button
            onClick={() => {
              fetchBankData();
              if (isTreasury) fetchTreasuryStudents(effectiveBatchFilter);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-all cursor-pointer"
          >
            <RefreshCw size={14} className={loading || rewardStudentsLoading ? 'animate-spin' : ''} /> Refresh Statement
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-300 text-xs font-bold">
          {error}
        </div>
      )}
      {notice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
          {notice}
        </div>
      )}

      {!isTreasury && freezeStatus?.isFrozen && (
        <div className="px-4 py-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border-2 border-sky-300 dark:border-sky-700/70 text-sky-900 dark:text-sky-100 flex items-start gap-3 shadow-sm">
          <div className="w-9 h-9 rounded-xl bg-sky-500/20 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
            <Snowflake size={18} />
          </div>
          <div className="text-xs space-y-0.5">
            <p className="font-black text-sm text-sky-950 dark:text-white flex items-center gap-2">
              SR Bank Account Frozen
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-600 text-white">
                Spending Paused
              </span>
            </p>
            <p className="font-semibold text-sky-800 dark:text-sky-200">
              Your existing balance ({Number(balances.wallet || 0).toLocaleString()} coins) is safely held, but purchases, Mystery Boxes, Spin Tickets, and transfers are blocked until your Mentor or Admin unfreezes your account.
            </p>
            {freezeStatus.reason && (
              <p className="text-[11px] font-bold text-rose-600 dark:text-rose-300">
                Reason: {freezeStatus.reason}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Leaderboard Top-3 Mentor Awards Deck */}
      {isTreasury && treasuryView === 'awards' ? (
        <LeaderboardMentorAwardsPanel
          batchId={effectiveBatchFilter}
          availableBalance={Number(balances.wallet || 0)}
          onAwarded={async () => {
            await fetchBankData();
            await fetchTreasuryStudents(effectiveBatchFilter);
          }}
        />
      ) : (
      <>
      {/* Virtual Card + Balances Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Virtual Debit Card */}
        <div className="lg:col-span-5">
          <div
            className={`relative overflow-hidden rounded-3xl p-6 text-white shadow-xl border ${
              isTreasury
                ? 'bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 border-emerald-500/30'
                : freezeStatus?.isFrozen
                  ? 'bg-gradient-to-br from-slate-900 via-sky-950 to-slate-900 border-sky-400/50'
                  : 'bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-950 border-indigo-400/30'
            }`}
          >
            <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-indigo-500/20 blur-2xl pointer-events-none" />
            <div className="absolute -left-10 -bottom-12 w-40 h-40 rounded-full bg-amber-400/15 blur-2xl pointer-events-none" />

            <div className="relative flex items-start justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-amber-300 font-bold">
                  {card?.bankName || 'SR Bank of India'}
                </p>
                <p className="text-xs text-slate-300 mt-0.5">{card?.accountType}</p>
              </div>
              <div className="flex items-center gap-1.5">
                {!isTreasury && freezeStatus?.isFrozen && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/30 border border-rose-300/60 text-[10px] font-black tracking-wider text-rose-100">
                    <Snowflake size={11} /> FROZEN
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-[10px] font-extrabold tracking-wider text-amber-200">
                  {card?.tier || 'REWARDS'}
                </span>
              </div>
            </div>

            {/* EMV Chip + Contactless */}
            <div className="relative flex items-center justify-between mt-6 mb-4">
              <div className="w-11 h-8 rounded-lg bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-500 border border-amber-200/60 shadow-inner flex items-center justify-center">
                <div className="w-6 h-4 border border-amber-700/40 rounded-sm" />
              </div>
              <button
                type="button"
                onClick={() => setShowCardNumber((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold transition-all"
              >
                {showCardNumber ? <EyeOff size={13} /> : <Eye size={13} />}
                {showCardNumber ? 'Hide Card' : 'Reveal Card'}
              </button>
            </div>

            {/* Card Number */}
            <div className="relative font-mono text-lg sm:text-xl font-bold tracking-[0.14em] text-white">
              {showCardNumber ? card?.fullCardNumber : card?.maskedCardNumber}
            </div>

            {/* Bottom Details */}
            <div className="relative grid grid-cols-3 gap-2 mt-6 pt-4 border-t border-white/15 text-xs">
              <div className="col-span-1">
                <p className="text-[9px] uppercase tracking-wider text-slate-400">Card Holder</p>
                <p className="font-bold truncate">{card?.holderName}</p>
                {card?.rollNumber && <p className="text-[10px] text-indigo-200 font-mono">{card.rollNumber}</p>}
              </div>
              <div>
                <p className="text-[9px] uppercase tracking-wider text-slate-400">Valid Thru</p>
                <p className="font-mono font-bold">{card?.validThru || '12/29'}</p>
              </div>
              <div>
                <p className="text-[9px] uppercase tracking-wider text-slate-400">CVV</p>
                <button
                  type="button"
                  onClick={() => setShowCvv((v) => !v)}
                  className="font-mono font-bold underline decoration-dotted hover:text-amber-300"
                >
                  {showCvv ? card?.cvv : '•••'}
                </button>
              </div>
            </div>
          </div>

          {/* Account & IFSC Strip */}
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/60 rounded-xl p-3 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase text-slate-400">Account No.</p>
                <p className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100 truncate">
                  {card?.accountNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(card?.accountNumber, 'acct')}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500"
                title="Copy Account Number"
              >
                {copiedField === 'acct' ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              </button>
            </div>
            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/60 rounded-xl p-3 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase text-slate-400">IFSC Code</p>
                <p className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100 truncate">
                  {card?.ifsc || 'SRBI0000108'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(card?.ifsc || 'SRBI0000108', 'ifsc')}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500"
                title="Copy IFSC Code"
              >
                {copiedField === 'ifsc' ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              </button>
            </div>
          </div>
        </div>

        {/* Summary Metrics + Action Forms */}
        <div className={`lg:col-span-7 ${isTreasury ? 'flex flex-col' : 'space-y-4'}`}>
          {isTreasury ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 auto-rows-fr gap-3.5 flex-1 h-full">
                <div className="flex flex-col justify-between rounded-2xl border border-emerald-200/70 dark:border-emerald-500/30 bg-gradient-to-br from-emerald-50/80 to-white dark:from-emerald-950/30 dark:to-slate-900 p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <span className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Wallet size={15} />
                      </span>
                      {treasuryScope === 'admin_bank' ? 'Admin Vault Balance' : 'Available Pool Balance'}
                    </p>
                  </div>
                  <p className="text-3xl font-black text-slate-900 dark:text-white my-2 flex items-center gap-2 tabular-nums">
                    {Number(balances.wallet || 0).toLocaleString('en-IN')} <GoldCoinIcon size={20} />
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {treasuryScope === 'admin_bank' ? 'Admin Treasury Balance' : 'Clearing Balance Held'}
                  </p>
                </div>

                {isAdmin ? (
                  <div className="flex flex-col justify-between rounded-2xl border border-indigo-200/70 dark:border-indigo-500/30 bg-gradient-to-br from-indigo-50/80 to-white dark:from-indigo-950/30 dark:to-slate-900 p-5 shadow-sm">
                    <p className="text-xs font-extrabold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                      <span className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <Sparkles size={15} />
                      </span>
                      Admin Vault Deposits
                    </p>
                    <p className="text-3xl font-black text-indigo-600 dark:text-indigo-300 my-2 flex items-center gap-2 tabular-nums">
                      {Number(treasurySummary.adminGamificationTotal ?? treasurySummary.gamificationCollected ?? 0).toLocaleString('en-IN')} <GoldCoinIcon size={20} />
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {treasurySummary.adminGamificationCount ?? treasurySummary.gamificationCount ?? 0} settled debit receipts
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col justify-between rounded-2xl border border-indigo-200/70 dark:border-indigo-500/30 bg-gradient-to-br from-indigo-50/80 to-white dark:from-indigo-950/30 dark:to-slate-900 p-5 shadow-sm">
                    <p className="text-xs font-extrabold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                      <span className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <ArrowDownLeft size={15} />
                      </span>
                      Total Credited (CR)
                    </p>
                    <p className="text-3xl font-black text-indigo-600 dark:text-indigo-300 my-2 flex items-center gap-2 tabular-nums">
                      +{Number(treasurySummary.totalCollected || 0).toLocaleString('en-IN')} <GoldCoinIcon size={20} />
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Total inflow to your Mentor Pool A/C
                    </p>
                  </div>
                )}

                <div className="flex flex-col justify-between rounded-2xl border border-teal-200/70 dark:border-teal-500/30 bg-gradient-to-br from-teal-50/80 to-white dark:from-teal-950/30 dark:to-slate-900 p-5 shadow-sm">
                  <p className="text-xs font-extrabold text-teal-700 dark:text-teal-300 flex items-center gap-1.5">
                    <span className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                      <ShieldAlert size={15} />
                    </span>
                    Penalties &amp; SRST (CR)
                  </p>
                  <p className="text-3xl font-black text-emerald-600 dark:text-emerald-400 my-2 flex items-center gap-2 tabular-nums">
                    +{Number((treasurySummary.penaltyCollected || 0) + (treasurySummary.serviceTaxCollected || 0)).toLocaleString('en-IN')} <GoldCoinIcon size={20} />
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {treasurySummary.penaltyCount || 0} penalties • {Number(treasurySummary.serviceTaxCollected || 0).toLocaleString('en-IN')} SRST ({treasurySummary.serviceTaxCount || 0})
                  </p>
                </div>

                <div className="flex flex-col justify-between rounded-2xl border border-amber-200/70 dark:border-amber-500/30 bg-gradient-to-br from-amber-50/80 to-white dark:from-amber-950/25 dark:to-slate-900 p-5 shadow-sm">
                  <p className="text-xs font-extrabold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <span className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <ArrowUpRight size={15} />
                    </span>
                    Disbursements (DR)
                  </p>
                  <p className="text-3xl font-black text-rose-600 dark:text-rose-400 my-2 flex items-center gap-2 tabular-nums">
                    -{Number(treasurySummary.rewardsDistributed || 0).toLocaleString('en-IN')} <GoldCoinIcon size={20} />
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {treasurySummary.distributionCount || 0} outgoing payouts
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Student KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/60 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Wallet size={14} className="text-amber-500" /> Available Balance
                  </p>
                  <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5 flex items-center gap-1.5">
                    {Number(balances.wallet || 0).toLocaleString()} <GoldCoinIcon size={20} />
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/60 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <ArrowDownLeft size={14} className="text-emerald-500" /> Total Credited
                  </p>
                  <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1.5 flex items-center gap-1.5">
                    +{Number(summary.totalCredited || 0).toLocaleString()} <GoldCoinIcon size={20} />
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/60 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <ArrowUpRight size={14} className="text-rose-500" /> Total Debited
                  </p>
                  <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1.5 flex items-center gap-1.5">
                    -{Number(summary.totalDebited || 0).toLocaleString()} <GoldCoinIcon size={20} />
                  </p>
                </div>
              </div>

              {/* Instant NEFT Transfer — Account Number, IFSC Code & Card CVV */}
              <form
                onSubmit={handleTransferSubmit}
                className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/60 rounded-2xl p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Send size={15} className="text-emerald-500" /> Instant Fund Transfer (NEFT / IMPS)
                  </h3>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {summary.totalTransactions || transactions.length || 0} statement entries
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Beneficiary Account No.
                    </label>
                    <input
                      type="text"
                      maxLength={14}
                      disabled={freezeStatus?.isFrozen}
                      placeholder="e.g. SRBI3121143389"
                      value={acctNumberInput}
                      onChange={(e) => setAcctNumberInput(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Beneficiary IFSC Code
                    </label>
                    <input
                      type="text"
                      maxLength={11}
                      disabled={freezeStatus?.isFrozen}
                      placeholder="SRBI0000108"
                      value={ifscInput}
                      onChange={(e) => setIfscInput(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                    />
                  </div>
                </div>

                {lookupLoading && (
                  <p className="text-[11px] text-slate-500 font-semibold px-1">
                    Verifying beneficiary SR Bank account...
                  </p>
                )}
                {!lookupLoading && lookupError && (
                  <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                    {lookupError}
                  </div>
                )}
                {!lookupLoading && verifiedBeneficiary && (
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={verifiedBeneficiary.avatar || '/logo.png'}
                        alt={verifiedBeneficiary.name}
                        className="w-8 h-8 rounded-full object-cover border border-emerald-300 shrink-0"
                        onError={(e) => { e.target.src = '/logo.png'; }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {verifiedBeneficiary.name}
                        </p>
                        <p className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300 truncate">
                          A/C: {verifiedBeneficiary.accountNumber} • IFSC: {verifiedBeneficiary.ifsc}
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black uppercase tracking-wider shrink-0">
                      Verified
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Amount (Coins)
                    </label>
                    <input
                      type="number"
                      min="2"
                      disabled={freezeStatus?.isFrozen}
                      placeholder="Min 2 Coins"
                      value={transferAmount}
                      onChange={(e) => setTransferAmount(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Your Card CVV (3 Digits)
                    </label>
                    <div className="relative">
                      <input
                        type={showTransferCvv ? 'text' : 'password'}
                        inputMode="numeric"
                        maxLength={3}
                        disabled={freezeStatus?.isFrozen}
                        placeholder="•••"
                        value={cvvInput}
                        onChange={(e) => setCvvInput(e.target.value.replace(/\D/g, '').slice(0, 3))}
                        className="w-full pl-3 pr-8 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowTransferCvv((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        title={showTransferCvv ? 'Hide CVV' : 'Show CVV'}
                      >
                        {showTransferCvv ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Payment Remark
                    </label>
                    <input
                      type="text"
                      disabled={freezeStatus?.isFrozen}
                      placeholder="Optional note"
                      value={transferNote}
                      onChange={(e) => setTransferNote(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                    />
                  </div>
                </div>

                {(() => {
                  const gross = Math.floor(Number(transferAmount) || 0);
                  const recipientNet = Math.floor(gross * 0.5);
                  const srstTax = gross - recipientNet;
                  return (
                    <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 px-3.5 py-2.5 text-[11px] flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-amber-800 dark:text-amber-200">
                        SRST — SR Service Tax (50% to Mentor Bank) applies to student transfers
                      </span>
                      {gross >= 2 && (
                        <span className="font-mono font-black text-slate-800 dark:text-slate-100">
                          Recipient gets +{recipientNet.toLocaleString()} Coins • SRST Tax: -{srstTax.toLocaleString()} Coins
                        </span>
                      )}
                    </div>
                  );
                })()}

                <button
                  type="submit"
                  disabled={transferBusy || freezeStatus?.isFrozen}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {freezeStatus?.isFrozen
                    ? 'Account Frozen — Transfers Disabled'
                    : (transferBusy ? 'Authorizing Transfer...' : 'Authorize & Transfer Coins')}
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Treasury Rewards Component — Select Students & Send Coins */}
      {isTreasury && (
        <form
          onSubmit={handleSendTreasuryRewards}
          className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/60 rounded-2xl p-5 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-sm">
                <Gift size={19} />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  Account Controls &amp; Bulk Fund Disbursement
                  {selectedRewardIds.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                      {selectedRewardIds.length} accounts selected
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select beneficiary SR Bank accounts below to freeze/unfreeze spending or disburse coins directly from your Treasury Pool balance.
                </p>
              </div>
            </div>

            {selectedRewardIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedRewardIds([])}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200 text-[11px] font-bold hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors cursor-pointer"
              >
                Clear Selection ({selectedRewardIds.length})
              </button>
            )}
          </div>

          {!isAdmin && treasuryScope === 'admin_bank' && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 text-xs font-semibold">
              You are previewing the read-only Admin Vault Statement. Switch back to <strong>Treasury Pool A/C</strong> above to authorize disbursements from your Treasury balance.
            </div>
          )}

          {/* Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={rewardSearch}
                onChange={(e) => setRewardSearch(e.target.value)}
                placeholder="Search student name or roll no..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {scopedBatchId ? (
              <div className="px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-700/60 bg-indigo-50/70 dark:bg-indigo-950/40 text-xs font-bold text-indigo-700 dark:text-indigo-200 flex items-center justify-between gap-2">
                <span className="truncate">
                  Batch: {activeBatch?.batchName || treasuryBatches.find((b) => String(b._id) === String(scopedBatchId))?.batchName || 'Current Active Batch'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black shrink-0">
                  This Batch Only
                </span>
              </div>
            ) : (
              <select
                value={rewardBatchFilter}
                onChange={(e) => setRewardBatchFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">All Assigned Batches ({treasuryBatches.length})</option>
                {treasuryBatches.map((b) => (
                  <option key={b._id} value={b._id}>{b.batchName}</option>
                ))}
              </select>
            )}

            <select
              value={rewardClusterFilter}
              onChange={(e) => setRewardClusterFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="all">All Clusters</option>
              {rewardClusterOptions.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Multi-Select Student Picker + Account Freeze Controls */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50/50 dark:bg-slate-900/40">
            <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-2 text-[11px] font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisibleRewards}
                    className="w-3.5 h-3.5 rounded accent-emerald-600 cursor-pointer"
                  />
                  <span>Select All Shown ({filteredRewardStudents.length})</span>
                </label>

                <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-[10px] font-bold">
                  {[
                    { id: 'all', label: `All (${treasuryStudents.length})` },
                    { id: 'active', label: 'Active' },
                    { id: 'frozen', label: `Frozen (${frozenStudentCount})` }
                  ].map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setFreezeFilter(pill.id)}
                      className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                        freezeFilter === pill.id
                          ? (pill.id === 'frozen' ? 'bg-sky-600 text-white' : 'bg-indigo-600 text-white')
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Users size={13} /> {selectedRewardIds.length} selected
                </span>
                <button
                  type="button"
                  disabled={freezeBusy || selectedRewardIds.length === 0}
                  onClick={() => handleFreezeAccounts('freeze')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-45 text-white text-[10px] font-black cursor-pointer transition-colors"
                  title="Freeze selected student SR Bank accounts so they cannot spend coins"
                >
                  <Snowflake size={12} /> Freeze ({selectedRewardIds.length})
                </button>
                <button
                  type="button"
                  disabled={freezeBusy || selectedRewardIds.length === 0}
                  onClick={() => handleFreezeAccounts('unfreeze')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-[10px] font-black cursor-pointer transition-colors"
                  title="Unfreeze selected student SR Bank accounts so they can spend coins again"
                >
                  <Unlock size={12} /> Unfreeze ({selectedRewardIds.length})
                </button>
              </div>
            </div>

            {rewardStudentsLoading ? (
              <div className="py-8 text-center text-xs font-semibold text-slate-500">
                Loading beneficiary accounts...
              </div>
            ) : rewardStudentsError ? (
              <div className="py-8 text-center space-y-2">
                <p className="text-xs font-bold text-rose-600 dark:text-rose-400">{rewardStudentsError}</p>
                <button
                  type="button"
                  onClick={() => fetchTreasuryStudents(effectiveBatchFilter)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  Retry Loading Accounts
                </button>
              </div>
            ) : filteredRewardStudents.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No beneficiary accounts match your current filters.
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-2.5">
                {filteredRewardStudents.map((stu) => {
                  const sid = String(stu._id);
                  const checked = selectedRewardIds.includes(sid);
                  return (
                    <label
                      key={sid}
                      className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer transition-all select-none ${
                        checked
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700 shadow-xs'
                          : stu.isBankFrozen
                            ? 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-300 dark:border-sky-800/70'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRewardStudent(sid)}
                          className="w-3.5 h-3.5 rounded accent-emerald-600 shrink-0 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{stu.name}</p>
                            {stu.isBankFrozen && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase bg-sky-600 text-white shrink-0"
                                title={stu.bankFrozenReason || 'Account frozen'}
                              >
                                <Snowflake size={9} /> Frozen
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] font-mono text-slate-500 truncate">
                            {stu.accountNumber || stu.rollNumber || '—'}{stu.rollNumber ? ` • ${stu.rollNumber}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-black text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
                          {Number(stu.coins || 0).toLocaleString()}
                          <GoldCoinIcon size={11} />
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            openStudentTransactionsModal(stu);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-600 hover:text-white text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700/60 text-[10px] font-black cursor-pointer transition-colors"
                          title={`View SR Bank transactions for ${stu.name}`}
                        >
                          <History size={11} /> Txns
                        </button>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Coins per Student + Quick Presets + Reason + Submit */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Coins per Student
                </label>
                <div className="flex items-center gap-1">
                  {REWARD_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRewardAmount(String(preset))}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-black cursor-pointer transition-colors ${
                        Number(rewardAmount) === preset
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      {preset >= 1000 ? `${preset / 1000}k` : preset}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                min="1"
                placeholder="e.g., 1000"
                value={rewardAmount}
                onChange={(e) => setRewardAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="md:col-span-5 space-y-1.5">
              <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Reward Reason / Note
              </label>
              <input
                type="text"
                placeholder="e.g., Top Performer / Hackathon Reward"
                value={rewardReason}
                onChange={(e) => setRewardReason(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={
                  rewardSending ||
                  selectedRewardIds.length === 0 ||
                  Math.floor(Number(rewardAmount)) <= 0 ||
                  (!isAdmin && treasuryScope === 'admin_bank')
                }
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition-all shadow-sm shadow-emerald-600/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Gift size={14} />
                <span>
                  {rewardSending
                    ? 'Sending Rewards...'
                    : selectedRewardIds.length > 0 && Math.floor(Number(rewardAmount)) > 0
                    ? `Send ${(selectedRewardIds.length * Math.floor(Number(rewardAmount))).toLocaleString()} Coins`
                    : 'Send Rewards Now'}
                </span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Passbook / Banking Account Statement Table */}
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/60 rounded-2xl p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {isTreasury ? 'SR Bank Treasury Account Statement' : 'SR Bank Passbook & Account Statement'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              A/C {card?.accountNumber || '—'} • IFSC {card?.ifsc || 'SRBI0000108'} • Showing {filteredTxns.length} of {transactions.length} entries
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search narration or A/C..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <select
              value={dirFilter}
              onChange={(e) => setDirFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Types</option>
              <option value="credit">Credits (CR)</option>
              <option value="debit">Debits (DR)</option>
            </select>

            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              <Download size={13} /> Export Statement CSV
            </button>
          </div>
        </div>

        {filteredTxns.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-sm">
            No SR Bank statement entries found matching your filters yet.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[460px] overflow-y-auto rounded-xl border border-slate-200/70 dark:border-slate-700/60">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900/95 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3">Date &amp; Time</th>
                  <th className="py-2.5 px-3">Particulars / Narration</th>
                  <th className="py-2.5 px-3">Category / Counterparty</th>
                  <th className="py-2.5 px-3 text-right">Debit (DR)</th>
                  <th className="py-2.5 px-3 text-right">Credit (CR)</th>
                  <th className="py-2.5 px-3 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-xs">
                {filteredTxns.map((txn) => {
                  const isCredit = txn.direction === 'credit';
                  const hasBal = txn.balanceAfter !== null && txn.balanceAfter !== undefined;
                  return (
                    <tr key={txn._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-700/20 transition-colors">
                      <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        {new Date(txn.createdAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short'
                        })}
                      </td>
                      <td className="py-2.5 px-3 max-w-xs">
                        <p className="font-bold text-slate-900 dark:text-white truncate" title={txn.description}>
                          {txn.description}
                        </p>
                        {txn.referenceId && (
                          <p className="text-[10px] font-mono text-slate-400 truncate">Ref: {txn.referenceId}</p>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                          {CATEGORY_LABELS[txn.category] || txn.category}
                        </span>
                        {txn.counterpartyName && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[190px]">
                            {txn.counterpartyName}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap font-black text-rose-600 dark:text-rose-400">
                        {!isCredit ? `-${Number(txn.amount || 0).toLocaleString()}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap font-black text-emerald-600 dark:text-emerald-400">
                        {isCredit ? `+${Number(txn.amount || 0).toLocaleString()}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono font-bold text-slate-700 dark:text-slate-200">
                        {hasBal ? Number(txn.balanceAfter).toLocaleString() : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Individual Student SR Bank Transactions Modal */}
      {txnModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          onClick={() => setTxnModalOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/70">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
                    {txnModalData?.student?.name || txnModalStudent?.name || 'Student'} — SR Bank Statement
                  </h3>
                  {(txnModalData?.student?.rollNumber || txnModalStudent?.rollNumber) && (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono text-[11px] font-bold">
                      {txnModalData?.student?.rollNumber || txnModalStudent?.rollNumber}
                    </span>
                  )}
                  {(txnModalData?.freezeStatus?.isFrozen || txnModalStudent?.isBankFrozen) && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-black">
                      <Snowflake size={10} /> Frozen
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  A/C: {txnModalData?.card?.accountNumber || txnModalStudent?.accountNumber || '—'} • IFSC: {txnModalData?.card?.ifsc || 'SRBI0000108'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTxnModalOpen(false)}
                className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                title="Close"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {txnModalLoading ? (
                <div className="py-14 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Loader2 size={26} className="animate-spin text-indigo-500" />
                  <p className="text-xs font-bold">Loading student bank ledger...</p>
                </div>
              ) : txnModalError ? (
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-xs font-bold text-rose-700 dark:text-rose-300">
                  {txnModalError}
                </div>
              ) : txnModalData && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40">
                      <p className="text-[10px] font-black uppercase text-amber-700 dark:text-amber-300">Wallet</p>
                      <p className="text-lg font-black text-amber-700 dark:text-amber-300">
                        {Number(txnModalData.balances?.wallet || 0).toLocaleString()}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/40">
                      <p className="text-[10px] font-black uppercase text-indigo-700 dark:text-indigo-300">Vault</p>
                      <p className="text-lg font-black text-indigo-700 dark:text-indigo-300">
                        {Number(txnModalData.balances?.vault || 0).toLocaleString()}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40">
                      <p className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-300">Total Credited</p>
                      <p className="text-lg font-black text-emerald-700 dark:text-emerald-300">
                        +{Number(txnModalData.summary?.totalCredited || 0).toLocaleString()}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40">
                      <p className="text-[10px] font-black uppercase text-rose-700 dark:text-rose-300">Total Debited</p>
                      <p className="text-lg font-black text-rose-700 dark:text-rose-300">
                        -{Number(txnModalData.summary?.totalDebited || 0).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="relative">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={txnModalSearch}
                          onChange={(e) => setTxnModalSearch(e.target.value)}
                          placeholder="Search student statement..."
                          className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <select
                        value={txnModalDirFilter}
                        onChange={(e) => setTxnModalDirFilter(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <option value="all">All ({txnModalData.transactions?.length || 0})</option>
                        <option value="credit">Credits Only</option>
                        <option value="debit">Debits Only</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadStatementCsv(
                          filteredModalTxns,
                          `SR_Bank_${txnModalData.student?.rollNumber || txnModalData.student?.name || 'Student'}_Statement.csv`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      <Download size={13} /> Export CSV
                    </button>
                  </div>

                  {filteredModalTxns.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                      No transactions match the selected filter.
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-[45vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
                      <table className="w-full text-left border-collapse min-w-[640px]">
                        <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                          <tr>
                            <th className="py-2.5 px-3">Date &amp; Time</th>
                            <th className="py-2.5 px-3">Particulars / Narration</th>
                            <th className="py-2.5 px-3">Category</th>
                            <th className="py-2.5 px-3 text-right">Debit (DR)</th>
                            <th className="py-2.5 px-3 text-right">Credit (CR)</th>
                            <th className="py-2.5 px-3 text-right">Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                          {filteredModalTxns.map((txn) => {
                            const isCredit = txn.direction === 'credit';
                            const hasBal = txn.balanceAfter !== null && txn.balanceAfter !== undefined;
                            return (
                              <tr key={txn._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                                <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                                  {new Date(txn.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                                </td>
                                <td className="py-2.5 px-3 max-w-xs">
                                  <p className="font-bold text-slate-900 dark:text-white truncate" title={txn.description}>
                                    {txn.description}
                                  </p>
                                  {txn.counterpartyName && (
                                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                      {txn.counterpartyName}
                                    </p>
                                  )}
                                </td>
                                <td className="py-2.5 px-3">
                                  <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                    {CATEGORY_LABELS[txn.category] || txn.category}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right whitespace-nowrap font-black text-rose-600 dark:text-rose-400">
                                  {!isCredit ? `-${Number(txn.amount || 0).toLocaleString()}` : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right whitespace-nowrap font-black text-emerald-600 dark:text-emerald-400">
                                  {isCredit ? `+${Number(txn.amount || 0).toLocaleString()}` : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono font-bold text-slate-700 dark:text-slate-200">
                                  {hasBal ? Number(txn.balanceAfter).toLocaleString() : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};

export default SRBankPanel;
