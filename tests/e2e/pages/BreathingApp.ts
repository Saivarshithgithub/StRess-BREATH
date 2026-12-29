import { expect, type Locator, type Page } from '@playwright/test';
import { COMFORT_NOTE_TEXT } from '../../../src/content';

export type PatternName = '4-Part Box' | '3-Part Tactical';
export type GoalModeName = 'By cycles' | 'By time';
export type PhaseKind = 'inhale' | 'hold-full' | 'exhale' | 'hold-empty';

/**
 * Page object for Reset Breathing. Locators use accessible roles and names
 * first; test ids are only used where a value has no semantic role (HUD stats,
 * SVG data attributes).
 */
export class BreathingApp {
  readonly page: Page;

  readonly app: Locator;
  readonly stage: Locator;
  readonly comfortNote: Locator;
  readonly dismissNoteButton: Locator;
  readonly comfortNoteText: Locator;

  readonly motionSwitch: Locator;
  readonly toneSwitch: Locator;

  readonly patternSummary: Locator;
  readonly cycleProgress: Locator;
  readonly timeRemaining: Locator;
  readonly sessionStatus: Locator;
  readonly centerTitle: Locator;
  readonly phaseLabel: Locator;
  readonly phaseCount: Locator;
  readonly phaseCue: Locator;
  readonly phaseSequence: Locator;
  readonly phaseSteps: Locator;
  readonly activePhaseStep: Locator;
  readonly breathSvg: Locator;
  readonly shapeBase: Locator;
  readonly breathOrb: Locator;
  readonly breathMarker: Locator;
  readonly breathVisual: Locator;
  readonly liveAnnouncement: Locator;

  readonly controlPanel: Locator;
  readonly sessionTotal: Locator;
  readonly patternFieldset: Locator;
  readonly durationFieldset: Locator;
  readonly sessionFieldset: Locator;
  readonly primaryButton: Locator;
  readonly resetButton: Locator;

  constructor(page: Page) {
    this.page = page;

    this.app = page.getByTestId('app');
    this.stage = page.getByTestId('stage');
    this.comfortNote = page.getByRole('note', { name: 'Comfort note' });
    this.comfortNoteText = page.getByText(COMFORT_NOTE_TEXT, { exact: true });
    this.dismissNoteButton = page.getByRole('button', { name: 'Dismiss comfort note' });

    this.motionSwitch = page.getByRole('switch', { name: 'Reduce motion' });
    this.toneSwitch = page.getByRole('switch', { name: 'Transition tone' });

    this.patternSummary = page.getByTestId('pattern-summary');
    this.cycleProgress = page.getByTestId('cycle-progress');
    this.timeRemaining = page.getByTestId('time-remaining');
    this.sessionStatus = page.getByTestId('session-status');
    this.centerTitle = page.getByTestId('center-title');
    this.phaseLabel = page.getByTestId('phase-label');
    this.phaseCount = page.getByTestId('phase-count');
    this.phaseCue = page.getByTestId('phase-cue');
    this.phaseSequence = page.getByTestId('phase-sequence');
    this.phaseSteps = page.getByTestId('phase-step');
    this.activePhaseStep = this.phaseSequence.locator(
      '[data-testid="phase-step"][data-active="true"]',
    );
    this.breathSvg = page.getByTestId('breath-svg');
    this.shapeBase = this.breathSvg.locator('.shape-base');
    this.breathOrb = page.getByTestId('breath-orb');
    this.breathMarker = page.getByTestId('breath-marker');
    this.breathVisual = page.getByTestId('breath-visual');
    this.liveAnnouncement = page.getByTestId('live-announcement');

    this.controlPanel = page.getByRole('complementary', { name: 'Session setup' });
    this.sessionTotal = page.getByTestId('session-total');
    this.patternFieldset = page.getByTestId('pattern-fieldset');
    this.durationFieldset = page.getByTestId('duration-fieldset');
    this.sessionFieldset = page.getByTestId('session-fieldset');
    this.primaryButton = page.getByTestId('primary-action');
    this.resetButton = page.getByRole('button', { name: 'Reset', exact: true });
  }

