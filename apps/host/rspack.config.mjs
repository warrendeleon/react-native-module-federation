import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as Repack from '@callstack/repack';
import { SwcJsMinimizerRspackPlugin } from '@rspack/core';
import { NativeWindPlugin } from '@callstack/repack-plugin-nativewind';
import { ReanimatedPlugin } from '@callstack/repack-plugin-reanimated';
import pkg from './package.json' with { type: 'json' };
// Read the installed versions rather than letting the bundler work them out. It cannot for a
// package resolved through an `exports` map: see the `version` note in the shared block below.
import navPkg from '@react-navigation/native/package.json' with { type: 'json' };
import rtkPkg from '@reduxjs/toolkit/package.json' with { type: 'json' };
import reactReduxPkg from 'react-redux/package.json' with { type: 'json' };

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// host: the shell app. It consumes the listApp and partyApp remotes at runtime from their own dev
// servers. react and react-native are shared as EAGER singletons: the host is the one copy every
// remote renders against, and `eager` makes the share scope ready before this synchronous entry
// runs, so no async bootstrap file is needed.
//
// The navigation libraries join them in this post. Post 4 kept them out on the grounds that no
// remote imported them; both remotes now do, so the same rule points the other way. The share map
// is not a list of the host's dependencies — it is a record of what more than one party imports.

// --- Where the remotes are served from. Set MF_CDN_BASE and every remote URL below points at the
// content delivery network instead of the dev servers; leave it unset and nothing changes. The
// value is read at BUILD time and baked into the bundle, so a build that forgot it ships the dev
// URLs:
//   MF_CDN_BASE=http://localhost:8000 npm start      (the local CDN, on a development build)
//   MF_CDN_BASE=https://cdn.example.com npm run …    (a real one, on a release build)
const CDN_BASE = process.env.MF_CDN_BASE;

const DEV_REMOTES = {
  listApp: 'http://localhost:8082',
  partyApp: 'http://localhost:8083',
};

export default Repack.defineRspackConfig(env => {
  const { mode, platform } = env;

  // The whole switch between the two worlds, in one function: dev server or CDN, same manifest
  // filename either way. Nothing else in the workspace changes, because the host is the only app
  // here that holds a remotes map.
  const remoteUrl = name =>
    CDN_BASE
      ? `${name}@${CDN_BASE}/${platform}/${name}/mf-manifest.json`
      : `${name}@${DEV_REMOTES[name]}/${platform}/mf-manifest.json`;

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
    optimization: {
      // Re.Pack's default minimiser is terser-webpack-plugin, and under Rspack that plugin has done
      // nothing since terser-webpack-plugin 5.6.0 (callstack/repack#1390): the build succeeds and
      // every production chunk ships with its comments and whitespace intact. Re.Pack merges this
      // array into its own, so the default still sits in the list beside Rspack's SWC minimiser;
      // the SWC one does the minifying the default skips.
      minimizer: [
        new SwcJsMinimizerRspackPlugin({
          test: /\.(js)?bundle(\?.*)?$/i,
          minimizerOptions: { format: { comments: false } },
        }),
      ],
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
      // Wires PostCSS + Tailwind processing of global.css and the SWC side of the className
      // transform into the Re.Pack build. Official Callstack integration, version-locked to
      // the installed @callstack/repack.
      new NativeWindPlugin(),
      // react-native-reanimated ships a Babel/SWC transform its worklets depend on. Re.Pack
      // detects the package and warns when the plugin is absent; the official Callstack plugin
      // wires that transform in, version-locked to the installed @callstack/repack.
      new ReanimatedPlugin(),
      new Repack.plugins.ModuleFederationPluginV2({
        name: 'host',
        filename: 'host.container.js.bundle',
        remotes: {
          // name@url: the host knows each remote by the manifest URL it lives at — the dev
          // servers on :8082 and :8083, or the CDN when MF_CDN_BASE is set.
          listApp: remoteUrl('listApp'),
          partyApp: remoteUrl('partyApp'),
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
          // The state trio. @reduxjs/toolkit and react-redux must be one instance so injected
          // endpoints and hooks talk to the same store; @pokedex/contracts must be one instance so
          // every side imports the exact same baseApi — one cache, one tag graph. Both Redux
          // packages resolve through an `exports` map, so they state `version` by hand for the
          // same reason @react-navigation/native does above.
          '@reduxjs/toolkit': {
            singleton: true,
            eager: true,
            version: rtkPkg.version,
            requiredVersion: pkg.dependencies['@reduxjs/toolkit'],
          },
          'react-redux': {
            singleton: true,
            eager: true,
            version: reactReduxPkg.version,
            requiredVersion: pkg.dependencies['react-redux'],
          },
          '@pokedex/contracts': {
            singleton: true,
            eager: true,
            requiredVersion: pkg.dependencies['@pokedex/contracts'],
          },
          // The design system and its styling runtime, new in this post. Both pass the same
          // identity test the entries above passed: @pokedex/ui because every remote must render
          // against the one provider the host mounted, and nativewind because the compiled-style
          // registry and the colour scheme are module-level state inside the library — two copies
          // means remotes styling against a registry the host never reads. tailwindcss and
          // postcss stay out: build-time tooling never ships. @pokedex/detail stays out on
          // purpose — per-consumer versioning is its feature, and the skew ladder from post 5
          // still works after this post.
          '@pokedex/ui': {
            singleton: true,
            eager: true,
            requiredVersion: pkg.dependencies['@pokedex/ui'],
          },
          nativewind: {
            singleton: true,
            eager: true,
            requiredVersion: pkg.dependencies.nativewind,
          },
          // The animation runtime passes the same identity test: reanimated and its worklets
          // runtime register native views and a worklet runtime once per process, so a second
          // JS copy in a remote registers the same native name twice and the app dies at load.
          // One copy, provided here, consumed everywhere.
          'react-native-reanimated': {
            singleton: true,
            eager: true,
            requiredVersion: pkg.dependencies['react-native-reanimated'],
          },
          'react-native-worklets': {
            singleton: true,
            eager: true,
            requiredVersion: pkg.dependencies['react-native-worklets'],
          },
        },
      }),
    ],
  };
});
