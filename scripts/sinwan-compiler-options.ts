/**
 * The Sinwan compiler options of this package, shared by the build
 * (`build.ts`, through bun-plugin-sinwan), the test preload and `check:jsx`,
 * so the tests run the code that ships. The build adds `cache: false`: a
 * library cannot see the apps that render its exported components, so no
 * prop of one may be narrowed to a one-time read.
 */
export const SINWAN_COMPILER_OPTIONS = {
  hoist: true,
  derivedLocals: true,
  explicitBindings: false,
  dev: false,
} as const;
