import { defineConfig } from 'vitest/config';
import { slimDecimal } from './slim-decimal.ts';

export default defineConfig({ plugins: [slimDecimal()], test: { server: { deps: { inline: ['decimal.js'] } } } });
