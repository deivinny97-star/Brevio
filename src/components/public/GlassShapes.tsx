/**
 * Objetos decorativos monocromáticos com acabamento de vidro lapidado (SVG/CSS puro).
 * Sem cores extras: apenas #F4F4F5, #B5BAC4, #262A33 e #0B0C0F.
 */
export function HeroGlassObjects() {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Estrela de vidro principal (canto superior direito do hero) */}
      <div
        data-parallax="-0.08"
        className="absolute -right-6 top-6 h-36 w-36 opacity-85 sm:right-6 sm:top-10 sm:h-48 sm:w-48 lg:-right-6 lg:top-8 lg:h-56 lg:w-56"
      >
        <div className="pub-float-1 h-full w-full">
          <svg viewBox="0 0 200 200" fill="none" className="h-full w-full">
            <defs>
              <linearGradient id="brevio-glass-star-fill" x1="25" y1="20" x2="175" y2="180" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#F4F4F5" stopOpacity="0.22" />
                <stop offset="45%" stopColor="#B5BAC4" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#0B0C0F" stopOpacity="0.88" />
              </linearGradient>
              <linearGradient id="brevio-glass-star-edge" x1="20" y1="10" x2="180" y2="190" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#F4F4F5" stopOpacity="0.85" />
                <stop offset="35%" stopColor="#B5BAC4" stopOpacity="0.45" />
                <stop offset="70%" stopColor="#262A33" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#F4F4F5" stopOpacity="0.55" />
              </linearGradient>
            </defs>
            <path
              d="M100 10C104 68 132 96 190 100C132 104 104 132 100 190C96 132 68 104 10 100C68 96 96 68 100 10Z"
              fill="url(#brevio-glass-star-fill)"
              stroke="url(#brevio-glass-star-edge)"
              strokeWidth="1.5"
            />
            <path
              d="M100 32C102.8 74 126 97.2 168 100C126 102.8 102.8 126 100 168C97.2 126 74 102.8 32 100C74 97.2 97.2 74 100 32Z"
              stroke="#F4F4F5"
              strokeOpacity="0.16"
              strokeWidth="1"
            />
            <path
              d="M99 18V72"
              stroke="#F4F4F5"
              strokeOpacity="0.42"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      {/* Estrela secundária menor (esquerda do celular) */}
      <div
        data-parallax="0.06"
        className="hidden sm:block absolute bottom-12 left-4 h-24 w-24 opacity-70 lg:-left-10 lg:bottom-20 lg:h-28 lg:w-28"
      >
        <div className="pub-float-2 h-full w-full">
          <svg viewBox="0 0 120 120" fill="none" className="h-full w-full">
            <defs>
              <linearGradient id="brevio-glass-sm-fill" x1="15" y1="15" x2="105" y2="105" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#F4F4F5" stopOpacity="0.18" />
                <stop offset="60%" stopColor="#14161B" stopOpacity="0.82" />
                <stop offset="100%" stopColor="#0B0C0F" stopOpacity="0.92" />
              </linearGradient>
              <linearGradient id="brevio-glass-sm-edge" x1="10" y1="10" x2="110" y2="110" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#F4F4F5" stopOpacity="0.7" />
                <stop offset="55%" stopColor="#262A33" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#B5BAC4" stopOpacity="0.5" />
              </linearGradient>
            </defs>
            <path
              d="M60 8C63 42 78 57 112 60C78 63 63 78 60 112C57 78 42 63 8 60C42 57 57 42 60 8Z"
              fill="url(#brevio-glass-sm-fill)"
              stroke="url(#brevio-glass-sm-edge)"
              strokeWidth="1.25"
            />
          </svg>
        </div>
      </div>

      {/* Cubo/prisma de vidro facetado (canto inferior direito) */}
      <div
        data-parallax="0.09"
        className="hidden md:block absolute -bottom-2 right-12 h-24 w-24 opacity-80 lg:right-2 lg:bottom-8 lg:h-28 lg:w-28"
      >
        <div className="pub-float-1 h-full w-full">
          <svg viewBox="0 0 120 120" fill="none" className="h-full w-full">
            <defs>
              <linearGradient id="brevio-cube-top" x1="20" y1="12" x2="100" y2="56" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#F4F4F5" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#B5BAC4" stopOpacity="0.08" />
              </linearGradient>
              <linearGradient id="brevio-cube-left" x1="16" y1="38" x2="60" y2="108" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#B5BAC4" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#0B0C0F" stopOpacity="0.9" />
              </linearGradient>
              <linearGradient id="brevio-cube-right" x1="60" y1="54" x2="104" y2="90" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#262A33" stopOpacity="0.88" />
                <stop offset="100%" stopColor="#14161B" stopOpacity="0.95" />
              </linearGradient>
            </defs>
            <polygon
              points="60,14 102,38 60,62 18,38"
              fill="url(#brevio-cube-top)"
              stroke="#F4F4F5"
              strokeOpacity="0.52"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            <polygon
              points="18,38 60,62 60,106 18,82"
              fill="url(#brevio-cube-left)"
              stroke="#B5BAC4"
              strokeOpacity="0.32"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            <polygon
              points="102,38 60,62 60,106 102,82"
              fill="url(#brevio-cube-right)"
              stroke="#262A33"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}
