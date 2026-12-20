import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Trophy, Medal, Flame, Eye, Layers, Users, Zap, CheckSquare, ChevronLeft, ChevronRight } from 'lucide-react';
import Loader from '../../components/Loader';
import ClusterBadge from '../../components/ClusterBadge';
import { useAuth } from '../../context/AuthContext';
import { useGlobalBatch } from '../../context/GlobalBatchContext';
import GoldCoinIcon from '../../components/GoldCoinIcon';
import { LeagueSvgIcon } from '../../components/gamification/GamificationSvgIcons';
import {
  PET_EMOJIS,
  getBorderPreviewClass,
  getEffectRingClass,
  getTitleEffectClass
} from '../../utils/gamificationCosmetics';
import { resolveMediaUrl, handleMediaImgError } from '../../utils/mediaUrl';

const formatScore = (val) => {
  if (val === undefined || val === null || isNaN(val)) return '0';
  return String(Math.round((Number(val) + Number.EPSILON) * 100) / 100);
};

const getNamecolorClass = (value) => {
  const classes = {
    'text-green-500': 'text-green-500',
    'text-blue-500': 'text-blue-500',
    'text-purple-500': 'text-purple-500',
    'text-amber-500': 'text-amber-500',
    'text-transparent bg-clip-text bg-gradient-to-r from-red-500 via-green-500 to-blue-500 font-extrabold': 'text-transparent bg-clip-text bg-gradient-to-r from-red-500 via-green-500 to-blue-500 font-extrabold',
    'text-emerald-600 font-extrabold': 'text-emerald-600 font-extrabold',
    'text-red-500 font-bold animate-pulse': 'text-red-500 font-bold animate-pulse',
    'text-cyan-400 font-black animate-pulse': 'text-cyan-400 font-black animate-pulse',
    'text-indigo-400 font-extrabold': 'text-indigo-400 font-extrabold',
    'text-yellow-400 font-extrabold animate-bounce duration-[2000ms]': 'text-yellow-400 font-extrabold animate-bounce duration-[2000ms]'
  };
  return classes[value] || value || '';
};

