const SaruAiAvatar = ({ size = 20, className = '', alt = 'SaRu AI' }) => (
  <img
    src="/saru-ai.jpg"
    alt={alt}
    width={size}
    height={size}
    style={{ width: size, height: size }}
    className={`rounded-full object-cover shrink-0 shadow-xs ring-1 ring-amber-400/50 ${className}`}
  />
);

export default SaruAiAvatar;
