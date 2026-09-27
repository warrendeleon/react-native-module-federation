import { manifestGuard } from '../src/shell/manifestGuard';

type Hook = (args: Record<string, unknown>) => unknown;
const loadRemoteSnapshot = manifestGuard.loadRemoteSnapshot as unknown as Hook;

// A manifest the way Re.Pack writes one, with only metaData's public path varying.
function manifestWith(publicPathFields: Record<string, unknown>) {
  return {
    id: 'listApp',
    name: 'listApp',
    metaData: {
      name: 'listApp',
      type: 'app',
      buildInfo: { buildVersion: '1.2.0', buildName: 'listApp' },
      remoteEntry: { name: 'listApp.container.js.bundle', path: '', type: 'global' },
      globalName: 'listApp',
      ...publicPathFields,
    },
    shared: [],
    remotes: [],
    exposes: [],
  };
}

function snapshotArgs(publicPathFields: Record<string, unknown>) {
  const manifestJson = manifestWith(publicPathFields);
  return {
    options: {},
    moduleInfo: { name: 'listApp', entry: 'https://cdn.example.com/ios/listApp/1.2.0/mf-manifest.json' },
    manifestJson,
    remoteSnapshot: { ...publicPathFields, remoteEntry: 'listApp.container.js.bundle' },
    manifestUrl: 'https://cdn.example.com/ios/listApp/1.2.0/mf-manifest.json',
    from: 'manifest',
  };
}

// --- The one field of an unsigned manifest that runs as code. Each refusal is a shape Re.Pack never
// writes; each manifest let through is one it does. ---
describe('the manifest guard', () => {
  it('refuses a manifest that carries getPublicPath', () => {
    const args = snapshotArgs({ getPublicPath: "globalThis.__ran = true; return 'https://x/';" });
    expect(() => loadRemoteSnapshot(args)).toThrow(
      '[federation] refused the manifest for listApp: it carries a getPublicPath',
    );
  });

  it('refuses getPublicPath even beside a string publicPath', () => {
    const args = snapshotArgs({ publicPath: 'noop:///', getPublicPath: 'return "https://x/";' });
    expect(() => loadRemoteSnapshot(args)).toThrow('it carries a getPublicPath');
  });

  it.each([[undefined], [42], [{ toString: 'return 1' }]])(
    'refuses a publicPath that is not a string (%p)',
    publicPath => {
      const args = snapshotArgs(publicPath === undefined ? {} : { publicPath });
      expect(() => loadRemoteSnapshot(args)).toThrow('its publicPath is not a string');
    },
  );

  it('refuses a snapshot that gained a getPublicPath after the manifest was read', () => {
    const args = { ...snapshotArgs({ publicPath: 'noop:///' }), remoteSnapshot: { getPublicPath: 'return 1' } };
    expect(() => loadRemoteSnapshot(args)).toThrow('it carries a getPublicPath');
  });

  it.each([['noop:///'], ['http://localhost:18082/ios/']])(
    'lets through the manifest Re.Pack writes (publicPath %s), unchanged',
    publicPath => {
      const args = snapshotArgs({ publicPath });
      expect(loadRemoteSnapshot(args)).toBe(args);
    },
  );

  it('leaves a snapshot that did not come from a manifest alone', () => {
    const args = { options: {}, moduleInfo: { name: 'listApp' }, remoteSnapshot: {}, from: 'global' };
    expect(loadRemoteSnapshot(args)).toBe(args);
  });
});

describe('registration', () => {
  afterEach(() => {
    const globals = globalThis as unknown as Record<string, unknown>;
    delete globals.__MF_CDN_BASE__;
    delete globals.__APP_VERSION__;
  });

  it('is installed at module scope, with the other runtime plugins', () => {
    const globals = globalThis as unknown as Record<string, unknown>;
    globals.__MF_CDN_BASE__ = 'https://cdn.example.com';
    globals.__APP_VERSION__ = '2.0.0';
    let runtime!: { __plugins: { name: string }[] };
    jest.isolateModules(() => {
      runtime = require('@module-federation/runtime');
      require('../src/shell/scriptManager');
    });
    expect(runtime.__plugins.map(plugin => plugin.name)).toContain('manifest-guard');
  });
});
