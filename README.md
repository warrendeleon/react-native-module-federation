# React Native Module Federation

Companion code for the blog series **[React Native Module Federation](https://warrendeleon.com/blog/)**. The series builds a federated React Native app from zero, one post at a time, with Re.Pack and Module Federation 2.0.

Each post has a matching git tag holding that post's finished state, so you can clone the repo, check out the tag for the post you're reading, and run exactly what the post builds.

## Posts and tags

| Tag | Post | What it builds |
|---|---|---|
| `post-02-first-remote` | Your first federated remote | A host app that loads a screen from a separate remote app at runtime |
| `post-03-shared-singleton` | The shared-singleton contract | react, react-native and the safe-area library shared as singletons, so one copy serves every app |
| `post-04-host-shell` | The host shell: federated remotes as tabs | The host owns a bottom tab bar; a second remote fills the second tab, fetched the first time you open it |
| `post-05-contracts` | The contract package | Each tab grows its own stack, the detail screen ships as a versioned package both stacks install, and a published contract types what they pass it |
| `post-06-shared-store` | One shared store | The contract package exports one RTK Query instance; the host builds a store around it and the Pokédex domain injects its live PokéAPI endpoints into the one shared cache |
| `post-08-client-state` | Client state across the seam | The party app injects its own slice into the shared store at runtime; the contract carries the one action that crosses; the detail view gains an optional Add button its consumers wire |
| `post-09-tanstack-zustand` | State stacks compared under federation | The same app, rebuilt on TanStack Query and Zustand: the contract ships a QueryClient, a key factory and the party store, and nothing is injected at runtime |

`main` tracks the latest post. More tags land as the series grows.

`post-09-tanstack-zustand` is the exception: it is a fork of `post-08-client-state`, not a step forward from it, so it sits on a branch of its own and `main` carries on from post 8. Check the tag out to run the twin; the series continues on `main`.

## Layout

```
apps/
├── host/     the shell app; owns the tab bar and loads the two stack remotes
├── list/     a federated remote; exposes the Pokédex stack
└── party/    a federated remote; exposes the Party stack
packages/
├── contracts/  @pokedex/contracts — route params, module types, the shared QueryClient and key factory, and the party store, published to a registry
└── detail/     @pokedex/detail — the Pokémon detail view as a versioned component; presentational, fed by each consumer's own container
```

## Quick start

Requirements: Node 22.13+ or 24.3+, Xcode with an iOS simulator, Ruby + Bundler, CocoaPods.

```sh
git clone https://github.com/warrendeleon/react-native-module-federation
cd react-native-module-federation
git checkout post-09-tanstack-zustand
```

The apps install `@pokedex/contracts` from a local registry, so publish it before installing them. Leave the registry running in its own terminal:

```sh
npx verdaccio                                    # :4873, stays up
npm adduser --registry http://localhost:4873     # any username, password and email
npm config set @pokedex:registry http://localhost:4873/
```

That third line matters more than it looks. npm reads project config from the directory holding
`package.json`, so the `.npmrc` at this repo's root is invisible to every `( cd packages/… && npm
install )` below it, and `npm adduser` writes an auth token rather than a scope mapping. Without
the scope set for your user, each `@pokedex` install goes to the public registry and 404s.

`packages/detail` on this tag still develops against `@pokedex/contracts` 3.1.3, the version post 8 published, so publish that one first, from a worktree at that tag. If you published it at post 8 on this registry already, skip this block:

```sh
git worktree add ../rnmf-post-08 post-08-client-state
( cd ../rnmf-post-08/packages/contracts && npm install && npm run build && npm publish )
git worktree remove --force ../rnmf-post-08
```

Then this tag's packages. Contracts here is 4.0.3, a major ahead of the 3.x versions the main line publishes next, so it goes out under its own dist-tag and `latest` stays on 3.1.3. npm 11 compares every later publish with the highest version on the registry, so from post 10 on the main line's contracts lines name `--tag latest`.

```sh
( cd packages/contracts && npm install && rm -rf dist && npm run build && npm publish --tag twin )
( cd packages/detail && npm install && rm -rf dist && npm run build && npm publish )
```

Then the apps:

```sh
( cd apps/list && npm install )
( cd apps/party && npm install )
( cd apps/host && npm install )

# install iOS pods for the host
( cd apps/host/ios && bundle install && bundle exec pod install )
```

Then, in four terminals:

```sh
# 1. the list remote's dev server
cd apps/list && npm run start:remote      # :8082

# 2. the party remote's dev server
cd apps/party && npm run start:remote     # :8083

# 3. the host's dev server
cd apps/host && npm start                 # :8081

# 4. build and launch the host on a simulator
cd apps/host && npm run ios
```

The host boots on the Pokédex tab and fetches the `list` remote from `:8082`, which fills the shared cache with the first 151 Pokémon from PokéAPI. Tap a row and the list's container fetches that Pokémon under a key the contract's factory built, then feeds it to the view installed from `@pokedex/detail`, pushed inside the Pokédex tab so the tab bar stays on screen. Tap **Add to party** on a detail and the list app calls a function the party's store declared: the Pokédex header counter ticks and the Party tab shows the member. Long-press anywhere on a detail screen to run the cap bypass the post is about — `partyStore.setState` from a module that owns none of that state, putting a seventh Pokémon in a six-slot party.

## Architecture

```mermaid
flowchart TD
    registry[("local registry :4873<br/>@pokedex/contracts · @pokedex/detail")]
    pokeapi(["PokéAPI"])
    subgraph host["host — the shell (:8081)"]
        tabs["bottom tab bar"]
        provider["QueryClientProvider<br/>client from the contract"]
        t1["Pokédex tab"]
        t2["Party tab"]
        tabs --> t1
        tabs --> t2
    end
    seam["@pokedex/contracts 4.0.0<br/>queryClient · pokemonKeys · partyStore"]
    list[("list remote<br/>:8082 · ListStack")]
    party[("party remote<br/>:8083 · PartyStack")]
    t1 -.->|"React.lazy · loaded at launch"| list
    t2 -.->|"React.lazy · loaded on first open"| party
    provider --> seam
    list ==>|"useQuery under pokemonKeys<br/>calls partyStore.add · reads the count"| seam
    party ==>|"its own useQuery under the same keys<br/>reads members · calls remove"| seam
    list -.->|"fetches directly"| pokeapi
    party -.->|"fetches directly"| pokeapi
    registry -->|"contracts, installed by version"| host
    registry -->|"contracts + the detail view"| list
    registry -->|"contracts + the detail view"| party
```
