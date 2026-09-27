import type { ModuleFederationRuntimePlugin } from '@module-federation/runtime';

// --- A remote's mf-manifest.json is the one file the federation reads that nothing signs. The
// chunks carry tokens, and the URLs they load from come from the registered entry rather than the
// manifest, so most of what a manifest says never takes effect. One field does: a manifest whose
// metaData has a getPublicPath string and no publicPath has that string run as a function, by the
// SDK's getResourceUrl, on every load that goes through it. That is code from the CDN running in
// the host with no signature on it. Re.Pack writes publicPath: "noop:///" into every manifest it
// builds, so this guard refuses the shape Re.Pack never produces: a getPublicPath, or a publicPath
// that is not a string. A refused manifest fails its load, the same way a missing one does. ---

type Snapshotish = { getPublicPath?: unknown; publicPath?: unknown } | undefined;

function refusal(meta: Snapshotish): string | undefined {
  if (!meta || typeof meta !== 'object') {
    return undefined;
  }
  if ('getPublicPath' in meta) {
    return 'it carries a getPublicPath';
  }
  if (typeof meta.publicPath !== 'string') {
    return 'its publicPath is not a string';
  }
  return undefined;
}

export const manifestGuard: ModuleFederationRuntimePlugin = {
  name: 'manifest-guard',
  loadRemoteSnapshot(args) {
    const { moduleInfo, manifestJson, remoteSnapshot, from } = args;
    if (from !== 'manifest') {
      return args;
    }
    const reason =
      refusal(manifestJson?.metaData as Snapshotish) ?? refusal(remoteSnapshot as Snapshotish);
    if (reason) {
      throw new Error(`[federation] refused the manifest for ${moduleInfo.name}: ${reason}`);
    }
    return args;
  },
};
