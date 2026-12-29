import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AuthController, type AuthStatus } from '../authController.ts';
import { fail, ok } from '../../../shared/utils/result.ts';

import { FakeAuthService, session } from './fakes.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(configure?: (service: FakeAuthService) => void) {
  const service = new FakeAuthService();
  configure?.(service);
  const controller = new AuthController(service);
  const seen: AuthStatus[] = [];
  controller.subscribe(() => seen.push(controller.getState().status));
  return { service, controller, seen };
}

describe('session start and persistence', () => {
  it('stays loading until the stored session has been checked', async () => {
    const { controller } = setup();
    assert.equal(controller.getState().status, 'loading');
    await controller.start();
    assert.equal(controller.getState().status, 'signedOut');
  });

  it('restores a stored session on app start (session persistence)', async () => {
    const { controller } = setup((s) => (s.stored = session('u9')));
    await controller.start();
    assert.equal(controller.getState().status, 'signedIn');
    assert.equal(controller.getState().session?.user.id, 'u9');
  });

  it('keeps the stored session and shows an error when the check fails offline', async () => {
    const { controller, service } = setup((s) => (s.getSessionResult = fail('network', 'offline')));
    await controller.start();
    assert.equal(controller.getState().status, 'error');
    assert.equal(controller.getState().error?.code, 'network');
    service.getSessionResult = null;
    service.stored = session();
    await controller.retry();
    assert.equal(controller.getState().status, 'signedIn');
  });

  it('never shows a signed-in or signed-out screen before the check finishes', async () => {
    const { controller, seen, service } = setup((s) => (s.stored = session()));
    const started = controller.start();
    service.emit('INITIAL_SESSION', null); // arrives early; must be ignored
    await started;
    assert.ok(!seen.includes('signedOut'), `unexpected states: ${seen.join(',')}`);
    assert.equal(controller.getState().status, 'signedIn');
  });
});

describe('listener hygiene', () => {
  it('creates a single service subscription however often start() is called', async () => {
    const { controller, service } = setup();
    await Promise.all([controller.start(), controller.start()]);
    await controller.start();
    assert.equal(service.subscribeCalls, 1);
    assert.equal(service.listeners.size, 1);
  });

  it('removes the service listener on stop() and ignores later events', async () => {
    const { controller, service } = setup((s) => (s.stored = session()));
    await controller.start();
    controller.stop();
    assert.equal(service.listeners.size, 0);
    service.emit('SIGNED_OUT', null);
    assert.equal(controller.getState().status, 'signedIn');
    controller.stop(); // safe twice
  });

  it('can start again after stop() without leaving a second listener behind', async () => {
    const { controller, service } = setup();
    await controller.start();
    controller.stop();
    await controller.start();
    assert.equal(service.listeners.size, 1);
  });
});

describe('session refresh and sign-out events', () => {
  it('applies a refreshed session without leaving signed-in state', async () => {
    const { controller, service } = setup((s) => (s.stored = session('u1')));
    await controller.start();
    const refreshed = { ...session('u1'), expiresAt: 4_100_000_000 };
    service.emit('TOKEN_REFRESHED', refreshed);
    assert.equal(controller.getState().status, 'signedIn');
    assert.equal(controller.getState().session?.expiresAt, 4_100_000_000);
  });

  it('signs out when the service reports SIGNED_OUT (e.g. refresh token revoked)', async () => {
    const { controller, service } = setup((s) => (s.stored = session()));
    await controller.start();
    service.emit('SIGNED_OUT', null);
    assert.equal(controller.getState().status, 'signedOut');
    assert.equal(controller.getState().session, null);
  });
});

describe('sign in, sign up, sign out', () => {
  it('signs in with correct credentials', async () => {
    const { controller, service } = setup();
    await controller.start();
    const result = await controller.signIn({ email: 'a@example.com', password: 'Passw0rd1' });
    assert.equal(result.ok, true);
    assert.equal(controller.getState().status, 'signedIn');
    assert.deepEqual(service.calls, ['signIn:a@example.com']);
  });

  it('wrong password: stays signed out and returns the error', async () => {
    const { controller } = setup((s) => (s.signInResult = fail('invalid_credentials', 'Incorrect email or password.')));
    await controller.start();
    const result = await controller.signIn({ email: 'a@example.com', password: 'nope' });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error.code, 'invalid_credentials');
    assert.equal(controller.getState().status, 'signedOut');
  });

  it('sign-up with email verification does NOT sign the user in', async () => {
    const { controller } = setup();
    await controller.start();
    const result = await controller.signUp({ email: 'n@example.com', password: 'Passw0rd1', username: 'newbie' });
    assert.equal(result.ok && result.value.needsEmailVerification, true);
    assert.equal(controller.getState().status, 'signedOut');
  });

  it('sign-up that returns a session signs the user in', async () => {
    const { controller } = setup((s) => (s.signUpResult = ok({ needsEmailVerification: false, session: session('new') })));
    await controller.start();
    await controller.signUp({ email: 'n@example.com', password: 'Passw0rd1', username: 'newbie' });
    assert.equal(controller.getState().status, 'signedIn');
  });

  it('sign-out ends the session', async () => {
    const { controller, service } = setup((s) => (s.stored = session()));
    await controller.start();
    const result = await controller.signOut();
    assert.equal(result.ok, true);
    assert.equal(controller.getState().status, 'signedOut');
    assert.ok(service.calls.includes('signOut'));
  });

  it('a failed sign-out keeps the user signed in and reports why', async () => {
    const { controller } = setup((s) => {
      s.stored = session();
      s.signOutResult = fail('network', 'offline');
    });
    await controller.start();
    const result = await controller.signOut();
    assert.equal(result.ok, false);
    assert.equal(controller.getState().status, 'signedIn');
  });
});

