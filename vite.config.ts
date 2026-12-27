import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'

const packageInfo = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string }

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const supabaseUrl = process.env.VITE_SUPABASE_URL ?? env.VITE_SUPABASE_URL
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_ANON_KEY

  if (process.env.VITE_ELECTRON_BUILD && (!supabaseUrl?.trim() || !supabaseAnonKey?.trim())) {
    throw new Error(
      'Build desktop sem Supabase configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no ambiente ou no arquivo .env.',
    )
  }

  return {
    base: process.env.VITE_ELECTRON_BUILD ? './' : '/',
    define: {
      __LIBRIO_VERSION__: JSON.stringify(packageInfo.version),
    },
    // Sem isto, os arquivos de mobile/src/lib usariam o mobile/tsconfig.json,
    // que estende o Expo e não existe quando só o desktop é instalado (CI).
    tsconfig: './tsconfig.app.json',
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        // O acervo e o progresso usam a mesma lógica pura do app mobile.
        '@shared': fileURLToPath(new URL('./mobile/src/lib', import.meta.url)),
        '@react-native-async-storage/async-storage': fileURLToPath(new URL('./src/lib/asyncStorage.ts', import.meta.url)),
      },
    },
  }
})