const StudentLeaderboard = ({ boardMode = 'mock_drive' }) => {
  const isClusterBoard = boardMode === 'cluster';
  const navigate = useNavigate();
  const { user, socket } = useAuth();
  const { selectedBatchId, selectedBatchName } = useGlobalBatch();
  const [batches, setBatches] = useState([]);
  const [selectedBatch, setSelectedBatch] = useState('');
  const [leaderboard, setLeaderboard] = useState([]);
  const [mockDrivesList, setMockDrivesList] = useState([]);
  const [totalMaxMockMarks, setTotalMaxMockMarks] = useState(0);
  const driveScrollRef = useRef(null);
  const [clusterBoardMeta, setClusterBoardMeta] = useState({
    clusterId: null,
    clusterName: '',
    clusterColor: 'indigo',
    isUnassignedStudent: false,
    clusters: [],
    entries: []
  });
  const [selectedClusterId, setSelectedClusterId] = useState('');
  const [loading, setLoading] = useState(true);

  // Profile Modal Compare states
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileData, setProfileData] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');

  const handleViewProfile = async (studentId) => {
    setSelectedStudentId(studentId);
    setProfileModalOpen(true);
    setProfileLoading(true);
    setProfileError('');
    setProfileData(null);
    try {
      const { data } = await axios.get(`/gamification/profile/${studentId}`);
      setProfileData(data);
    } catch (err) {
      console.error('Failed to fetch student profile:', err);
      setProfileError(err.response?.data?.message || 'Could not load profile. Please try again.');
    } finally {
      setProfileLoading(false);
    }
  };

  useEffect(() => {
    const fetchBatches = async () => {
      try {
        let batchList = [];
        if (user?.role === 'admin' || user?.role === 'mentor') {
          const { data } = await axios.get('/batches');
          batchList = data.map(b => ({
            _id: b._id,
            batchId: b
          }));
        } else {
          const { data } = await axios.get('/enrollments/my');
          batchList = data;
        }
        setBatches(batchList);
        if (batchList.length > 0) {
          const matchingGlobal = selectedBatchId && batchList.some(b => (b.batchId?._id || b.batchId) === selectedBatchId);
          setSelectedBatch(matchingGlobal ? selectedBatchId : (batchList[0].batchId?._id || batchList[0].batchId));
        } else {
          setLoading(false);
        }
      } catch (error) {
        console.error('Error fetching batches:', error);
        setLoading(false);
      }
    };
    if (user) {
      fetchBatches();
    }
  }, [user]);

  useEffect(() => {
    if (selectedBatchId && (user?.role === 'admin' || user?.role === 'mentor')) {
      setSelectedBatch(selectedBatchId);
    }
  }, [selectedBatchId, user?.role]);

  const userRole = user?.role;

  const fetchLeaderboardData = useCallback(async (forceRefresh = false) => {
    if (!selectedBatch) return;
    try {
      setLoading(true);
      if (isClusterBoard) {
        const params = new URLSearchParams();
        if (forceRefresh) params.set('refresh', 'true');
        if (selectedClusterId && (userRole === 'admin' || userRole === 'mentor')) {
          params.set('clusterId', selectedClusterId);
        }
        const qs = params.toString();
        const { data } = await axios.get(`/analytics/cluster-leaderboard/${selectedBatch}${qs ? `?${qs}` : ''}`);
        setClusterBoardMeta({
          clusterId: data?.clusterId || null,
          clusterName: data?.clusterName || '',
          clusterColor: data?.clusterColor || 'indigo',
          isUnassignedStudent: Boolean(data?.isUnassignedStudent),
          clusters: Array.isArray(data?.clusters) ? data.clusters : [],
          entries: Array.isArray(data?.entries) ? data.entries : []
        });
        if (data?.clusterId && !selectedClusterId) {
          setSelectedClusterId(data.clusterId);
        }
      } else {
        const { data } = await axios.get(
          `/analytics/leaderboard/${selectedBatch}?includeDrives=true${forceRefresh ? '&refresh=true' : ''}`
        );
        if (Array.isArray(data)) {
          setLeaderboard(data);
          setMockDrivesList([]);
          setTotalMaxMockMarks(0);
        } else {
          setLeaderboard(Array.isArray(data?.entries) ? data.entries : []);
          setMockDrivesList(Array.isArray(data?.mockDrives) ? data.mockDrives : []);
          setTotalMaxMockMarks(Number(data?.totalMaxMockMarks) || 0);
        }
      }
    } catch (error) {
      console.error('Error fetching leaderboard:', error);
    } finally {
      setLoading(false);
    }
  }, [selectedBatch, isClusterBoard, selectedClusterId, userRole]);

  useEffect(() => {
    setSelectedClusterId('');
  }, [selectedBatch, isClusterBoard]);

  useEffect(() => {
    fetchLeaderboardData();
  }, [fetchLeaderboardData]);

  useEffect(() => {
    if (!socket) return;
    const handleClusterSync = () => fetchLeaderboardData(true);
    socket.on('clusters_updated', handleClusterSync);
    return () => {
      socket.off('clusters_updated', handleClusterSync);
    };
  }, [socket, fetchLeaderboardData]);

  const activeEntries = isClusterBoard ? (clusterBoardMeta.entries || []) : (leaderboard || []);

  const selectedLeaderboardStudent = useMemo(() => {
    if (!selectedStudentId) return null;
    return activeEntries.find(s => s.studentId === selectedStudentId) || null;
  }, [activeEntries, selectedStudentId]);

  if (loading && !selectedBatch) return <Loader />;

  if (!loading && batches.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <div className="w-24 h-24 bg-rose-100 dark:bg-rose-900/30 rounded-full flex items-center justify-center mb-6">
          <Trophy size={40} className="text-rose-500" />
        </div>
        <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-4">No Batch Assigned</h2>
        <p className="text-slate-600 dark:text-slate-400 max-w-md text-base">
          You are not currently assigned to a batch. Please contact your Administrator or Mentor to be assigned to a batch.
        </p>
      </div>
    );
  }

  const isBoardInactive = activeEntries.length === 0 || activeEntries.every(s => (s.overallScore || 0) === 0);

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-10">
      {/* Compact Hero Header & Switcher */}
      <div className={`flex flex-col gap-2 px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl text-white shadow-lg relative overflow-hidden ${
        isClusterBoard
          ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 shadow-emerald-500/15'
          : 'bg-gradient-to-r from-indigo-600 via-purple-600 to-violet-600 shadow-indigo-500/15'
      }`}>
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {isClusterBoard ? (
              <Layers className="text-emerald-200 shrink-0" size={22} />
            ) : (
              <Trophy className="text-amber-300 shrink-0" size={22} />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight truncate">
                  {isClusterBoard ? 'Cluster Leaderboard' : 'Mock Drive Leaderboard'}
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-white/20 border border-white/25">
                  {isClusterBoard ? 'Cluster' : `${activeEntries.length} Students`}
                </span>
                {(user?.role === 'admin' || user?.role === 'mentor') ? (
                  <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/20 border border-white/20 text-white/95 truncate max-w-[230px]">
                    {selectedBatchName || batches.find(b => (b.batchId?._id || b.batchId) === selectedBatch)?.batchId?.batchName || 'Batch'}
                  </span>
                ) : (
                  <select
                    className="bg-white/20 border border-white/30 text-white rounded-lg px-2.5 py-1 outline-none text-[11px] font-bold backdrop-blur-sm cursor-pointer"
                    value={selectedBatch}
                    onChange={(e) => setSelectedBatch(e.target.value)}
                  >
                    {batches.map(b => (
                      <option key={b._id} value={b.batchId._id} className="text-slate-900">{b.batchId.batchName}</option>
                    ))}
                  </select>
                )}
              </div>
              <p className="text-white/80 text-[11px] font-medium truncate">
                {isClusterBoard
                  ? `${clusterBoardMeta.clusterName ? `${clusterBoardMeta.clusterName} members` : 'Cluster members'} ranked by Tasks, LeetCode & XP.`
                  : `Unified rankings across ${mockDrivesList.length || 0} visible drive${mockDrivesList.length === 1 ? '' : 's'} — click any student for details.`}
              </p>
            </div>
          </div>

          {/* Two Separate Leaderboards Switcher */}
          <div className="inline-flex p-0.5 rounded-xl bg-black/20 border border-white/20 backdrop-blur-sm shrink-0">
            <button
              type="button"
              onClick={() => navigate('/student/leaderboard')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                !isClusterBoard
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Trophy size={13} />
              <span>Mock Drive</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/student/cluster-leaderboard')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                isClusterBoard
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Layers size={13} />
              <span>Cluster Board</span>
            </button>
          </div>
        </div>

        {/* Cluster Filter Strip (Cluster Leaderboard only) */}
        {isClusterBoard && (
          <div className="relative z-10 flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/15 text-[11px] font-bold">
            {user?.role === 'student' ? (
              clusterBoardMeta.clusterName ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 border border-white/25">
                  <Users size={12} className="text-emerald-200" />
                  <span>{clusterBoardMeta.clusterName} ({activeEntries.length} members)</span>
                </div>
              ) : null
            ) : (
              clusterBoardMeta.clusters.map(c => (
                <button
                  key={c._id}
                  type="button"
                  onClick={() => setSelectedClusterId(c._id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer border ${
                    (selectedClusterId || clusterBoardMeta.clusterId) === c._id
                      ? 'bg-white text-teal-700 border-white shadow-sm'
                      : 'bg-white/15 text-white border-white/25 hover:bg-white/25'
                  }`}
                >
                  {c.name}
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {loading ? (
        <Loader />
      ) : isClusterBoard && clusterBoardMeta.isUnassignedStudent ? (
        <div className="bg-white dark:bg-slate-800 rounded-3xl p-12 text-center border border-slate-200 dark:border-slate-700 shadow-lg space-y-4">
          <div className="w-16 h-16 bg-emerald-500/10 text-emerald-500 rounded-2xl flex items-center justify-center mx-auto">
            <Layers size={30} />
          </div>
          <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
            Join a Cluster to View Your Cluster Leaderboard
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto font-medium">
            The Cluster Leaderboard shows rankings exclusively among students in your assigned cluster based on Tasks, LeetCode, and XP.
          </p>
        </div>
      ) : isBoardInactive ? (
        <div className="bg-white dark:bg-slate-800 rounded-3xl p-12 text-center border border-slate-200 dark:border-slate-700 shadow-lg space-y-4">
          <div className="w-16 h-16 bg-amber-500/10 text-amber-500 rounded-2xl flex items-center justify-center mx-auto text-3xl">
            {isClusterBoard ? '👥' : '🏆'}
          </div>
          <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">
            {isClusterBoard ? 'Cluster Leaderboard Currently Inactive' : 'Mock Drive Leaderboard Currently Inactive'}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto font-medium">
            {isClusterBoard
              ? 'No Tasks, LeetCode, or XP scores have been recorded for this cluster yet.'
              : 'No visible Mock Drive marks have been recorded for this batch yet. Participate in Mock Drives to activate rankings!'}
          </p>
        </div>
      ) : !isClusterBoard ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-lg border border-slate-100 dark:border-slate-700 overflow-hidden">
          {mockDrivesList.length > 0 && (
            <div className="flex items-center justify-between px-4 py-2 bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-700/70 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-semibold">
                Showing {mockDrivesList.length} Mock Drive{mockDrivesList.length === 1 ? '' : 's'} (Total Max: {formatScore(totalMaxMockMarks)}) — slide horizontally for all drives
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => driveScrollRef.current?.scrollBy({ left: -280, behavior: 'smooth' })}
                  className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                  title="Scroll drives left"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => driveScrollRef.current?.scrollBy({ left: 280, behavior: 'smooth' })}
                  className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                  title="Scroll drives right"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}

          <div ref={driveScrollRef} className="overflow-x-auto w-full scroll-smooth">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-bold text-slate-500 dark:text-slate-400 text-[11px] uppercase tracking-wider">
                  <th className="sticky left-0 z-20 bg-slate-50 dark:bg-slate-900 w-14 min-w-[56px] px-3 py-3 text-center">
                    RANK
                  </th>
                  <th className="sticky left-[56px] z-20 bg-slate-50 dark:bg-slate-900 min-w-[235px] max-w-[260px] px-3 py-3 border-r border-slate-200/80 dark:border-slate-700 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)]">
                    STUDENT
                  </th>
                  {mockDrivesList.length > 0 ? (
                    mockDrivesList.map((drive) => (
                      <th key={drive.driveId} className="min-w-[145px] px-3 py-2.5 text-center whitespace-nowrap">
                        <div className="truncate max-w-[140px] mx-auto text-slate-700 dark:text-slate-200 font-extrabold" title={drive.title}>
                          {drive.title}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 mt-0.5">
                          Max {formatScore(drive.maxMarks)}
                        </div>
                      </th>
                    ))
                  ) : (
                    <th className="min-w-[140px] px-3 py-3 text-center">MOCK DRIVES</th>
                  )}
                  <th className="sticky right-[96px] z-20 bg-slate-50 dark:bg-slate-900 min-w-[104px] w-[104px] px-3 py-3 text-center border-l border-slate-200/80 dark:border-slate-700 shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.06)]">
                    OVER ALL
                  </th>
                  <th className="sticky right-0 z-20 bg-slate-50 dark:bg-slate-900 min-w-[96px] w-[96px] px-3 py-3 text-center">
                    PERCENTAGE
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                {activeEntries.map((student) => {
                  const isCurrentUser = student.studentId === user._id;
                  let rankIcon = null;
                  if (student.rank === 1) rankIcon = <Medal className="text-amber-400 drop-shadow-sm mx-auto" size={22} />;
                  else if (student.rank === 2) rankIcon = <Medal className="text-slate-300 drop-shadow-sm mx-auto" size={22} />;
                  else if (student.rank === 3) rankIcon = <Medal className="text-amber-600 drop-shadow-sm mx-auto" size={22} />;

                  const stickyCellBg = isCurrentUser
                    ? 'bg-indigo-50 dark:bg-indigo-950'
                    : 'bg-white dark:bg-slate-800 group-hover:bg-slate-50 dark:group-hover:bg-slate-700/60';
                  const overallPct = student.mockPercentage ?? (totalMaxMockMarks > 0 ? ((student.overallScore || 0) / totalMaxMockMarks) * 100 : 0);

                  return (
                    <tr
                      key={student.studentId}
                      className={`group transition-colors ${isCurrentUser ? 'bg-indigo-50/70 dark:bg-indigo-950/60' : 'hover:bg-slate-50/80 dark:hover:bg-slate-700/30'}`}
                    >
                      <td className={`sticky left-0 z-10 w-14 min-w-[56px] px-3 py-3 text-center ${stickyCellBg}`}>
                        {rankIcon ? rankIcon : <span className="font-black text-base text-slate-400">{student.rank}</span>}
                      </td>

                      <td
                        onClick={() => handleViewProfile(student.studentId)}
                        className={`sticky left-[56px] z-10 min-w-[235px] max-w-[260px] px-3 py-3 border-r border-slate-100 dark:border-slate-700/80 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)] cursor-pointer ${stickyCellBg}`}
                        title="Click to view student profile"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <div className={`w-9 h-9 rounded-full flex items-center justify-center relative ${
                              student.profileBorder
                                ? `border-2 p-0.5 ${getBorderPreviewClass(student.profileBorder)}`
                                : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900'
                            } ${getEffectRingClass(student.equippedEffect)}`}>
                              <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
                                {(() => {
                                  const rawPhoto = student.equippedAvatar || student.profileImage;
                                  const resolvedPhoto = resolveMediaUrl(rawPhoto, { fallback: '' });
                                  return resolvedPhoto ? (
                                    <img
                                      src={resolvedPhoto}
                                      alt={student.name}
                                      className="w-full h-full object-cover object-top"
                                      onError={(e) => handleMediaImgError(e, rawPhoto, '/logo.png')}
                                    />
                                  ) : (
                                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{student.name.charAt(0)}</span>
                                  );
                                })()}
                              </div>
                            </div>
                            {student.equippedPet && (
                              <div className="absolute -bottom-1 -right-1 bg-white dark:bg-slate-800 shadow border border-slate-200 dark:border-slate-700 rounded-full w-4 h-4 flex items-center justify-center text-[9px]" title={`Pet: ${student.equippedPet}`}>
                                {PET_EMOJIS[student.equippedPet] || '🐾'}
                              </div>
                            )}
                          </div>

                          <div className="min-w-0">
                            <h3 className={`text-sm font-bold truncate flex items-center gap-1.5 flex-wrap ${
                              student.currentNamecolor
                                ? getNamecolorClass(student.currentNamecolor)
                                : (isCurrentUser ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-800 dark:text-slate-100')
                            }`}>
                              <span className="truncate">{student.name}</span>
                              {student.league && (
                                <span className="inline-flex items-center gap-1 shrink-0" title={`${student.league} League • Lvl ${student.level || 1}`}>
                                  <LeagueSvgIcon league={student.league} size={18} animated={false} />
                                </span>
                              )}
                              {student.clusterName && (
                                <ClusterBadge name={student.clusterName} color={student.clusterColor || 'indigo'} size="xs" />
                              )}
                              {isCurrentUser && <span className="text-[10px] bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 px-1 rounded font-medium shrink-0">(You)</span>}
                            </h3>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              {student.currentTitle && (
                                <span className={`inline-flex items-center px-1.5 py-0.2 rounded-full border text-[9px] uppercase tracking-wider font-extrabold ${getTitleEffectClass(student.currentTitle)}`}>
                                  🏆 {student.currentTitle}
                                </span>
                              )}
                              {student.badges && student.badges.length > 0 && (
                                <span className="inline-flex items-center gap-0.5">
                                  {student.badges.slice(0, 3).map((b, i) => (
                                    <span key={i} className="text-[11px]" title={b.name}>{b.icon}</span>
                                  ))}
                                  {student.badges.length > 3 && (
                                    <span className="text-[10px] text-slate-400 font-bold">+{student.badges.length - 3}</span>
                                  )}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {mockDrivesList.length > 0 ? (
                        mockDrivesList.map((drive) => {
                          const dScore = student.driveScores?.[drive.driveId];
                          return (
                            <td key={drive.driveId} className="min-w-[145px] px-3 py-3 text-center whitespace-nowrap">
                              {dScore ? (
                                <div>
                                  <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
                                    {formatScore(dScore.totalMarks)}
                                  </span>
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500 ml-1">
                                    /{formatScore(drive.maxMarks)}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-xs font-semibold text-slate-300 dark:text-slate-600">—</span>
                              )}
                            </td>
                          );
                        })
                      ) : (
                        <td className="px-3 py-3 text-center font-semibold text-slate-600 dark:text-slate-300 text-sm">
                          {formatScore(student.totalMockDriveScore || 0)}
                        </td>
                      )}

                      <td className={`sticky right-[96px] z-10 min-w-[104px] w-[104px] px-3 py-3 text-center border-l border-slate-100 dark:border-slate-700/80 shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.06)] ${stickyCellBg}`}>
                        <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg font-black text-xs bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                          {Number(student.overallScore || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                        </span>
                      </td>

                      <td className={`sticky right-0 z-10 min-w-[96px] w-[96px] px-3 py-3 text-center ${stickyCellBg}`}>
                        <span className={`inline-flex items-center justify-center px-2.5 py-1 rounded-lg font-extrabold text-xs ${
                          overallPct >= 75
                            ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                            : overallPct >= 50
                              ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                              : 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300'
                        }`}>
                          {formatScore(overallPct)}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-lg border border-slate-100 dark:border-slate-700 overflow-hidden">
          <div className="overflow-x-auto w-full">
            <div className="min-w-[880px]">
              <div className="grid grid-cols-12 gap-4 p-4 border-b border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 font-bold text-slate-500 dark:text-slate-400 text-xs uppercase tracking-wider">
                <div className="col-span-1 text-center">RANK</div>
                <div className="col-span-4">STUDENT</div>
                <div className="col-span-1 text-center">TASKS</div>
                <div className="col-span-2 text-center">LEETCODE</div>
                <div className="col-span-1 text-center">XP</div>
                <div className="col-span-2 text-center">OVER ALL</div>
                <div className="col-span-1 text-center">ACTION</div>
              </div>
              
              <div className="divide-y divide-slate-100 dark:divide-slate-700/50">
                {activeEntries.map((student) => {
                  const isCurrentUser = student.studentId === user._id;
                  let rankIcon = null;
                  if (student.rank === 1) rankIcon = <Medal className="text-amber-400 drop-shadow-md" size={24} />;
                  else if (student.rank === 2) rankIcon = <Medal className="text-slate-300 drop-shadow-md" size={24} />;
                  else if (student.rank === 3) rankIcon = <Medal className="text-amber-600 drop-shadow-md" size={24} />;
     
                  return (
                    <div key={student.studentId} className={`grid grid-cols-12 gap-4 p-4 items-center transition-colors ${isCurrentUser ? 'bg-indigo-50/50 dark:bg-indigo-900/20' : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/50'}`}>
                      <div className="col-span-1 flex justify-center items-center">
                        {rankIcon ? rankIcon : <span className="font-black text-lg text-slate-400">{student.rank}</span>}
                      </div>
                      
                      <div className={`${isClusterBoard ? 'col-span-4' : 'col-span-6'} flex items-center gap-3 min-w-0`}>
                        {/* Avatar block with border & effect & pet */}
                        <div className="relative shrink-0">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center relative ${
                            student.profileBorder
                              ? `border-2 p-0.5 ${getBorderPreviewClass(student.profileBorder)}` 
                              : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900'
                          } ${getEffectRingClass(student.equippedEffect)}`}>
                            <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
                              {(() => {
                                const rawPhoto = student.equippedAvatar || student.profileImage;
                                const resolvedPhoto = resolveMediaUrl(rawPhoto, { fallback: '' });
                                return resolvedPhoto ? (
                                  <img
                                    src={resolvedPhoto}
                                    alt={student.name}
                                    className="w-full h-full object-cover object-top"
                                    onError={(e) => handleMediaImgError(e, rawPhoto, '/logo.png')}
                                  />
                                ) : (
                                  <span className="text-sm font-bold text-slate-600 dark:text-slate-300">{student.name.charAt(0)}</span>
                                );
                              })()}
                            </div>
                          </div>
                          {student.equippedPet && (
                            <div className="absolute -bottom-1 -right-1 bg-white dark:bg-slate-800 shadow border border-slate-200 dark:border-slate-750 rounded-full w-5 h-5 flex items-center justify-center text-[10px]" title={`Pet: ${student.equippedPet}`}>
                              {PET_EMOJIS[student.equippedPet] || '🐾'}
                            </div>
                          )}
                        </div>

                        <div className="min-w-0">
                          <h3 className={`font-bold truncate flex items-center gap-1.5 flex-wrap ${
                            student.currentNamecolor 
                              ? getNamecolorClass(student.currentNamecolor) 
                              : (isCurrentUser ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-800 dark:text-slate-100')
                          }`} title={student.name}>
                            <span className="truncate">{student.name}</span>
                            {student.league && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 text-[10px] font-black text-slate-600 dark:text-slate-300 shrink-0"
                                title={`${student.league} League • Level ${student.level || 1}`}
                              >
                                <LeagueSvgIcon league={student.league} size={18} animated={student.rank <= 3} />
                                <span>{student.league}</span>
                              </span>
                            )}
                            {student.clusterName && (
                              <ClusterBadge name={student.clusterName} color={student.clusterColor || 'indigo'} size="xs" />
                            )}
                            {isCurrentUser && <span className="text-[10px] bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 px-1 py-0.2 rounded font-medium shrink-0">(You)</span>}
                          </h3>
                          <div className="flex flex-col gap-0.5 mt-0.5">
                            {student.currentTitle && (
                              <div className={`inline-flex items-center w-fit px-2 py-0.5 rounded-full border text-[9px] uppercase tracking-wider font-extrabold ${getTitleEffectClass(student.currentTitle)}`}>
                                🏆 {student.currentTitle}
                              </div>
                            )}
                            <div className="flex items-center gap-2">
                              {isClusterBoard && (
                                <div className="flex items-center gap-1 text-[11px] font-medium text-orange-500">
                                  <Flame size={10} fill="currentColor" />
                                  <span>{student.leetcodeStreak}d Streak</span>
                                </div>
                              )}
                              {student.badges && student.badges.length > 0 && (
                                <div className="flex items-center gap-0.5">
                                  {student.badges.slice(0, 3).map((b, i) => (
                                    <span key={i} className="text-xs" title={b.name}>{b.icon}</span>
                                  ))}
                                  {student.badges.length > 3 && (
                                    <span className="text-[10px] text-slate-400 font-bold">+{student.badges.length - 3}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                      
                      {isClusterBoard ? (
                        <>
                          <div className="col-span-1 text-center font-semibold text-slate-600 dark:text-slate-300 text-sm">
                            <span className="inline-flex items-center gap-1">
                              <CheckSquare size={12} className="text-emerald-500" />
                              {formatScore(student.totalTaskScore)}
                            </span>
                          </div>
                          <div className="col-span-2 text-center font-semibold text-slate-600 dark:text-slate-300 text-sm">
                            <div>{formatScore(student.leetcodeScore)}</div>
                            <div className="text-[10px] font-bold text-orange-500">
                              {student.leetcodeCount || 0} solved · {student.leetcodeStreak || 0}d
                            </div>
                          </div>
                          <div className="col-span-1 text-center font-semibold text-violet-600 dark:text-violet-300 text-sm">
                            <span className="inline-flex items-center gap-0.5">
                              <Zap size={12} className="text-violet-500" />
                              {Number(student.xpScore || 0).toLocaleString()}
                            </span>
                          </div>
                        </>
                      ) : (
                        <div className="col-span-2 text-center font-semibold text-slate-600 dark:text-slate-300 text-sm">
                          {formatScore(student.totalMockDriveScore || 0)}
                        </div>
                      )}
                      
                      <div className="col-span-2 flex justify-center items-center">
                        <div className={`inline-flex items-center justify-center px-3 py-1 rounded-lg font-black text-sm ${
                          isClusterBoard
                            ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                            : 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300'
                        }`}>
                          {Number(student.overallScore || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                        </div>
                      </div>

                      <div className="col-span-1 flex justify-center items-center">
                        <button
                          onClick={() => handleViewProfile(student.studentId)}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 dark:hover:bg-indigo-600 dark:hover:text-white dark:hover:border-indigo-600 transition-all duration-200 transform hover:scale-105 active:scale-95 cursor-pointer shadow-sm"
                          title="View detailed student profile"
                        >
                          <Eye size={12} />
                          <span className="hidden sm:inline">View</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Detailed Public Student Profile Preview Modal */}
      {profileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 shadow-2xl max-w-md w-full overflow-hidden transform transition-all duration-300 scale-100 flex flex-col max-h-[90vh]">
            
            {/* Modal Header & Avatar Block (Static) */}
            <div className="relative shrink-0 bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800">
              {/* Cover Banner */}
              <div className="h-24 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 relative">
                <button
                  onClick={() => setProfileModalOpen(false)}
                  className="absolute top-4 right-4 bg-black/25 hover:bg-black/40 text-white w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer font-bold text-sm z-10"
                >
                  ✕
                </button>
              </div>

              {/* Avatar Overlay (centered and overlapping the banner boundary) */}
              <div className="flex flex-col items-center -mt-12 pb-4 px-6 relative z-10">
                <div className="relative">
                  <div className={`w-24 h-24 rounded-full flex items-center justify-center relative shadow-xl ${
                    profileData?.profileBorder
                      ? `border-4 p-0.5 bg-white dark:bg-slate-800 ${getBorderPreviewClass(profileData.profileBorder)}` 
                      : 'border-4 border-white dark:border-slate-800 bg-slate-100 dark:bg-slate-900'
                  } ${getEffectRingClass(profileData?.equippedEffect)}`}>
                    <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center bg-white dark:bg-slate-800">
                      {(() => {
                        const rawPhoto = profileData?.equippedAvatar || profileData?.profileImage;
                        const resolvedPhoto = resolveMediaUrl(rawPhoto, { fallback: '' });
                        return resolvedPhoto ? (
                          <img
                            src={resolvedPhoto}
                            alt={profileData.name}
                            className="w-full h-full object-cover object-top"
                            onError={(e) => handleMediaImgError(e, rawPhoto, '/logo.png')}
                          />
                        ) : (
                          <span className="text-3xl font-bold text-slate-400">{profileData?.name?.charAt(0)}</span>
                        );
                      })()}
                    </div>
                  </div>
                  {profileData?.equippedPet && (
                    <div className="absolute -bottom-1 -right-1 bg-white dark:bg-slate-750 shadow-lg border border-slate-200 dark:border-slate-700 rounded-full w-7 h-7 flex items-center justify-center text-sm animate-bounce" title={`Pet: ${profileData.equippedPet}`}>
                      {PET_EMOJIS[profileData.equippedPet] || '🐾'}
                    </div>
                  )}
                </div>

                <h2 className={`text-xl font-black mt-2.5 text-center leading-tight ${profileData?.currentNamecolor ? getNamecolorClass(profileData.currentNamecolor) : 'text-slate-800 dark:text-white'}`}>
                  {profileData?.name}
                </h2>
                {selectedLeaderboardStudent?.clusterName && (
                  <div className="mt-1">
                    <ClusterBadge
                      name={selectedLeaderboardStudent.clusterName}
                      color={selectedLeaderboardStudent.clusterColor || 'indigo'}
                      size="xs"
                    />
                  </div>
                )}
                
                {profileData?.currentTitle && (
                  <span className="mt-1.5 inline-flex items-center text-[10px] uppercase tracking-wider font-extrabold px-3 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 border border-indigo-500/20 shadow-sm animate-pulse">
                    🏆 {profileData.currentTitle}
                  </span>
                )}
              </div>
            </div>

            {/* Scrolling Stats and Achievements Content */}
            <div className="px-6 py-5 overflow-y-auto flex-1 scrollbar-thin space-y-5">
              {profileLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3">
                  <div className="w-8 h-8 border-3 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                  <p className="text-slate-400 text-xs font-semibold">Loading student profile details...</p>
                </div>
              ) : profileData ? (
                <div className="space-y-5">
                  
                  {/* Stats Grid */}
                  <div>
                    <h4 className="text-[11px] font-extrabold uppercase text-slate-400 dark:text-slate-500 tracking-wider mb-2">Student Showcase</h4>
                    <div className="grid grid-cols-2 gap-3">
                      
                      {/* Level */}
                      <div className="p-3 bg-slate-50/60 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/80 rounded-2xl flex items-center gap-3 hover:scale-[1.02] transition-transform">
                        <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
                          <LeagueSvgIcon league={profileData.league || 'Bronze'} size={30} animated />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase leading-none">Level {profileData.level}</p>
                          <p className="text-xs font-black text-slate-700 dark:text-slate-200 mt-1">{profileData.league} League</p>
                        </div>
                      </div>

                      {/* Coins */}
                      <div className="p-3 bg-slate-50/60 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/80 rounded-2xl flex items-center gap-3 hover:scale-[1.02] transition-transform">
                        <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                          <GoldCoinIcon size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase leading-none">Coins Balance</p>
                          <p className="text-xs font-black text-slate-700 dark:text-slate-200 mt-1">{profileData.coins} Coins</p>
                        </div>
                      </div>

                      {/* Leetcode Streak */}
                      <div className="p-3 bg-slate-50/60 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/80 rounded-2xl flex items-center gap-3 hover:scale-[1.02] transition-transform">
                        <div className="w-9 h-9 rounded-xl bg-orange-500/10 text-orange-500 flex items-center justify-center text-lg font-black shrink-0">
                          🔥
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase leading-none">Leetcode Streak</p>
                          <p className="text-xs font-black text-slate-700 dark:text-slate-200 mt-1">{profileData.codingStreak} Days</p>
                        </div>
                      </div>

                      {/* Problems Solved */}
                      <div className="p-3 bg-slate-50/60 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/80 rounded-2xl flex items-center gap-3 hover:scale-[1.02] transition-transform">
                        <div className="w-9 h-9 rounded-xl bg-cyan-500/10 text-cyan-500 flex items-center justify-center text-lg font-black shrink-0">
                          💻
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase leading-none">Submissions</p>
                          <p className="text-xs font-black text-slate-700 dark:text-slate-200 mt-1">{profileData.totalProblemsSolved} Solved</p>
                        </div>
                      </div>

                      {/* Unlocked Items */}
                      <div className="p-3 bg-slate-50/60 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/80 rounded-2xl flex items-center gap-3 col-span-2 hover:scale-[1.01] transition-transform">
                        <div className="w-9 h-9 rounded-xl bg-pink-500/10 text-pink-500 flex items-center justify-center text-lg font-black shrink-0">
                          🛍️
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase leading-none">Purchased Cosmetics</p>
                          <p className="text-xs font-black text-slate-700 dark:text-slate-200 mt-1">{profileData.totalUnlockedItems} Shop Items Unlocked</p>
                        </div>
                      </div>

                    </div>
                  </div>

                  {/* Badges and Achievements */}
                  <div>
                    <h4 className="text-[11px] font-extrabold uppercase text-slate-400 dark:text-slate-500 tracking-wider mb-2">Earned Badges ({profileData.badges.length})</h4>
                    {profileData.badges.length === 0 ? (
                      <div className="p-4 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-400">
                        No achievements unlocked yet.
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-2 max-h-[140px] overflow-y-auto pr-1 scrollbar-thin">
                        {profileData.badges.map((badge, idx) => (
                          <div key={idx} className="p-2 bg-slate-50/60 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800 rounded-xl flex flex-col items-center text-center shadow-sm hover:scale-105 hover:bg-slate-100/50 dark:hover:bg-slate-900/60 transition-all duration-200 cursor-default">
                            <span className="text-xl">{badge.icon || '🏅'}</span>
                            <span className="text-[9px] font-extrabold text-slate-600 dark:text-slate-300 mt-1 truncate w-full" title={badge.name}>
                              {badge.name}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                </div>
              ) : (
                <div className="py-8 text-center space-y-3">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {profileError || 'Could not load profile. Please try again.'}
                  </p>
                  {selectedStudentId && (
                    <button
                      type="button"
                      onClick={() => handleViewProfile(selectedStudentId)}
                      className="px-4 py-1.5 text-xs font-bold rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 hover:bg-indigo-100 cursor-pointer"
                    >
                      Retry Loading Profile
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 flex justify-end shrink-0">
              <button
                onClick={() => setProfileModalOpen(false)}
                className="px-5 py-2.5 text-xs font-bold bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white rounded-xl shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/35 transition-all hover:scale-[1.03] cursor-pointer"
              >
                Close Profile
              </button>
            </div>
            
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentLeaderboard;
