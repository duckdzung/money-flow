import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/.expo/**', '**/dist/**', '**/android/**', '**/ios/**'] },
  ...tseslint.configs.recommended,
  {
    files: ['packages/core/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: ['react', 'react-native', 'expo', 'expo-*', 'drizzle-orm', 'drizzle-orm/*', '@flow/database', '@flow/database/*', '@flow/mobile', '@flow/mobile/*', '**/database/**', '**/mobile/**'], message: 'Core must remain platform and storage independent.' }
      ] }]
    }
  },
  {
    files: ['packages/database/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: ['@flow/mobile', '@flow/mobile/*', '**/mobile/**'], message: 'Database must not depend on UI.' }
      ] }]
    }
  }
);
