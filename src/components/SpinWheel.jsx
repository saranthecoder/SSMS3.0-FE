import { useState } from 'react';
import axios from 'axios';
import { RotateCw, Ticket, Sparkles, Clock, X } from 'lucide-react';
import GoldCoinIcon from './GoldCoinIcon';
import { ChestSvgIcon, SpinWheelEmblemSvg } from './gamification/GamificationSvgIcons';

const DEFAULT_SEGMENTS = [
  { label: '500 Coins',      title: '500',    sub: 'COINS',   color: '#3B82F6', mid: '#2563EB', dark: '#1E3A8A', glow: '#93C5FD' },
  { label: '1,500 Coins',    title: '1,500',  sub: 'COINS',   color: '#A855F7', mid: '#7E22CE', dark: '#3B0764', glow: '#E9D5FF' },
  { label: '3,000 Coins',    title: '3,000',  sub: 'COINS',   color: '#F59E0B', mid: '#D97706', dark: '#78350F', glow: '#FEF08A' },
  { label: '10,000 Coins',   title: '10,000', sub: 'JACKPOT', color: '#EF4444', mid: '#DC2626', dark: '#7F1D1D', glow: '#FECACA', jackpot: true },
  { label: '500 XP',         title: '500',    sub: 'XP',      color: '#10B981', mid: '#059669', dark: '#064E3B', glow: '#A7F3D0' },
  { label: '1,500 XP',       title: '1,500',  sub: 'XP',      color: '#06B6D4', mid: '#0891B2', dark: '#164E63', glow: '#A5F3FC' },
  { label: '2 Spin Tickets', title: '2×',     sub: 'TICKETS', color: '#EC4899', mid: '#DB2777', dark: '#831843', glow: '#FBCFE8' },
  { label: 'Gold Box',       title: 'GOLD',   sub: 'BOX',     color: '#6366F1', mid: '#4F46E5', dark: '#1E1B4B', glow: '#C7D2FE' }
];

const parseSegmentLines = (label, fallback) => {
  if (!label) return { title: fallback.title, sub: fallback.sub };
  const trimmed = String(label).trim();
  const match = trimmed.match(/^([0-9,]+×?)\s+(.+)$/i);
  if (match) {
    return { title: match[1], sub: match[2].toUpperCase() };
  }
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    return { title: parts[0].toUpperCase(), sub: parts.slice(1).join(' ').toUpperCase() };
  }
  return { title: trimmed.toUpperCase(), sub: '' };
};

const BULB_COUNT = 24;

