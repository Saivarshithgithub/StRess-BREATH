import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import { COMFORT_NOTE_TEXT } from '../content';
import { PREFERENCE_KEYS } from '../lib/preferences';

async function setup() {
  const user = userEvent.setup();
  const view = render(<App />);
  return { user, ...view };
}

describe('App — initial state & defaults', () => {
  it('opens idle on 4-Part Box, 4 second phases and 6 cycles with the quiet comfort note', async () => {
    await setup();

    expect(screen.getByRole('radio', { name: '4-Part Box' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '3-Part Tactical' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: '4 seconds per phase' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'By cycles' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '6 cycles' })).toBeChecked();

    expect(screen.getByTestId('pattern-summary')).toHaveTextContent('4-Part Box');
    expect(screen.getByTestId('cycle-progress')).toHaveTextContent('1 / 6');
    expect(screen.getByTestId('time-remaining')).toHaveTextContent('01:36');
    expect(screen.getByTestId('session-total')).toHaveTextContent('01:36 total');
    expect(screen.getByTestId('center-title')).toHaveTextContent('Ready');
    expect(screen.queryByTestId('phase-label')).not.toBeInTheDocument();
    expect(screen.getByTestId('session-status')).toHaveTextContent('Ready');
    expect(screen.getByTestId('breath-svg')).toHaveAttribute('data-geometry', 'square');

    const steps = screen.getAllByTestId('phase-step');
    expect(steps).toHaveLength(4);
    expect(steps.map((step) => step.getAttribute('data-kind'))).toEqual([
      'inhale',
      'hold-full',
      'exhale',
      'hold-empty',
    ]);

    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();

    const notes = screen.getAllByRole('note');
    expect(notes).toHaveLength(1);
    expect(notes[0]).toHaveTextContent(COMFORT_NOTE_TEXT);
    expect(
      screen.getByText(
        'Stop and breathe normally if you feel dizzy; shorten or skip holds if uncomfortable.',
      ),
    ).toBeVisible();
  });
});

