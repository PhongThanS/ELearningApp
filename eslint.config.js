// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // axios.create / axios.isAxiosError là cách dùng chuẩn của thư viện
    rules: { 'import/no-named-as-default-member': 'off' },
  },
]);