const SpinWheel = ({
  isOpen,
  onClose,
  canSpin,
  spinTickets = 0,
  spinTicketPrice = 1500,
  freeSpinsLeft = 0,
  dailySpinLimit = 3,
  segments = null,
  onSpun,
  onBuyTicket
}) => {
  const [spinning, setSpinning] = useState(false);
  const [buyingTicket, setBuyingTicket] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Prefer fresh server segments ONLY if they match the boosted reward format (avoids stale cached old labels)
  const useServerSegments =
    Array.isArray(segments) &&
    segments.length === DEFAULT_SEGMENTS.length &&
    segments.some((s) => /10,000|Gold Box|2 Spin/i.test(String(s?.label || '')));

  const wheelSegments = useServerSegments
    ? segments.map((s, idx) => {
        const base = DEFAULT_SEGMENTS[idx];
        const lines = parseSegmentLines(s.label, base);
        return {
          ...base,
          label: s.label || base.label,
          title: lines.title,
          sub: base.jackpot ? 'JACKPOT' : lines.sub,
          color: s.color || base.color
        };
      })
    : DEFAULT_SEGMENTS;

  const handleSpin = async () => {
    if (spinning || !canSpin) return;
    try {
      setSpinning(true);
      setResult(null);
      setErrorMsg('');

      const { data } = await axios.post('/gamification/daily-spin');
      const segAngle = 360 / wheelSegments.length;
      const desiredMod = (360 - (data.segmentIndex * segAngle + segAngle / 2) + 360) % 360;
      const currentMod = ((rotation % 360) + 360) % 360;
      const delta = (desiredMod - currentMod + 360) % 360;
      const newRotation = rotation + 6 * 360 + delta;
      setRotation(newRotation);

      setTimeout(() => {
        setSpinning(false);
        setResult(data);
        if (typeof data?.totalCoins === 'number') {
          window.dispatchEvent(new CustomEvent('ssms:coins-updated', {
            detail: { newCoins: Number(data.totalCoins) }
          }));
        }
        if ((data?.coinsWon || 0) >= 10000 || data?.chestWon === 'Gold') {
          window.dispatchEvent(new CustomEvent('ssms:double-coins-fx', {
            detail: {
              dedupeKey: `spin_${data.segmentIndex}_${data.totalCoins}_${data.freeSpinsLeft}`,
              theme: data?.coinsWon >= 10000 ? 'purple-gold' : 'gold',
              badgeLabel: data?.coinsWon >= 10000 ? 'Spin Wheel • JACKPOT!' : 'Spin Wheel • Gold Box!',
              heading: data?.coinsWon >= 10000 ? 'JACKPOT WIN!' : 'GOLDEN PRIZE!',
              coinsAwarded: Number(data?.coinsWon || 0),
              multiplier: data?.coinsWon >= 10000 ? 3 : 2,
              newCoins: data?.totalCoins,
              headlineText: data?.coinsWon >= 10000
                ? `+${Number(data.coinsWon).toLocaleString()} Coins Jackpot Credited!`
                : `You won a ${data.chestWon} Mystery Box!`,
              subtext: 'Your SR Lucky Spin Wheel prize has been added to your account!'
            }
          }));
        }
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

  const segAngle = 360 / wheelSegments.length;
  const viewSize = 440;
  const center = viewSize / 2; // 220
  const outerR = 204;
  const innerR = 178;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[560px] my-auto bg-gradient-to-b from-slate-900 via-indigo-950/95 to-slate-950 rounded-[2rem] border border-amber-400/40 shadow-[0_30px_90px_-15px_rgba(0,0,0,0.9),0_0_60px_-18px_rgba(245,158,11,0.45)] p-5 sm:p-7 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Ambient spotlight glow behind wheel */}
        <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 w-96 h-96 rounded-full bg-amber-400/15 blur-3xl" />
        <div className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-purple-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 w-64 h-64 rounded-full bg-cyan-500/15 blur-3xl" />

        {/* Header */}
        <div className="relative z-10 flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2 tracking-tight">
              <RotateCw className={`text-amber-400 shrink-0 ${spinning ? 'animate-spin' : ''}`} size={24} />
              <span>SR Lucky Spin Wheel</span>
            </h2>
            <p className="text-xs font-semibold text-amber-200/85 mt-0.5">
              {dailySpinLimit} free spins daily • Win up to <span className="text-yellow-300 font-black">10,000 Coins</span> or a <span className="text-yellow-300 font-black">Gold Box</span>!
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex flex-col items-end gap-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-black uppercase tracking-wide">
                <Sparkles size={11} /> {freeSpinsLeft}/{dailySpinLimit} Free
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-pink-500/20 border border-pink-400/40 text-pink-300 text-[10px] font-bold">
                <Ticket size={11} /> {spinTickets} Ticket{spinTickets === 1 ? '' : 's'}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close spin wheel"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Big 3D Wheel Stage */}
        <div className="relative z-10 mx-auto w-full max-w-[430px] aspect-square flex items-center justify-center my-1">
          {/* Pedestal glow beneath wheel */}
          <div
            className="pointer-events-none absolute -bottom-3 w-[72%] h-10 rounded-full blur-2xl opacity-80"
            style={{ background: 'radial-gradient(ellipse, rgba(251,191,36,0.55) 0%, rgba(124,58,237,0.25) 55%, transparent 100%)' }}
          />

          {/* Sculpted 3D Pointer Arrow (top center) */}
          <div className={`absolute -top-2.5 left-1/2 -translate-x-1/2 z-30 ${spinning ? 'animate-bounce' : ''}`}>
            <svg width="46" height="46" viewBox="0 0 46 46" style={{ filter: 'drop-shadow(0 8px 12px rgba(0,0,0,0.75))' }}>
              <defs>
                <linearGradient id="sw3-ptr-a" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FEF9C3" />
                  <stop offset="45%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#92400E" />
                </linearGradient>
                <linearGradient id="sw3-ptr-b" x1="100%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#FDE047" />
                  <stop offset="100%" stopColor="#78350F" />
                </linearGradient>
              </defs>
              <path d="M23 41 L7 8 H39 Z" fill="url(#sw3-ptr-a)" stroke="#FFFBEB" strokeWidth="2.4" strokeLinejoin="round" />
              <path d="M23 39 L23 9 H37 Z" fill="url(#sw3-ptr-b)" opacity="0.55" />
              <circle cx="23" cy="14" r="5" fill="#FEF08A" stroke="#78350F" strokeWidth="1.8" />
              <circle cx="21.5" cy="12.5" r="1.6" fill="#FFFFFF" />
            </svg>
          </div>

          {/* 3D Extruded Outer Shadow & Bezel */}
          <div
            className="absolute inset-[2%] rounded-full"
            style={{
              boxShadow: '0 22px 45px rgba(0,0,0,0.75), 0 8px 0 #451A03, 0 0 38px rgba(245,158,11,0.35)'
            }}
          />

          {/* Main SVG Wheel */}
          <svg
            viewBox={`0 0 ${viewSize} ${viewSize}`}
            className="w-full h-full relative z-10 overflow-visible"
          >
            <defs>
              <linearGradient id="sw3-bezel" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FEF9C3" />
                <stop offset="22%" stopColor="#F59E0B" />
                <stop offset="48%" stopColor="#78350F" />
                <stop offset="72%" stopColor="#FBBF24" />
                <stop offset="100%" stopColor="#B45309" />
              </linearGradient>
              <linearGradient id="sw3-bezel-inner" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#451A03" />
                <stop offset="50%" stopColor="#B45309" />
                <stop offset="100%" stopColor="#FEF08A" />
              </linearGradient>
              <radialGradient id="sw3-bulb-hot" cx="35%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="45%" stopColor="#FEF08A" />
                <stop offset="100%" stopColor="#F59E0B" />
              </radialGradient>
              <radialGradient id="sw3-glass" cx="34%" cy="22%" r="68%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
                <stop offset="42%" stopColor="#FFFFFF" stopOpacity="0.04" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0.28" />
              </radialGradient>
              <radialGradient id="sw3-hub" cx="35%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#FFFBEB" />
                <stop offset="35%" stopColor="#FBBF24" />
                <stop offset="75%" stopColor="#B45309" />
                <stop offset="100%" stopColor="#451A03" />
              </radialGradient>
              {wheelSegments.map((seg, i) => (
                <radialGradient key={`g3-${i}`} id={`sw3-seg-${i}`} cx="50%" cy="50%" r="68%">
                  <stop offset="0%" stopColor={seg.glow} />
                  <stop offset="36%" stopColor={seg.color} />
                  <stop offset="76%" stopColor={seg.mid} />
                  <stop offset="100%" stopColor={seg.dark} />
                </radialGradient>
              ))}
            </defs>

            {/* Static 3D Beveled Metallic Gold Outer Ring */}
            <circle cx={center} cy={center} r={outerR + 8} fill="#451A03" />
            <circle cx={center} cy={center} r={outerR + 4} fill="url(#sw3-bezel)" stroke="#FFFBEB" strokeWidth="2.2" />
            <circle cx={center} cy={center} r={innerR + 6} fill="url(#sw3-bezel-inner)" />
            <circle cx={center} cy={center} r={innerR + 1} fill="#0F172A" />

            {/* Rotating Prize Disc */}
            <g
              style={{
                transformOrigin: `${center}px ${center}px`,
                transform: `rotate(${rotation}deg)`,
                transitionProperty: 'transform',
                transitionDuration: spinning ? '4s' : '0s',
                transitionTimingFunction: 'cubic-bezier(0.14, 0.74, 0.1, 1)'
              }}
            >
              {wheelSegments.map((seg, i) => {
                const startAngle = (i * segAngle - 90) * (Math.PI / 180);
                const endAngle = ((i + 1) * segAngle - 90) * (Math.PI / 180);
                const x1 = center + innerR * Math.cos(startAngle);
                const y1 = center + innerR * Math.sin(startAngle);
                const x2 = center + innerR * Math.cos(endAngle);
                const y2 = center + innerR * Math.sin(endAngle);
                const largeArc = segAngle > 180 ? 1 : 0;

                // Keep text crisp & legible horizontally oriented outward along each slice bisector
                const midDeg = i * segAngle + segAngle / 2;
                const midRad = (midDeg - 90) * (Math.PI / 180);
                const rTitle = innerR * 0.67;
                const tx = center + rTitle * Math.cos(midRad);
                const ty = center + rTitle * Math.sin(midRad);

                // Flip text 180° on bottom half so no label is ever hard to read upside down
                const normMid = ((midDeg % 360) + 360) % 360;
                const textRot = normMid > 90 && normMid < 270 ? midDeg + 180 : midDeg;

                // Metallic peg pin at wedge border
                const px = center + (innerR - 4) * Math.cos(startAngle);
                const py = center + (innerR - 4) * Math.sin(startAngle);

                return (
                  <g key={i}>
                    <path
                      d={`M${center},${center} L${x1},${y1} A${innerR},${innerR} 0 ${largeArc},1 ${x2},${y2} Z`}
                      fill={`url(#sw3-seg-${i})`}
                      stroke={seg.jackpot ? '#FEF08A' : 'rgba(255,255,255,0.5)'}
                      strokeWidth={seg.jackpot ? '2.6' : '1.8'}
                    />
                    {/* Crisp 2-line prize label */}
                    <g transform={`translate(${tx}, ${ty}) rotate(${textRot})`}>
                      <text
                        x="0"
                        y="-6"
                        fill={seg.jackpot ? '#FEF08A' : '#FFFFFF'}
                        fontSize={seg.jackpot ? '21' : '20'}
                        fontWeight="900"
                        textAnchor="middle"
                        dominantBaseline="central"
                        style={{ paintOrder: 'stroke', stroke: 'rgba(15,23,42,0.72)', strokeWidth: 4.2, letterSpacing: '-0.02em' }}
                      >
                        {seg.title}
                      </text>
                      <text
                        x="0"
                        y="13"
                        fill="#FFFBEB"
                        fontSize="10.5"
                        fontWeight="900"
                        textAnchor="middle"
                        dominantBaseline="central"
                        style={{ paintOrder: 'stroke', stroke: 'rgba(15,23,42,0.68)', strokeWidth: 3, letterSpacing: '0.09em' }}
                      >
                        {seg.sub}
                      </text>
                    </g>
                    {/* 3D Metallic Divider Peg */}
                    <circle cx={px} cy={py} r="4.5" fill="#FEF08A" stroke="#78350F" strokeWidth="1.5" />
                    <circle cx={px - 1.2} cy={py - 1.2} r="1.4" fill="#FFFFFF" />
                  </g>
                );
              })}

              {/* 3D Glass Dome Sheen */}
              <circle cx={center} cy={center} r={innerR} fill="url(#sw3-glass)" pointerEvents="none" />
            </g>

            {/* 24 Glowing Marquee LED Bulbs on Static Gold Bezel */}
            {Array.from({ length: BULB_COUNT }, (_, bi) => {
              const ang = (bi * (360 / BULB_COUNT) - 90) * (Math.PI / 180);
              const bx = center + (outerR - 8) * Math.cos(ang);
              const by = center + (outerR - 8) * Math.sin(ang);
              const even = bi % 2 === 0;
              return (
                <circle
                  key={bi}
                  cx={bx}
                  cy={by}
                  r={even ? 5.2 : 4.2}
                  fill={even ? 'url(#sw3-bulb-hot)' : '#FDE68A'}
                  opacity={spinning ? (even ? 1 : 0.5) : 0.95}
                  className={spinning && even ? 'animate-pulse' : ''}
                  style={{ filter: 'drop-shadow(0 0 6px rgba(254,240,138,0.95))' }}
                />
              );
            })}

            {/* Clickable Raised 3D Center Hub Button */}
            <g
              onClick={handleSpin}
              style={{ cursor: spinning || !canSpin ? 'default' : 'pointer' }}
            >
              <circle cx={center} cy={center + 5} r="42" fill="rgba(0,0,0,0.55)" />
              <circle cx={center} cy={center} r="41" fill="url(#sw3-hub)" stroke="#FFFBEB" strokeWidth="3" />
              <circle cx={center} cy={center} r="31" fill="#0F172A" stroke="#FDE047" strokeWidth="2.2" />
              <text
                x={center}
                y={center + 1}
                fill="#FDE047"
                fontSize="14.5"
                fontWeight="900"
                textAnchor="middle"
                dominantBaseline="central"
                style={{ letterSpacing: '0.1em' }}
              >
                {spinning ? '•••' : 'SPIN'}
              </text>
            </g>
          </svg>
        </div>

        {errorMsg && (
          <div className="relative z-10 mt-3 bg-rose-500/15 border border-rose-500/40 rounded-xl px-4 py-2 text-center text-rose-300 text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        {result && (
          <div className="relative z-10 mt-3 bg-gradient-to-r from-emerald-500/15 via-teal-500/15 to-amber-500/15 border border-emerald-400/40 rounded-2xl p-3.5 text-center">
            <p className="text-emerald-300 font-black text-base inline-flex items-center justify-center gap-1.5">
              <Sparkles size={17} className="text-amber-300" /> You Won: {result.label}!
            </p>
            <div className="flex items-center justify-center flex-wrap gap-3 mt-1">
              {result.coinsWon > 0 && (
                <span className="text-amber-300 font-black inline-flex items-center gap-1">
                  +{Number(result.coinsWon).toLocaleString()} <GoldCoinIcon size={16} />
                </span>
              )}
              {result.xpWon > 0 && (
                <span className="text-violet-300 font-black">+{Number(result.xpWon).toLocaleString()} XP</span>
              )}
              {result.ticketWon > 0 && (
                <span className="text-pink-300 font-black inline-flex items-center gap-1">
                  +{result.ticketWon} Spin Tickets <Ticket size={14} />
                </span>
              )}
              {result.chestWon && (
                <span className="text-indigo-200 font-black inline-flex items-center gap-1.5">
                  +1 {result.chestWon} Box <ChestSvgIcon type={result.chestWon} size={22} animated />
                </span>
              )}
            </div>
          </div>
        )}

        {/* Primary Action Buttons */}
        <div className="relative z-10 flex flex-col gap-2 mt-4">
          <button
            onClick={handleSpin}
            disabled={spinning || !canSpin}
            className="w-full py-4 bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-500 hover:brightness-105 text-slate-950 font-black rounded-2xl shadow-[0_10px_30px_-6px_rgba(245,158,11,0.65)] disabled:opacity-50 disabled:cursor-not-allowed transition-all text-base tracking-wide flex items-center justify-center gap-2 cursor-pointer"
          >
            {spinning ? (
              <><SpinWheelEmblemSvg size={22} animated /> Spinning Wheel...</>
            ) : !canSpin ? (
              <><Clock size={18} /> All {dailySpinLimit} free spins used • Come back tomorrow</>
            ) : (
              <><SpinWheelEmblemSvg size={22} animated={false} /> {freeSpinsLeft > 0 ? `SPIN NOW! (${freeSpinsLeft}/${dailySpinLimit} Free Left)` : 'SPIN WITH TICKET!'}</>
            )}
          </button>

          {!canSpin && (
            <button
              onClick={handleQuickBuyTicket}
              disabled={buyingTicket || spinning}
              className="w-full py-2.5 bg-pink-600/90 hover:bg-pink-500 text-white font-bold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
            >
              <Ticket size={14} />
              {buyingTicket ? 'Buying Spin Ticket...' : `Buy 1 Spin Ticket (${spinTicketPrice.toLocaleString()} Coins)`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default SpinWheel;
