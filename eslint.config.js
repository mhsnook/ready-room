import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'
import oxlint from 'eslint-plugin-oxlint'

const typed = {
	...js.configs.recommended.rules,
	...tseslint.plugin.configs['recommended'].rules,
	...tseslint.plugin.configs['recommended-requiring-type-checking'].rules,
}

export default [
	{
		ignores: [
			'dist/',
			'worker/worker-configuration.d.ts',
			'.flue-vite/',
			'.flue/skills/',
			'eslint.config.js',
		],
	},
	{
		files: ['src/**/*.{ts,tsx}', 'vite.config.ts'],
		languageOptions: {
			ecmaVersion: 2022,
			sourceType: 'module',
			parser: tseslint.parser,
			parserOptions: { project: ['./tsconfig.json'] },
			globals: { ...globals.browser },
		},
		plugins: {
			'@typescript-eslint': tseslint.plugin,
			'react-hooks': reactHooks,
		},
		rules: {
			...typed,
			...reactHooks.configs.recommended.rules,
			// eslint --fix strips casts that inference-heavy generics depend on.
			'@typescript-eslint/no-unnecessary-type-assertion': 'off',
			'@typescript-eslint/only-throw-error': [
				'error',
				{
					allow: [
						'Redirect',
						{
							from: 'package',
							package: '@tanstack/router-core',
							name: 'NotFoundError',
						},
					],
				},
			],
		},
	},
	{
		files: ['worker/**/*.ts', '.flue/**/*.ts', 'shared/**/*.ts'],
		languageOptions: {
			ecmaVersion: 2022,
			sourceType: 'module',
			parser: tseslint.parser,
			parserOptions: { project: ['./tsconfig.worker.json'] },
			globals: { ...globals.serviceworker },
		},
		plugins: { '@typescript-eslint': tseslint.plugin },
		rules: {
			...typed,
			// `Env` and other Workers globals come from worker-configuration.d.ts,
			// which only TypeScript sees.
			'no-undef': 'off',
		},
	},
	{
		files: ['e2e/**/*.ts', 'vitest.e2e.config.ts'],
		languageOptions: {
			ecmaVersion: 2022,
			sourceType: 'module',
			parser: tseslint.parser,
			parserOptions: { project: ['./tsconfig.json'] },
			globals: { ...globals.node },
		},
		plugins: { '@typescript-eslint': tseslint.plugin },
		rules: typed,
	},
	...oxlint.buildFromOxlintConfigFile('./.oxlintrc.json'),
]
