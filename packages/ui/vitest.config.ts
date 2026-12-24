import { slimDecimal } from '@wp/calc/slim-decimal';
import { defineConfig } from 'vitest/config';

export default defineConfig({ plugins: [slimDecimal()], test: { server: { deps: { inline: ['decimal.js'] } } } });
