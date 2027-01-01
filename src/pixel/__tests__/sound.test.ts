import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { quiet } from './headless';
import { botStep, Game } from '../game';
import { SOUNDS, type Cue } from '../sound';

describe('sound', () => {
  it('every sound is short, audible and documented', () => {
    const guide = readFileSync('docs/SOUND.md', 'utf8');
    for (const [cue, notes] of Object.entries(SOUNDS)) {
      expect(guide, cue).toContain(`| \`${cue}\` |`);
      expect(notes.length, cue).toBeGreaterThan(0);
      for (const n of notes) {
        expect(n.at + n.for, cue).toBeLessThan(0.8);
        expect(Math.min(n.from, n.to), cue).toBeGreaterThan(40);      // ramps also need pitches above zero
        expect(n.vol, cue).toBeGreaterThan(0.03);
      }
      expect(notes.reduce((sum, n) => sum + n.vol, 0), cue).toBeLessThan(0.7 * Math.max(1, notes.length / 2));
    }
  });

  it('whole runs announce every kind of moment, and a listener changes nothing', () => {
    const heard = new Set<Cue>();
    for (const [map, animal, seed] of [['cave', 'seal', 5], ['moon', 'otter', 5], ['kelp', 'seal', 3], ['trench', 'walrus', 2], ['reef', 'seal', 4], ['wrecks', 'seal', 3]] as [string, string, number][]) {
      const play = (onCue?: (c: Cue) => void): string => {
        let over = false;
        const g = new Game(document.createElement('canvas'), 170, { ...quiet, onCue, onGameOver: () => { over = true; } });
        g.start(animal, map, 'easy', seed, false);
        for (let i = 0; i < 60 * 200 && !over; i++) { if (i < 60 * 80) botStep(g); g.step(); if (i % 50 === 0) g.render(); }
        expect(over, map).toBe(true);
        const { taps, steps, score } = g.lastRun();
        return JSON.stringify([taps, steps, score]);
      };
      expect(play((c) => heard.add(c)), map).toBe(play());
    }
    const missing = (['up', 'dive', 'coin', 'doubloon', 'brick', 'hatch', 'portal', 'hurt', 'death'] as Cue[]).filter((c) => !heard.has(c));
    expect(missing).toEqual([]);
  }, 60000);
});