describe('App — patterns, phase durations and session lengths', () => {
  it('switches to 3-Part Tactical: triangle path, three phases and no empty hold', async () => {
    const { user } = await setup();

    await user.click(screen.getByRole('radio', { name: '3-Part Tactical' }));

    expect(screen.getByRole('radio', { name: '3-Part Tactical' })).toBeChecked();
    expect(screen.getByTestId('pattern-summary')).toHaveTextContent('3-Part Tactical');
    expect(screen.getByTestId('breath-svg')).toHaveAttribute('data-geometry', 'triangle');
    expect(screen.getByTestId('pattern-fieldset')).toHaveTextContent('Triangle path');

    const sequence = screen.getByTestId('phase-sequence');
    const steps = within(sequence).getAllByTestId('phase-step');
    expect(steps).toHaveLength(3);
    expect(steps.map((step) => step.getAttribute('data-kind'))).toEqual([
      'inhale',
      'hold-full',
      'exhale',
    ]);
    expect(within(sequence).queryByText('Hold Empty')).not.toBeInTheDocument();

    // 6 cycles × 3 phases × 4 s = 72 s
    expect(screen.getByTestId('time-remaining')).toHaveTextContent('01:12');
    expect(screen.getByTestId('cycle-progress')).toHaveTextContent('1 / 6');
  });

  it('recomputes the session for 3s, 4s and 5s phases', async () => {
    const { user } = await setup();

    await user.click(screen.getByRole('radio', { name: '3 seconds per phase' }));
    // 6 cycles × 4 phases × 3 s = 72 s
    expect(screen.getByTestId('session-total')).toHaveTextContent('01:12 total');
    expect(screen.getByTestId('time-remaining')).toHaveTextContent('01:12');
    expect(screen.getAllByTestId('phase-step')[0]).toHaveTextContent('3s');

    await user.click(screen.getByRole('radio', { name: '5 seconds per phase' }));
    // 6 cycles × 4 phases × 5 s = 120 s
    expect(screen.getByTestId('session-total')).toHaveTextContent('02:00 total');
    expect(screen.getByTestId('time-remaining')).toHaveTextContent('02:00');
    expect(screen.getAllByTestId('phase-step')[0]).toHaveTextContent('5s');

    await user.click(screen.getByRole('radio', { name: '3-Part Tactical' }));
    // 6 cycles × 3 phases × 5 s = 90 s
    expect(screen.getByTestId('session-total')).toHaveTextContent('01:30 total');

    await user.click(screen.getByRole('radio', { name: '4 seconds per phase' }));
    // 6 cycles × 3 phases × 4 s = 72 s
    expect(screen.getByTestId('time-remaining')).toHaveTextContent('01:12');
  });

  it('supports cycle goals 4, 6 and 10', async () => {
    const { user } = await setup();

    await user.click(screen.getByRole('radio', { name: '4 cycles' }));
    expect(screen.getByTestId('cycle-progress')).toHaveTextContent('1 / 4');
    expect(screen.getByTestId('time-remaining')).toHaveTextContent('01:04');

    await user.click(screen.getByRole('radio', { name: '10 cycles' }));
    expect(screen.getByTestId('cycle-progress')).toHaveTextContent('1 / 10');
    expect(screen.getByTestId('time-remaining')).toHaveTextContent('02:40');

    await user.click(screen.getByRole('radio', { name: '6 cycles' }));
    expect(screen.getByTestId('cycle-progress')).toHaveTextContent('1 / 6');
  });

  it('switches between cycles and time goals with 1, 2 and 5 minute options', async () => {
    const { user } = await setup();

    await user.click(screen.getByRole('radio', { name: 'By time' }));
    expect(screen.getByRole('radio', { name: '1 minute' })).toBeChecked();
    expect(screen.getByTestId('session-total')).toHaveTextContent('01:00 total');
    expect(screen.getByTestId('time-remaining')).toHaveTextContent('01:00');
    // Box 4s: cycle = 16s; 60s = 3 full cycles + 12s → 4 displayed cycles.
    expect(screen.getByTestId('cycle-progress')).toHaveTextContent('1 / 4');
    expect(screen.queryByRole('radio', { name: '6 cycles' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: '2 minutes' }));
    expect(screen.getByTestId('session-total')).toHaveTextContent('02:00 total');
    expect(screen.getByTestId('time-remaining')).toHaveTextContent('02:00');
    expect(screen.getByTestId('cycle-progress')).toHaveTextContent('1 / 8');

    await user.click(screen.getByRole('radio', { name: '5 minutes' }));
    expect(screen.getByTestId('session-total')).toHaveTextContent('05:00 total');
    expect(screen.getByTestId('time-remaining')).toHaveTextContent('05:00');
    // 300s / 16s = 18.75 → 19 cycles.
    expect(screen.getByTestId('cycle-progress')).toHaveTextContent('1 / 19');

    // Tactical 5s: cycle = 15s; 5 minutes = 20 exact cycles.
    await user.click(screen.getByRole('radio', { name: '3-Part Tactical' }));
    await user.click(screen.getByRole('radio', { name: '5 seconds per phase' }));
    expect(screen.getByTestId('time-remaining')).toHaveTextContent('05:00');
    expect(screen.getByTestId('cycle-progress')).toHaveTextContent('1 / 20');

    await user.click(screen.getByRole('radio', { name: 'By cycles' }));
    // Returns to the 6-cycle default: 6 × 3 × 5s = 90s.
    expect(screen.getByRole('radio', { name: '6 cycles' })).toBeChecked();
    expect(screen.getByTestId('time-remaining')).toHaveTextContent('01:30');
    expect(screen.getByTestId('cycle-progress')).toHaveTextContent('1 / 6');
  });
});

