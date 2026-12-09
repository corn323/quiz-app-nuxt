export default defineNuxtConfig({
  ssr: false,
  srcDir: '.',
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  css: ['katex/dist/katex.min.css', '~/assets/css/main.css'],
  app: {
    head: {
      title: 'quiz-app-nuxt',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'color-scheme', content: 'dark light' },
        ...(process.env.NODE_ENV === 'production'
          ? [
              {
                'http-equiv': 'Content-Security-Policy',
                'content':
                  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; media-src 'self' blob:",
              },
            ]
          : []),
      ],
      script: [
        {
          tagPosition: 'head',
          innerHTML:
            "(function(){var t='dark';try{var q=new URLSearchParams(location.search).get('theme');t=(q==='light'||q==='dark')?q:(localStorage.getItem('app_theme')||'dark');}catch(e){}document.documentElement.dataset.theme=(t==='light')?'light':'dark';})();",
        },
      ],
    },
  },
  typescript: {
    strict: true,
    typeCheck: false,
  },
  components: [
    { path: '~/components', pathPrefix: false },
  ],
  vite: {
    optimizeDeps: {
      include: ['katex', 'mathlive', 'docx', 'pdfjs-dist'],
    },
  },
})
