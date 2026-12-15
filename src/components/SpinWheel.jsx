import { useState } from 'react';
import axios from 'axios';
import { RotateCw, Ticket } from 'lucide-react';
import GoldCoinIcon from './GoldCoinIcon';

const SEGMENTS = [
  { label: '150 Coins',   color: '#3B82F6' },
  { label: '350 Coins',   color: '#8B5CF6' },
  { label: '750 Coins',   color: '#F59E0B' },
  { label: '1500 Coins',  color: '#EF4444' },
  { label: '100 XP',      color: '#10B981' },
  { label: '250 XP',      color: '#06B6D4' },
  { label: 'Spin Ticket', color: '#EC4899' },
  { label: 'Mystery Box', color: '#6366F1' }
];

const SpinWheel = ({
  isOpen,
  onClose,
  canSpin,
  spinTickets = 0,
  spinTicketPrice = 1500,
  onSpun,
  onBuyTicket
}) => {
  const [spinning, setSpinning] = useState(false);
  const [buyingTicket, setBuyingTicket] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSpin = async () => {
    if (spinning || !canSpin) return;
    try {
      setSpinning(true);
      setResult(null);
      setErrorMsg('');

      const { data } = await axios.post('/gamification/daily-spin');
      const segAngle = 360 / SEGMENTS.length;
      const desiredMod = (360 - (data.segmentIndex * segAngle + segAngle / 2) + 360) % 360;
      const currentMod = ((rotation % 360) + 360) % 360;
      const delta = (desiredMod - currentMod + 360) % 360;
      const newRotation = rotation + 5 * 360 + delta;
      setRotation(newRotation);

      setTimeout(() => {
        setSpinning(false);
        setResult(data);
        if (onSpun) onSpun(data);
      }, 4000);
    } catch (err) {
      setSpinning(false);
      setErrorMsg(err.response?.data?.message || 'Unable to spin right now. Please try again.');
    }
  };

  const handleQuickBuyTicket = async () => {
    if (buyingTicket || spinning) return;
    try {
      setBuyingTicket(true);
      setErrorMsg('');
      if (onBuyTicket) {
        await onBuyTicket();
      } else {
        await axios.post('/gamification/buy-spin-ticket', { quantity: 1 });
        if (onSpun) onSpun(null);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to buy spin ticket.');
    } finally {
      setBuyingTicket(false);
    }
  };

  if (!isOpen) return null;

  const segAngle = 360 / SEGMENTS.length;
  const radius = 140;
  const center = 160;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/65 backdrop-blur-sm" onClick={onClose}>
      <div
        className="relative w-full max-w-md mx-4 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-3xl border border-slate-700/50 shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
            <RotateCw className="text-amber-400" size={22} /> Daily Spin Wheel
          </h2>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-pink-500/20 border border-pink-400/30 text-pink-300 text-xs font-bold">
            <Ticket size={14} /> {spinTickets} Ticket{spinTickets === 1 ? '' : 's'}
          </span>
        </div>

        {/* Wheel Container */}
        <div className="relative mx-auto" style={{ width: 320, height: 320 }}>
          <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1 z-20">
            <div className="w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[20px] border-t-amber-400 drop-shadow-lg"></div>
          </div>

          <svg
            width="320" height="320" viewBox="0 0 320 320"
            className="transition-transform drop-shadow-2xl"
            style={{
              transform: `rotate(${rotation}deg)`,
              transitionDuration: spinning ? '4s' : '0s',
              transitionTimingFunction: 'cubic-bezier(0.17, 0.67, 0.12, 0.99)'
            }}
          >
            {SEGMENTS.map((seg, i) => {
              const startAngle = (i * segAngle - 90) * (Math.PI / 180);
              const endAngle = ((i + 1) * segAngle - 90) * (Math.PI / 180);
              const x1 = center + radius * Math.cos(startAngle);
              const y1 = center + radius * Math.sin(startAngle);
              const x2 = center + radius * Math.cos(endAngle);
              const y2 = center + radius * Math.sin(endAngle);
              const largeArc = segAngle > 180 ? 1 : 0;

              const labelAngle = ((i * segAngle + segAngle / 2) - 90) * (Math.PI / 180);
              const labelR = radius * 0.64;
              const lx = center + labelR * Math.cos(labelAngle);
              const ly = center + labelR * Math.sin(labelAngle);
              const textRotation = i * segAngle + segAngle / 2;

              return (
                <g key={i}>
                  <path
                    d={`M${center},${center} L${x1},${y1} A${radius},${radius} 0 ${largeArc},1 ${x2},${y2} Z`}
                    fill={seg.color}
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="1.2"
                  />
                  <text
                    x={lx} y={ly}
                    fill="white"
                    fontSize="10"
                    fontWeight="bold"
                    textAnchor="middle"
                    dominantBaseline="central"
                    transform={`rotate(${textRotation}, ${lx}, ${ly})`}
                  >
                    {seg.label}
                  </text>
                </g>
              );
            })}
            <circle cx={center} cy={center} r="26" fill="#0f172a" stroke="#f59e0b" strokeWidth="3" />
            <text x={center} y={center} fill="white" fontSize="16" textAnchor="middle" dominantBaseline="central">🎰</text>
          </svg>
        </div>

        {errorMsg && (
          <div className="mt-4 bg-rose-500/15 border border-rose-500/40 rounded-xl px-4 py-2.5 text-center text-rose-300 text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        {result && (
          <div className="mt-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 text-center">
            <p className="text-emerald-300 font-extrabold text-lg">🎉 {result.label}</p>
            <div className="flex items-center justify-center flex-wrap gap-4 mt-1.5">
              {result.coinsWon > 0 && <span className="text-amber-400 font-bold inline-flex items-center gap-1">+{result.coinsWon} <GoldCoinIcon size={16} /></span>}
              {result.xpWon > 0 && <span className="text-violet-300 font-bold">+{result.xpWon} XP</span>}
              {result.ticketWon > 0 && <span className="text-pink-300 font-bold">+{result.ticketWon} Spin Ticket 🎟️</span>}
              {result.chestWon && <span className="text-indigo-300 font-bold">+1 {result.chestWon} Mystery Box 🎁</span>}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2 mt-4">
          <button
            onClick={handleSpin}
            disabled={spinning || !canSpin}
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-extrabold rounded-2xl shadow-lg shadow-amber-500/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all text-sm tracking-wide"
          >
            {spinning ? '🎰 Spinning...' : !canSpin ? '⏰ Come back tomorrow or buy a ticket' : '🎰 SPIN NOW!'}
          </button>

          {!canSpin && (
            <button
              onClick={handleQuickBuyTicket}
              disabled={buyingTicket || spinning}
              className="w-full py-2.5 bg-pink-600/90 hover:bg-pink-500 text-white font-bold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-50"
            >
              <Ticket size={14} />
              {buyingTicket ? 'Buying Spin Ticket...' : `Buy 1 Spin Ticket (${spinTicketPrice.toLocaleString()} Coins)`}
            </button>
          )}
        </div>

        <button onClick={onClose} className="w-full mt-2 py-2 text-slate-400 hover:text-white text-sm font-medium transition-colors">
          Close
        </button>
      </div>
    </div>
  );
};

export default SpinWheel;