describe('App — controls lifecycle', () => {
  it('Start → Pause → Resume → Reset updates labels, status, settings lock and HUD', async () => {
    const { user } = await setup();

    await user.click(screen.getByRole('button', { name: 'Start' }));

    expect(screen.getByTestId('session-status')).toHaveTextContent('Breathing');
    expect(screen.getByTestId('phase-label')).toHaveTextContent('Inhale');
    expect(screen.getByTestId('phase-count')).toHaveTextContent('4');
    expect(screen.getByTestId('phase-cue')).toHaveTextContent('Breathe in slowly');
    const activeStep = screen
      .getAllByTestId('phase-step')
      .find((step) => step.getAttribute('data-active') === 'true');
    expect(activeStep).toHaveAttribute('data-kind', 'inhale');
    expect(screen.getByRole('button', { name: 'Pause' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeEnabled();
    expect(screen.getByTestId('pattern-fieldset')).toBeDisabled();
    expect(screen.getByTestId('duration-fieldset')).toBeDisabled();
    expect(screen.getByTestId('session-fieldset')).toBeDisabled();
    expect(screen.getByRole('radio', { name: '4-Part Box' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Pause' }));

    expect(screen.getByTestId('session-status')).toHaveTextContent('Paused');
    expect(screen.getByRole('button', { name: 'Resume' })).toBeEnabled();
    expect(screen.getByTestId('phase-label')).toHaveTextContent('Inhale');
    expect(screen.getByTestId('phase-count')).toHaveTextContent('4');
    expect(screen.getByTestId('phase-cue')).toHaveTextContent('Paused · resume when ready');
    expect(screen.getByRole('radio', { name: '4-Part Box' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Resume' }));

    expect(screen.getByTestId('session-status')).toHaveTextContent('Breathing');
    expect(screen.getByRole('button', { name: 'Pause' })).toBeEnabled();
    expect(screen.getByTestId('phase-label')).toHaveTextContent('Inhale');

    await user.click(screen.getByRole('button', { name: 'Reset' }));

    expect(screen.getByTestId('session-status')).toHaveTextContent('Ready');
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    expect(screen.getByTestId('center-title')).toHaveTextContent('Ready');
    expect(screen.queryByTestId('phase-label')).not.toBeInTheDocument();
    expect(screen.getByTestId('cycle-progress')).toHaveTextContent('1 / 6');
    expect(screen.getByTestId('time-remaining')).toHaveTextContent('01:36');
    expect(screen.getByTestId('pattern-fieldset')).toBeEnabled();
    expect(screen.getByRole('radio', { name: '4-Part Box' })).toBeEnabled();
  });
});

describe('App — comfort preferences', () => {
  it('dismisses the single comfort note and remembers it across remounts', async () => {
    const { user, unmount } = await setup();

    expect(screen.getByRole('note')).toHaveTextContent(COMFORT_NOTE_TEXT);
    await user.click(screen.getByRole('button', { name: 'Dismiss comfort note' }));

    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(screen.queryByText(COMFORT_NOTE_TEXT)).not.toBeInTheDocument();
    expect(window.localStorage.getItem(PREFERENCE_KEYS.comfortNoteDismissed)).toBe('true');

    unmount();
    render(<App />);
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('toggles reduced motion and tone switches with aria-checked and persists both', async () => {
    const { user, unmount } = await setup();

    const motionSwitch = screen.getByRole('switch', { name: 'Reduce motion' });
    const toneSwitch = screen.getByRole('switch', { name: 'Transition tone' });
    const app = screen.getByTestId('app');

    expect(motionSwitch).toHaveAttribute('aria-checked', 'false');
    expect(app).toHaveAttribute('data-reduced-motion', 'false');
    expect(toneSwitch).toHaveAttribute('aria-checked', 'true');

    await user.click(motionSwitch);
    expect(motionSwitch).toHaveAttribute('aria-checked', 'true');
    expect(app).toHaveAttribute('data-reduced-motion', 'true');
    expect(screen.getByTestId('stage')).toHaveAttribute('data-reduced-motion', 'true');
    expect(window.localStorage.getItem(PREFERENCE_KEYS.reducedMotion)).toBe('true');

    await user.click(toneSwitch);
    expect(toneSwitch).toHaveAttribute('aria-checked', 'false');
    expect(window.localStorage.getItem(PREFERENCE_KEYS.tone)).toBe('false');

    unmount();
    render(<App />);

    expect(screen.getByRole('switch', { name: 'Reduce motion' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByTestId('app')).toHaveAttribute('data-reduced-motion', 'true');
    expect(screen.getByRole('switch', { name: 'Transition tone' })).toHaveAttribute(
      'aria-checked',
      'false',
    );

    // Toggling reduced motion back off is also persisted.
    const user2 = userEvent.setup();
    await user2.click(screen.getByRole('switch', { name: 'Reduce motion' }));
    expect(screen.getByRole('switch', { name: 'Reduce motion' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByTestId('app')).toHaveAttribute('data-reduced-motion', 'false');
    expect(window.localStorage.getItem(PREFERENCE_KEYS.reducedMotion)).toBe('false');
  });
});