  async goto(): Promise<void> {
    await this.page.goto('/');
    await expect(this.stage).toBeVisible();
  }

  async reload(): Promise<void> {
    await this.page.reload();
    await expect(this.stage).toBeVisible();
  }

  // ---------------------------------------------------------------- options

  patternRadio(name: PatternName): Locator {
    return this.page.getByRole('radio', { name, exact: true });
  }

  durationRadio(seconds: 3 | 4 | 5): Locator {
    return this.page.getByRole('radio', { name: `${seconds} seconds per phase`, exact: true });
  }

  modeRadio(name: GoalModeName): Locator {
    return this.page.getByRole('radio', { name, exact: true });
  }

  cycleRadio(count: 4 | 6 | 10): Locator {
    return this.page.getByRole('radio', { name: `${count} cycles`, exact: true });
  }

  minutesRadio(minutes: 1 | 2 | 5): Locator {
    const label = minutes === 1 ? '1 minute' : `${minutes} minutes`;
    return this.page.getByRole('radio', { name: label, exact: true });
  }

  /** Radios are visually hidden inside their cards; users click the card label. */
  private async choose(radio: Locator): Promise<void> {
    await radio.locator('xpath=ancestor::label[1]').click();
    await expect(radio).toBeChecked();
  }

  async selectPattern(name: PatternName): Promise<void> {
    await this.choose(this.patternRadio(name));
  }

  async selectDuration(seconds: 3 | 4 | 5): Promise<void> {
    await this.choose(this.durationRadio(seconds));
  }

  async selectMode(name: GoalModeName): Promise<void> {
    await this.choose(this.modeRadio(name));
  }

  async selectCycles(count: 4 | 6 | 10): Promise<void> {
    await this.choose(this.cycleRadio(count));
  }

  async selectMinutes(minutes: 1 | 2 | 5): Promise<void> {
    await this.choose(this.minutesRadio(minutes));
  }

  // --------------------------------------------------------------- controls

  async start(): Promise<void> {
    await this.primaryButton.click();
    await expect(this.primaryButton).toHaveText('Pause');
  }

  async pause(): Promise<void> {
    await this.primaryButton.click();
    await expect(this.primaryButton).toHaveText('Resume');
  }

  async resume(): Promise<void> {
    await this.primaryButton.click();
    await expect(this.primaryButton).toHaveText('Pause');
  }

  async reset(): Promise<void> {
    await this.resetButton.click();
    await expect(this.primaryButton).toHaveText('Start');
  }

  async startAgain(): Promise<void> {
    await this.primaryButton.click();
    await expect(this.primaryButton).toHaveText('Pause');
  }

  async dismissNote(): Promise<void> {
    await this.dismissNoteButton.click();
    await expect(this.comfortNote).toHaveCount(0);
  }

  async expectComfortNoteVisible(): Promise<void> {
    await expect(this.comfortNote).toBeVisible();
    await expect(this.comfortNote).toContainText(COMFORT_NOTE_TEXT);
    await expect(this.comfortNoteText).toBeVisible();
  }

  // ----------------------------------------------------------- stage helpers

  /** Asserts the centre display, HUD and active phase-step for an active phase. */
  async expectPhase(
    kind: PhaseKind,
    label: string,
    seconds: number,
    timeRemaining: string,
    cycle: string,
  ): Promise<void> {
    await expect(this.phaseLabel).toHaveText(label);
    await expect(this.phaseCount).toHaveText(String(seconds));
    await expect(this.timeRemaining).toHaveText(timeRemaining);
    await expect(this.cycleProgress).toHaveText(cycle);
    await expect(this.activePhaseStep).toHaveCount(1);
    await expect(this.activePhaseStep).toHaveAttribute('data-kind', kind);
    await expect(this.stage).toHaveAttribute('data-phase', kind);
  }

  async expectIdle(centerTitle: string): Promise<void> {
    await expect(this.centerTitle).toHaveText(centerTitle);
    await expect(this.phaseLabel).toHaveCount(0);
    await expect(this.phaseCount).toHaveCount(0);
    await expect(this.activePhaseStep).toHaveCount(0);
    await expect(this.stage).toHaveAttribute('data-phase', 'none');
  }
}