describe('email links (verification and password recovery)', () => {
  it('a verification link ends in signedIn', async () => {
    const { controller, service } = setup((s) => (s.eventsDuringExchange = ['SIGNED_IN']));
    await controller.start();
    const result = await controller.handleEmailLink('code-1');
    assert.equal(result.ok, true);
    assert.equal(controller.getState().status, 'signedIn');
    assert.deepEqual(service.exchangeCalls, ['code-1']);
  });

  it('a recovery link goes straight to recovery without flashing the signed-in app', async () => {
    const { controller, seen } = setup((s) => (s.eventsDuringExchange = ['SIGNED_IN', 'PASSWORD_RECOVERY']));
    await controller.start();
    seen.length = 0;
    await controller.handleEmailLink('code-2');
    assert.equal(controller.getState().status, 'recovery');
    assert.ok(!seen.includes('signedIn'), `unexpected intermediate states: ${seen.join(',')}`);
  });

  it('redeems each code only once, even if the screen asks twice', async () => {
    const { controller, service } = setup();
    await controller.start();
    await Promise.all([controller.handleEmailLink('same'), controller.handleEmailLink('same')]);
    assert.deepEqual(service.exchangeCalls, ['same']);
  });

  it('an expired or reused link reports an error and changes nothing', async () => {
    const { controller } = setup((s) => (s.exchangeResult = fail('link_invalid', 'expired')));
    await controller.start();
    const result = await controller.handleEmailLink('old');
    assert.equal(result.ok, false);
    assert.equal(controller.getState().status, 'signedOut');
  });

  it('sets a new password during recovery, then signs in', async () => {
    const { controller, service } = setup((s) => (s.eventsDuringExchange = ['PASSWORD_RECOVERY']));
    await controller.start();
    await controller.handleEmailLink('c');
    const result = await controller.completePasswordRecovery('NewPassw0rd');
    assert.equal(result.ok, true);
    assert.equal(controller.getState().status, 'signedIn');
    assert.ok(service.calls.includes('updatePassword'));
  });

  it('refuses to set a password outside recovery', async () => {
    const { controller, service } = setup((s) => (s.stored = session()));
    await controller.start();
    const result = await controller.completePasswordRecovery('NewPassw0rd');
    assert.equal(result.ok, false);
    assert.ok(!service.calls.includes('updatePassword'));
  });

  it('stays in recovery when the new password is rejected (e.g. too weak)', async () => {
    const { controller } = setup((s) => {
      s.eventsDuringExchange = ['PASSWORD_RECOVERY'];
      s.updatePasswordResult = fail('weak_password', 'weak');
    });
    await controller.start();
    await controller.handleEmailLink('c');
    const result = await controller.completePasswordRecovery('weak');
    assert.equal(result.ok, false);
    assert.equal(controller.getState().status, 'recovery');
  });

  it('a token refresh during recovery does not leave the reset screen', async () => {
    const { controller, service } = setup((s) => (s.eventsDuringExchange = ['PASSWORD_RECOVERY']));
    await controller.start();
    await controller.handleEmailLink('c');
    service.emit('TOKEN_REFRESHED', session());
    assert.equal(controller.getState().status, 'recovery');
  });
});

describe('Supabase not configured', () => {
  it('offers demo mode only when there is no backend', async () => {
    const { controller } = setup((s) => (s.source = 'mock'));
    await controller.start();
    assert.equal(controller.isBackendConfigured, false);
    assert.equal(controller.enterDemo().ok, true);
    assert.equal(controller.getState().status, 'demo');
  });

  it('refuses demo mode when a real backend is configured', async () => {
    const { controller } = setup();
    await controller.start();
    assert.equal(controller.enterDemo().ok, false);
    assert.equal(controller.getState().status, 'signedOut');
  });

  it('ignores auth events in demo mode and can leave it', async () => {
    const { controller, service } = setup((s) => (s.source = 'mock'));
    await controller.start();
    controller.enterDemo();
    service.emit('SIGNED_OUT', null);
    assert.equal(controller.getState().status, 'demo');
    await controller.signOut();
    assert.equal(controller.getState().status, 'signedOut');
  });
});

describe('hold()', () => {
  it('queues events during an action and applies them in order afterwards', async () => {
    const { controller, service } = setup();
    await controller.start();
    await controller.hold(async () => {
      service.emit('SIGNED_IN', session());
      assert.equal(controller.getState().status, 'signedOut');
      await flush();
    });
    assert.equal(controller.getState().status, 'signedIn');
  });

  it('flushes even when the action throws', async () => {
    const { controller, service } = setup();
    await controller.start();
    await assert.rejects(
      controller.hold(async () => {
        service.emit('SIGNED_IN', session());
        throw new Error('boom');
      }),
    );
    assert.equal(controller.getState().status, 'signedIn');
  });
});

describe('jobs before signing out', () => {
  it('run while the session still exists, may fail, and can be taken back', async () => {
    const { controller, service } = setup((s) => (s.stored = session('u1')));
    await controller.start();
    const seen: string[] = [];
    controller.beforeSignOut(async () => { seen.push(`${controller.getState().status}:${service.calls.includes('signOut')}`); });
    controller.beforeSignOut(async () => { throw new Error('no network'); });
    controller.beforeSignOut(async () => { seen.push('never'); })();
    assert.equal((await controller.signOut()).ok, true);
    assert.deepEqual(seen, ['signedIn:false']);
    assert.equal(controller.getState().status, 'signedOut');
  });
});
