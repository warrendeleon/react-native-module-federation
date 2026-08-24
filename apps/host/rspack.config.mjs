import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as Repack from '@callstack/repack';
import pkg from './package.json' with { type: 'json' };
// Read the installed versions rather than letting the bundler work them out. It cannot for a
// package resolved through an `exports` map: see the `version` note in the shared block below.
import navPkg from '@react-navigation/native/package.json' with { type: 'json' };
import queryPkg from '@tanstack/react-query/package.json' with { type: 'json' };
import zustandPkg from 'zustand/package.json' with { type: 'json' };

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// host: the shell app. It consumes the listApp and partyApp remotes at runtime from their own dev
// servers. react and react-native are shared as EAGER singletons: the host is the one copy every
// remote renders against, and `eager` makes the share scope ready before this synchronous entry
// runs, so no async bootstrap file is needed.
//
// The navigation libraries join them in this post. Post 4 kept them out on the grounds that no
// remote imported them; both remotes now do, so the same rule points the other way. The share map
// is not a list of the host's dependencies — it is a record of what more than one party imports.
export default Repack.defineRspackConfig(env => {
  const { mode, platform } = env;

  return {
    mode,
    context: __dirname,
    entry: './index.js',
    resolve: {
      // Needed so the Module Federation runtime can resolve subpath imports like
      // '@module-federation/runtime/helpers'.
      ...Repack.getResolveOptions({ enablePackageExports: true }),
    },
    output: {
      path: `${__dirname}/build/[platform]`,
      uniqueName: 'Host',
    },
    module: {
      rules: [
        {
          test: /\.[cm]?[jt]sx?$/,
          type: 'javascript/auto',
          use: { loader: '@callstack/repack/babel-swc-loader', parallel: true, options: {} },
        },
        ...Repack.getAssetTransformRules(),
      ],
    },
    plugins: [
      new Repack.RepackPlugin(),
      new Repack.plugins.ModuleFederationPluginV2({
        name: 'host',
        filename: 'host.container.js.bundle',
        remotes: {
          // name@url: the host knows each remote by the manifest URL it lives at. In dev those are
          // the remotes' own dev servers, list on :8082 and party on :8083.
          listApp: `listApp@http://localhost:8082/${platform}/mf-manifest.json`,
          partyApp: `partyApp@http://localhost:8083/${platform}/mf-manifest.json`,
        },
        dts: false,
        shared: {
          react: {
            singleton: true,
            eager: true,
            requiredVersion: pkg.dependencies.react,
          },
          'react-native': {
            singleton: true,
            eager: true,
            requiredVersion: pkg.dependencies['react-native'],
          },
          'react-native-safe-area-context': {
            singleton: true,
            eager: true,
            requiredVersion: pkg.dependencies['react-native-safe-area-context'],
          },
          '@react-navigation/native': {
            singleton: true,
            eager: true,
            // `version` is stated by hand here and nowhere else in this file. Rspack normally reads
            // the version out of the package it is sharing, but it cannot for a package resolved
            // through an `exports` map, and React Navigation has one. Without it the bundler
            // skips the provide with only a build warning that is easy to miss ("No version
            // specified and unable to automatically determine one"): nothing lands in the share
            // scope, and the app dies at launch on RUNTIME-006.
            version: navPkg.version,
            requiredVersion: pkg.dependencies['@react-navigation/native'],
          },
          'react-native-screens': {
            singleton: true,
            eager: true,
            requiredVersion: pkg.dependencies['react-native-screens'],
          },
          // The state trio, swapped. @tanstack/react-query must be one instance so every side's
          // hooks read the client this app put in context; zustand must be one instance between the
          // remotes, whose hooks subscribe to the same store internals (this app reads only
          // zustand/vanilla, through the contract); @pokedex/contracts must be one instance so
          // every side imports the exact same queryClient and partyStore. Both new packages resolve
          // through an `exports` map, so they state `version` by hand for the same reason
          // @react-navigation/native does above.
          '@tanstack/react-query': {
            singleton: true,
            eager: true,
            version: queryPkg.version,
            requiredVersion: pkg.dependencies['@tanstack/react-query'],
          },
          zustand: {
            singleton: true,
            eager: true,
            version: zustandPkg.version,
            requiredVersion: pkg.dependencies.zustand,
          },
          '@pokedex/contracts': {
            singleton: true,
            eager: true,
            requiredVersion: pkg.dependencies['@pokedex/contracts'],
          },
        },
      }),
    ],
  };
});
