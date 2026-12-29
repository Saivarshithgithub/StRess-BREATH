import type { ReactNode } from 'react';
import { COMFORT_NOTE_TEXT } from '../content';
import { CloseIcon, ComfortIcon } from './Icons';

export interface ComfortNoteProps {
  readonly onDismiss: () => void;
}

/** The single, quiet safety reminder. Dismissal is remembered locally. */
export function ComfortNote({ onDismiss }: ComfortNoteProps): ReactNode {
  return (
    <aside className="comfort-note" role="note" aria-label="Comfort note" data-testid="comfort-note">
      <span className="comfort-note__icon" aria-hidden="true">
        <ComfortIcon />
      </span>
      <p className="comfort-note__text">{COMFORT_NOTE_TEXT}</p>
      <button
        type="button"
        className="comfort-note__dismiss"
        aria-label="Dismiss comfort note"
        title="Dismiss note"
        data-testid="dismiss-comfort-note"
        onClick={onDismiss}
      >
        <CloseIcon />
      </button>
    </aside>
  );
}
