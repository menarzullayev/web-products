import { describe, expect, it } from 'vitest';
import { evaluateLines, Undo } from '../src/core/notebook.ts';

const show = (lines: string[]) => evaluateLines(lines, 'deg').map((l) => (l === null ? '' : l.ok ? l.v.toString() : l.error));

describe('notebook', () => {
  it('a changed line updates every line below it', () => {
    expect(show(['5×4', 'ans+1', '', 'ans×2'])).toEqual(['20', '21', '', '42']);
    expect(show(['5×5', 'ans+1', '', 'ans×2'])).toEqual(['25', '26', '', '52']);
  });
  it('ans needs a result directly above it', () => {
    expect(show(['ans+1'])).toEqual(['ans']);
    expect(show(['8', '7+', 'ans+1', '3', 'ans'])).toEqual(['8', 'incomplete', 'ans', '3', '3']);
  });
  it('uses the angle unit and reports percentages', () => {
    expect(evaluateLines(['sin(π÷6)'], 'rad')[0]).toMatchObject({ ok: true });
    expect(evaluateLines(['100+10%'], 'deg')[0]).toMatchObject({ notes: [{ key: 'percentAdded' }] });
  });
});

describe('undo', () => {
  it('goes back and forward, and a new change drops what was undone', () => {
    const u = new Undo('a');
    u.set('b');
    u.set('c');
    u.undo();
    expect([u.now, u.canUndo, u.canRedo]).toEqual(['b', true, true]);
    u.redo();
    expect(u.now).toBe('c');
    u.undo();
    u.undo();
    u.undo();
    expect([u.now, u.canUndo]).toEqual(['a', false]);
    u.set('d');
    expect(u.canRedo).toBe(false);
  });
  it('typing in one place is one step, a pause starts a new one', () => {
    const u = new Undo('');
    u.set('1', 'line 0', 0);
    u.set('12', 'line 0', 300);
    u.set('123', 'line 0', 2000);
    u.undo();
    expect(u.now).toBe('12');
    u.undo();
    expect(u.now).toBe('');
  });
  it('keeps a limited number of steps', () => {
    const u = new Undo(0, 3);
    for (let i = 1; i < 10; i++) u.set(i);
    for (let i = 0; i < 9; i++) u.undo();
    expect(u.now).toBe(6);
  });
});
