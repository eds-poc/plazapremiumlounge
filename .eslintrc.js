module.exports = {
  root: true,
  extends: 'airbnb-base',
  env: {
    browser: true,
  },
  parser: '@babel/eslint-parser',
  parserOptions: {
    allowImportExportEverywhere: true,
    sourceType: 'module',
    requireConfigFile: false,
  },
  rules: {
    'import/extensions': ['error', { js: 'always' }], // require js file extensions in imports
    'linebreak-style': ['error', 'unix'], // enforce unix linebreaks
    'no-param-reassign': [2, { props: false }], // allow modifying properties of param
    // import cycles: only loops of static imports, which load modules up front in a tangle; a
    // cycle through a dynamic import() loads nothing early, so it isn't one
    'import/no-cycle': ['error', { allowUnsafeDynamicCyclicDependency: true }],
  },
};
