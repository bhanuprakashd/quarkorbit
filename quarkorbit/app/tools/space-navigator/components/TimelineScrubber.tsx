'use client';

interface TimelineScrubberProps {
  progress: number;
  playing: boolean;
  speed: number;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onSpeedChange: (speed: number) => void;
}

export default function TimelineScrubber({
  progress, playing, speed, onTogglePlay, onSeek, onSpeedChange,
}: TimelineScrubberProps) {
  const elapsed = Math.floor(progress * 120);
  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;
  const timeStr = `${minutes}:${seconds.toString().padStart(2, '0')}`;

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px',
      background: 'var(--bg-card)', borderTop: '1px solid var(--border-color)',
    }}>
      <button
        onClick={onTogglePlay}
        style={{
          width: '36px', height: '36px', borderRadius: '50%',
          background: playing ? 'rgba(0,212,255,0.2)' : '#00d4ff',
          border: 'none', color: 'white', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '14px',
        }}
      >
        {playing ? '\u23F8' : '\u25B6'}
      </button>

      <input
        type="range"
        min={0}
        max={1}
        step={0.001}
        value={progress}
        onChange={(e) => onSeek(parseFloat(e.target.value))}
        style={{ flex: 1, accentColor: '#00d4ff' }}
      />

      <span style={{ color: '#888', fontSize: '13px', minWidth: '70px' }}>
        {timeStr} / 2:00
      </span>

      <div style={{ display: 'flex', gap: '4px' }}>
        {[1, 2, 5].map((s) => (
          <button
            key={s}
            onClick={() => onSpeedChange(s)}
            style={{
              padding: '4px 8px', borderRadius: '6px', fontSize: '12px',
              border: speed === s ? '1px solid #00d4ff' : '1px solid var(--border-color)',
              background: speed === s ? 'rgba(0,212,255,0.15)' : 'transparent',
              color: speed === s ? '#00d4ff' : '#888',
              cursor: 'pointer',
            }}
          >
            {s}x
          </button>
        ))}
      </div>
    </div>
  );
}
