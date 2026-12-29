import type { ReactNode } from 'react';
import { BrandMark, MotionIcon, SoundOffIcon, SoundOnIcon } from './Icons';

export interface HeaderProps {
  readonly reducedMotion: boolean;
  readonly soundEnabled: boolean;
  readonly onToggleReducedMotion: () => void;
  readonly onToggleSound: () => void;
}

export function Header({
  reducedMotion,
  soundEnabled,
  onToggleReducedMotion,
  onToggleSound,
}: HeaderProps): ReactNode {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand__mark">
          <BrandMark />
        </span>
        <span className="brand__text">
          <span className="brand__name">RESET</span>
          <span className="brand__tag">Paced Breathing</span>
        </span>
      </div>

      <div className="utilities" role="group" aria-label="Comfort settings">
        <button
          type="button"
          role="switch"
          aria-checked={reducedMotion}
          aria-label="Reduce motion"
          title="Reduce motion — step the guide once per second and quiet ambient animation"
          className="toggle"
          data-testid="reduced-motion-toggle"
          onClick={onToggleReducedMotion}
        >
          <MotionIcon className="toggle__icon" />
          <span className="toggle__label" aria-hidden="true">
            <span className="toggle__label-long">Reduce </span>Motion
          </span>
          <span className="toggle__led" aria-hidden="true" />
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={soundEnabled}
          aria-label="Transition tone"
          title="Soft transition tone at each phase change"
          className="toggle"
          data-testid="tone-toggle"
          onClick={onToggleSound}
        >
          {soundEnabled ? (
            <SoundOnIcon className="toggle__icon" />
          ) : (
            <SoundOffIcon className="toggle__icon" />
          )}
          <span className="toggle__label" aria-hidden="true">
            Tone
          </span>
          <span className="toggle__led" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
