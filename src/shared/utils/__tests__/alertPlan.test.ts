import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { planWebAlert } from '../alertPlan.ts';

describe('planWebAlert (Alert.alert on the web build)', () => {
  it('shows a plain message when there are no buttons', () => {
    const plan = planWebAlert('Title', 'Body', undefined);
    assert.deepEqual(plan, { kind: 'message', text: 'Title\n\nBody', after: undefined });
  });

  it('runs a single button after the message', () => {
    let ran = 0;
    const plan = planWebAlert('Title', undefined, [{ text: 'OK', onPress: () => ran++ }]);
    assert.equal(plan.kind, 'message');
    assert.equal(plan.text, 'Title');
    if (plan.kind === 'message') plan.after?.();
    assert.equal(ran, 1);
  });

  it('maps cancel + destructive action to a confirm dialog', () => {
    const calls: string[] = [];
    const plan = planWebAlert('Sign out', 'Sure?', [
      { text: 'Cancel', style: 'cancel', onPress: () => calls.push('cancel') },
      { text: 'Sign out', style: 'destructive', onPress: () => calls.push('ok') },
    ]);
    assert.equal(plan.kind, 'confirm');
    if (plan.kind !== 'confirm') return;
    plan.onConfirm?.();
    plan.onCancel?.();
    assert.deepEqual(calls, ['ok', 'cancel']);
  });

  it('finds the cancel button whatever its position', () => {
    const calls: string[] = [];
    const plan = planWebAlert('T', 'M', [
      { text: 'Go', onPress: () => calls.push('go') },
      { text: 'Back', style: 'cancel', onPress: () => calls.push('back') },
    ]);
    if (plan.kind !== 'confirm') throw new Error('expected confirm');
    plan.onConfirm?.();
    plan.onCancel?.();
    assert.deepEqual(calls, ['go', 'back']);
  });

  it('uses the first button as cancel when none is marked', () => {
    const calls: string[] = [];
    const plan = planWebAlert('T', 'M', [
      { text: 'No', onPress: () => calls.push('no') },
      { text: 'Yes', onPress: () => calls.push('yes') },
    ]);
    if (plan.kind !== 'confirm') throw new Error('expected confirm');
    plan.onConfirm?.();
    plan.onCancel?.();
    assert.deepEqual(calls, ['yes', 'no']);
  });
});
