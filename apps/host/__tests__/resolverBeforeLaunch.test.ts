// --- The resolver is installed at module scope, so it is in place before anything federated can be
// imported, covering the window between this module loading and the launch resolving; what it does
// in that window depends on the status it starts from. A build that can resolve versions starts
// unresolved, so a remote asked for early is refused rather than handed to Re.Pack's own resolver,
// which would load it from the unversioned URL with no signature check. A development build with no
// CDN starts in dev mode and leaves every remote to its dev server. ---

type ResolverRecorder = { __resolvers: [unknown, unknown][] };
type Resolve = (scriptId: string, caller?: string) => Promise<unknown>;

function resolverBeforeLaunch(cdnBase: string): Resolve {
  const globals = globalThis as unknown as Record<string, unknown>;
  globals.__MF_CDN_BASE__ = cdnBase;
  globals.__APP_VERSION__ = '2.0.0';
  let repack!: ResolverRecorder;
  jest.isolateModules(() => {
    repack = require('@callstack/repack/client') as unknown as ResolverRecorder;
    require('../src/shell/scriptManager');
  });
  return repack.__resolvers[0][0] as Resolve;
}

afterEach(() => {
  const globals = globalThis as unknown as Record<string, unknown>;
  delete globals.__MF_CDN_BASE__;
  delete globals.__APP_VERSION__;
});

test('refuses a remote before the launch has resolved, when a CDN is configured', async () => {
  const resolve = resolverBeforeLaunch('https://cdn.example.com');
  await expect(resolve('listApp')).rejects.toThrow('refused listApp');
  await expect(resolve('__federation_expose_ListStack', 'listApp')).rejects.toThrow('refused');
});

test('leaves a remote to its dev server before the launch, in a development build with no CDN', async () => {
  const resolve = resolverBeforeLaunch('');
  await expect(resolve('listApp')).resolves.toBeUndefined();
});

// A module of its own, so its names do not meet scriptManager.test.ts's in the global scope.
export {};
